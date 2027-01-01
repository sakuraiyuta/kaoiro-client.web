import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Notifier } from "../src/notifier.svelte";
import { browser, noBrowser } from "./browser";

const KEY = "kaoiro-client-ng.notifications";
const notice = { tag: "q1", title: "Mio: question", body: "1 waiting for you" };
let its: ReturnType<typeof browser>;
let abort: AbortController;

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  its = browser();
  abort = new AbortController();
});
afterEach(() => {
  abort.abort();
  vi.useRealTimers();
  noBrowser();
});
const flush = () => vi.advanceTimersByTimeAsync(0);
/** Another tab chooses, and this page hears of it. */
function elsewhere(notifier: Notifier, choice: string, key: string | null = KEY): void {
  localStorage.setItem(KEY, choice);
  notifier.onStorage(new StorageEvent("storage", { key }));
}
async function start(): Promise<Notifier> {
  const notifier = new Notifier(localStorage);
  notifier.start(abort.signal);
  await flush();
  return notifier;
}
async function on(): Promise<Notifier> {
  const notifier = await start();
  await notifier.press();
  expect(notifier.state).toBe("on");
  its.asked.length = 0;
  return notifier;
}

describe("the switch", () => {
  it("uses the bundle registration without adopting the dashboard worker", async () => {
    const lookup = vi.fn(async () => ({ ...its.registration, scope: location.origin + "/" }));
    Object.defineProperty(navigator.serviceWorker, "getRegistration", { value: lookup });
    const notifier = new Notifier(localStorage, "/web/");
    notifier.start(abort.signal);
    await flush();
    expect(await notifier.registration()).toBeUndefined();
    await notifier.press();
    expect(lookup).toHaveBeenCalledWith("/web/");
    expect(its.register).toHaveBeenCalledWith("/web/notifications.js");
    expect(notifier.state).toBe("on");
  });
  it("is off at first, and on when the service worker is active", async () => {
    const notifier = await start();
    expect(notifier.state).toBe("off");
    expect(its.register).not.toHaveBeenCalled();
    const steps: string[] = [];
    its.register.mockImplementation(async (file) => {
      steps.push(file, notifier.state);
      return its.registration;
    });
    await notifier.press();
    expect(steps).toEqual(["/notifications.js", "preparing"]);
    expect([notifier.state, localStorage.getItem(KEY)]).toEqual(["on", "on"]);
    expect(its.Notification.requestPermission).not.toHaveBeenCalled();
    await notifier.press();
    expect([notifier.state, localStorage.getItem(KEY)]).toEqual(["off", "off"]);
  });

  it.each([
    ["granted", "on", 1],
    ["denied", "blocked", 0],
    ["default", "off", 0],
  ] as const)(
    "asks the person only at a press, and is then %s: %s",
    async (answer, state, times) => {
      its.Notification.permission = "default";
      const notifier = await start();
      its.focus(true);
      notifier.tell(notice);
      expect(its.Notification.requestPermission).not.toHaveBeenCalled();
      its.Notification.requestPermission.mockImplementation(
        async () => (its.Notification.permission = answer),
      );
      await notifier.press();
      expect(its.Notification.requestPermission).toHaveBeenCalledOnce();
      expect(notifier.state).toBe(state);
      expect(its.register).toHaveBeenCalledTimes(times);
    },
  );

  it("does nothing where the browser blocks or lacks them", async () => {
    its.Notification.permission = "denied";
    const blocked = await start();
    await blocked.press();
    expect(blocked.state).toBe("blocked");
    noBrowser();
    localStorage.setItem(KEY, "on");
    const lacking = await start();
    await lacking.press();
    elsewhere(lacking, "on");
    window.dispatchEvent(new Event("focus"));
    lacking.tell(notice);
    expect(lacking.state).toBe("unavailable");
    expect(its.register).not.toHaveBeenCalled();
    expect(its.Notification.requestPermission).not.toHaveBeenCalled();
  });

  it("says that it could not be set up, and tries again at the next press", async () => {
    const notifier = await start();
    its.register.mockRejectedValueOnce(new TypeError("404"));
    await notifier.press();
    expect([notifier.state, localStorage.getItem(KEY)]).toEqual(["failed", null]);
    its.register.mockResolvedValueOnce({
      active: null,
      installing: Object.assign(new EventTarget(), { state: "redundant" }),
      waiting: null,
    });
    void notifier.press();
    await flush();
    expect(notifier.state).toBe("failed");
    await notifier.press();
    expect(notifier.state).toBe("on");
  });

  it("tries again only at a press, also if it failed at the start", async () => {
    localStorage.setItem(KEY, "on");
    its.register.mockRejectedValueOnce(new TypeError("404"));
    const notifier = await start();
    expect(notifier.state).toBe("failed");
    its.focus(true);
    await flush();
    expect([notifier.state, its.register.mock.calls.length]).toEqual(["failed", 1]);
    await notifier.press();
    expect(notifier.state).toBe("on");
  });

  it("is not on without the permission or without the service worker", async () => {
    const notifier = await on();
    its.Notification.permission = "default";
    notifier.tell(notice);
    expect([notifier.state, its.asked]).toEqual(["off", []]);
    its.Notification.permission = "granted";
    (its.registration as { active: unknown }).active = null;
    notifier.tell(notice);
    expect([notifier.state, its.asked]).toEqual(["off", []]);
  });

  it("waits ten seconds for the service worker to become active, not longer", async () => {
    const notifier = await start();
    const next = Object.assign(new EventTarget(), { state: "installing" });
    const registration = { active: null as object | null, installing: next, waiting: null };
    its.register.mockResolvedValue(registration);
    void notifier.press();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(notifier.state).toBe("preparing");
    await vi.advanceTimersByTimeAsync(1);
    expect(notifier.state).toBe("failed");
    // It counts for nothing that comes too late.
    next.state = "activated";
    registration.active = { postMessage: () => {} };
    next.dispatchEvent(new Event("statechange"));
    await flush();
    expect(notifier.state).toBe("failed");
    // In time it is on at once, and not before.
    registration.active = null;
    next.state = "installing";
    void notifier.press();
    await flush();
    next.dispatchEvent(new Event("statechange"));
    await flush();
    expect(notifier.state).toBe("preparing");
    registration.active = { postMessage: () => {} };
    next.state = "activated";
    next.dispatchEvent(new Event("statechange"));
    await flush();
    expect(notifier.state).toBe("on");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(notifier.state).toBe("on");
  });

  it("goes by the choice that is kept in the browser, at the start and from another tab", async () => {
    localStorage.setItem(KEY, "on");
    const notifier = await start();
    expect([notifier.state, its.register.mock.calls.length]).toEqual(["on", 1]);
    its.asked.length = 0;
    notifier.tell(notice);
    localStorage.setItem(KEY, "off");
    // Until it learns of it, it goes on.
    notifier.tell(notice);
    notifier.onStorage(new StorageEvent("storage", { key: "another" }));
    expect(notifier.state).toBe("on");
    expect(its.asked.map(({ type }) => type)).toEqual(["show", "show"]);
    elsewhere(notifier, "off");
    expect(notifier.state).toBe("off");
    expect(its.asked.at(-1)).toEqual({ type: "close", all: false });
    elsewhere(notifier, "on");
    await flush();
    expect(notifier.state).toBe("on");
    // All of the storage was emptied.
    localStorage.clear();
    notifier.onStorage(new StorageEvent("storage", { key: null }));
    expect(notifier.state).toBe("off");
  });

  it("stops the setting up when another tab turned it off", async () => {
    localStorage.setItem(KEY, "on");
    let refuse: (reason: Error) => void = () => {};
    its.register.mockImplementation(() => new Promise((_, reject) => (refuse = reject)));
    const notifier = await start();
    expect(notifier.state).toBe("preparing");
    elsewhere(notifier, "off");
    expect(notifier.state).toBe("off");
    refuse(new TypeError("404"));
    await flush();
    expect(notifier.state).toBe("off");
  });

  it("lets the choice of another tab end what was begun here before", async () => {
    let give: (registration: object) => void = () => {};
    its.register.mockImplementation(() => new Promise((resolve) => (give = resolve)));
    const notifier = await start();
    const pressed = notifier.press();
    await flush();
    expect(notifier.state).toBe("preparing");
    // Another press meanwhile begins nothing.
    await notifier.press();
    expect([notifier.state, its.register.mock.calls.length]).toEqual(["preparing", 1]);
    // It is told of both late, when the storage has the last one already.
    localStorage.setItem(KEY, "off");
    // Something else that changed ends nothing.
    notifier.onStorage(new StorageEvent("storage", { key: "another" }));
    expect(notifier.state).toBe("preparing");
    for (let i = 0; i < 2; i += 1) elsewhere(notifier, "off");
    give(its.registration);
    await pressed;
    expect([notifier.state, localStorage.getItem(KEY)]).toEqual(["off", "off"]);
  });

  it("lets it end also while the browser still asks the person", async () => {
    its.Notification.permission = "default";
    let answer = () => {};
    its.Notification.requestPermission.mockImplementation(
      () => new Promise((resolve) => (answer = () => resolve(its.Notification.permission))),
    );
    const notifier = await start();
    const pressed = notifier.press();
    elsewhere(notifier, "off");
    its.Notification.permission = "granted";
    answer();
    await pressed;
    expect([notifier.state, localStorage.getItem(KEY)]).toEqual(["off", "off"]);
    expect(its.register).not.toHaveBeenCalled();
  });

  it("stays off when the answer to an earlier press comes after it was turned off here", async () => {
    its.Notification.permission = "default";
    let answer = () => {};
    its.Notification.requestPermission.mockImplementation(
      () => new Promise((resolve) => (answer = () => resolve(its.Notification.permission))),
    );
    // The service worker is there already, so turning it on elsewhere sets nothing up here.
    its.found = its.registration;
    const notifier = await start();
    const pressed = notifier.press();
    its.change("granted");
    elsewhere(notifier, "on");
    await flush();
    expect(notifier.state).toBe("on");
    await notifier.press();
    answer();
    await pressed;
    expect([notifier.state, localStorage.getItem(KEY)]).toEqual(["off", "off"]);
  });

  it("sets up once for two presses while the browser asks the person", async () => {
    its.Notification.permission = "default";
    const answers: (() => void)[] = [];
    its.Notification.requestPermission.mockImplementation(
      () => new Promise((resolve) => answers.push(() => resolve(its.Notification.permission))),
    );
    const notifier = await start();
    const pressed = [notifier.press(), notifier.press()];
    its.Notification.permission = "granted";
    for (const answer of answers) answer();
    await Promise.all(pressed);
    expect([notifier.state, its.register.mock.calls.length]).toEqual(["on", 1]);
  });

  it("looks again once it hears of changes, and at each press", async () => {
    localStorage.setItem(KEY, "on");
    let give: (status: EventTarget) => void = () => {};
    vi.mocked(navigator.permissions.query).mockImplementation(
      () => new Promise((resolve) => (give = resolve as typeof give)),
    );
    const notifier = await start();
    expect(notifier.state).toBe("on");
    its.Notification.permission = "denied";
    expect(notifier.state).toBe("on");
    give(its.status);
    await flush();
    expect(notifier.state).toBe("blocked");
    // Where nothing tells of it, a press does not turn off what is blocked.
    its.change("granted");
    its.Notification.permission = "denied";
    await notifier.press();
    expect([notifier.state, localStorage.getItem(KEY)]).toEqual(["blocked", "on"]);
  });

  it("follows the permission at once where the browser tells of it", async () => {
    const notifier = await on();
    its.change("denied");
    expect(notifier.state).toBe("blocked");
    its.change("granted");
    expect(notifier.state).toBe("on");
    abort.abort();
    its.change("denied");
    expect(notifier.state).toBe("on");
  });

  it("looks at the permission again when the service worker is active", async () => {
    // This browser does not tell of a change.
    Reflect.deleteProperty(navigator, "permissions");
    let give: (registration: object) => void = () => {};
    its.register.mockImplementation(() => new Promise((resolve) => (give = resolve)));
    const notifier = await start();
    const pressed = notifier.press();
    await flush();
    its.Notification.permission = "denied";
    give(its.registration);
    await pressed;
    expect(notifier.state).toBe("blocked");
  });

  it("follows the permission of the browser when the person comes back", async () => {
    const notifier = await on();
    its.Notification.permission = "denied";
    notifier.tell(notice);
    expect([notifier.state, its.asked]).toEqual(["blocked", []]);
    its.Notification.permission = "granted";
    its.focus(true);
    expect(notifier.state).toBe("on");
    abort.abort();
    abort = new AbortController();
    its.Notification.permission = "default";
    its.register.mockClear();
    const later = await start();
    expect([later.state, its.register.mock.calls.length]).toEqual(["off", 0]);
    its.Notification.permission = "granted";
    its.focus(true);
    await flush();
    expect(later.state).toBe("on");
  });

  it("lasts for the page without a storage", async () => {
    const notifier = new Notifier(null);
    notifier.start(abort.signal);
    await notifier.press();
    expect(notifier.state).toBe("on");
  });
});

/**
 * Whatever comes in whatever order. Each of them can come while the browser still has to answer
 * something else.
 */
describe("every order of what can happen", () => {
  const STEPS = ["press", "answer", "worker", "no worker", "off", "on", "block", "allow"] as const;
  const LENGTH = 4;
  /** A press that waits for the answer of the person, while another tab turned it on. */
  const WAITS = ["press", "on", "allow"] as const;

  async function run(
    steps: readonly (typeof STEPS)[number][],
    first: NotificationPermission,
    found: boolean,
    signal: AbortSignal,
  ) {
    localStorage.clear();
    its.found = found ? its.registration : undefined;
    its.Notification.permission = first;
    let answer = () => {};
    let give: ((registration: object | null) => void)[] = [];
    its.Notification.requestPermission.mockImplementation(
      () => new Promise((resolve) => (answer = () => resolve(its.Notification.permission))),
    );
    its.register.mockImplementation(
      () =>
        new Promise((resolve, reject) => {
          give.push((one) => (one === null ? reject(new TypeError("404")) : resolve(one)));
        }),
    );
    const notifier = new Notifier(localStorage);
    notifier.start(signal);
    const settle = async () => {
      for (let i = 0; i < 12; i += 1) await Promise.resolve();
    };
    await settle();
    /** It was turned off, here or in another tab, and nobody turned it on since. */
    let isOver = false;
    for (const step of steps) {
      if (step === "press") {
        if (notifier.state === "on") isOver = true;
        else if (notifier.state !== "blocked") isOver = false;
        void notifier.press();
      } else if (step === "answer") {
        if (its.Notification.permission === "default") its.Notification.permission = "granted";
        answer();
      } else if (step === "worker" || step === "no worker") {
        for (const one of give) one(step === "worker" ? its.registration : null);
        give = [];
      } else if (step === "off" || step === "on") {
        elsewhere(notifier, step);
        isOver = step === "off";
      } else its.change(step === "block" ? "denied" : "granted");
      await settle();
      const now = [notifier.state, its.Notification.permission, localStorage.getItem(KEY)];
      const told = `${first}, ${found}: ${steps.join(", ")} at ${step}: ${now.join(" ")}`;
      const isRight = now[0] !== "on" || (now[1] === "granted" && now[2] === "on");
      const stays = !isOver || (now[0] !== "on" && now[0] !== "preparing" && now[2] === "off");
      const isSaid = (now[1] === "denied") === (now[0] === "blocked");
      if (!isRight || !stays || !isSaid) return told;
    }
    return null;
  }

  it("is on only with the permission and the choice, and stays off after it was turned off", async () => {
    let orders: (typeof STEPS)[number][][] = [[]];
    for (let i = 0; i < LENGTH; i += 1) {
      orders = orders.flatMap((order) => STEPS.map((step) => [...order, step]));
    }
    const wrong: string[] = [];
    for (const [first, found, before] of [
      ["default", false, []],
      ["granted", false, []],
      ["default", true, WAITS],
    ] as const) {
      for (const order of orders) {
        const own = new AbortController();
        const told = await run([...before, ...order], first, found, own.signal);
        // Nothing of one order is left for the next.
        own.abort();
        vi.clearAllTimers();
        if (told !== null) wrong.push(told);
      }
    }
    expect(wrong.slice(0, 5)).toEqual([]);
    expect(orders).toHaveLength(STEPS.length ** LENGTH);
  }, 60_000);
});

describe("what is asked of the service worker", () => {
  it("is nothing while the switch is off", async () => {
    const notifier = await start();
    notifier.tell(notice);
    notifier.closeOwn();
    expect(its.asked).toEqual([]);
  });

  it("is to show an entry, and to close its own once", async () => {
    const notifier = await on();
    notifier.closeOwn();
    expect(its.asked).toEqual([]);
    notifier.tell(notice);
    expect(its.asked.splice(0)).toEqual([{ type: "show", ...notice }]);
    notifier.closeOwn();
    notifier.closeOwn();
    expect(its.asked).toEqual([{ type: "close", all: false }]);
  });

  it("is to close all of them at the focus and when it is turned off", async () => {
    const notifier = await on();
    its.focus(false);
    expect(its.asked).toEqual([]);
    its.focus(true);
    expect(its.asked.splice(0)).toEqual([{ type: "close", all: true }]);
    await notifier.press();
    expect(its.asked.splice(0)).toEqual([{ type: "close", all: true }]);
    // What another page showed is closed also by one that has the switch off.
    abort.abort();
    abort = new AbortController();
    its.found = its.registration;
    its.focus(false);
    await start();
    expect(its.asked).toEqual([]);
    its.focus(true);
    expect(its.asked).toEqual([{ type: "close", all: true }]);
  });

  it.each(["on", "off"])(
    "is to close all of them for a page that opens with the focus: %s",
    async (choice) => {
      localStorage.setItem(KEY, choice);
      its.found = its.registration;
      await start();
      expect(its.asked).toContainEqual({ type: "close", all: true });
    },
  );
});

it.each([false, true])(
  "does not wait for update to stop, even if redundant is reported first (%s)",
  async (early) => {
    const posted: string[] = [];
    const worker = () =>
      Object.assign(new EventTarget(), {
        state: "activated",
        postMessage: (m: { type: string }, ports: MessagePort[]) => {
          posted.push(m.type);
          ports[0]?.close();
        },
      });
    const first = worker();
    const update = vi.fn(() => new Promise(() => {}));
    const reg = { active: first, update };
    its.found = reg;
    const notifier = new Notifier(null);
    const owner = { server: "https://kaoiro.test", user: "A" };
    const check = notifier.ask({ ...owner, type: "check", reason: "open", kept: true });
    const stop = notifier.ask({ ...owner, type: "stop", mode: "all" });
    let stopped = false;
    void stop.then(() => (stopped = true));
    await vi.advanceTimersByTimeAsync(1999);
    expect(posted).toEqual(["stop"]);
    await vi.advanceTimersByTimeAsync(1);
    expect(posted).toEqual(["stop", "check"]);
    const second = worker();
    if (!early) reg.active = second;
    first.state = "redundant";
    first.dispatchEvent(new Event("statechange"));
    if (early) reg.active = second;
    await vi.advanceTimersByTimeAsync(early ? 50 : 0);
    expect(posted).toEqual(["stop", "check", "stop"]);
    reg.active = worker();
    second.dispatchEvent(new Event("statechange"));
    await vi.advanceTimersByTimeAsync(4999);
    expect(stopped).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await stop).toEqual({ kind: "failed" });
    expect(await check).toEqual({ kind: "failed" });
    expect(posted).toEqual(["stop", "check", "stop"]);
    expect(update).toHaveBeenCalledOnce();
  },
);

it.each(["active", "installing", "waiting"])(
  "sets up both switches without queuing behind a slow update (%s)",
  async (phase) => {
    const worker = Object.assign(new EventTarget(), { state: phase, postMessage: vi.fn() });
    const updating = new Promise<void>(() => {});
    const update = vi.fn(() => updating);
    const reg = { active: phase === "active" ? worker : null, [phase]: worker, update };
    its.found = reg;
    its.register.mockImplementation(async () => {
      await updating;
      return reg;
    });
    const notifier = await start();
    void notifier.ask({
      type: "check",
      server: "https://kaoiro.test",
      user: "A",
      reason: "open",
      kept: true,
    });
    await flush();
    expect(update).toHaveBeenCalledOnce();
    void notifier.press();
    const prepared = vi.fn();
    void notifier.prepare().then(prepared);
    await flush();
    if (phase !== "active") {
      expect(notifier.state).toBe("preparing");
      reg.active = worker;
      worker.state = "activated";
      worker.dispatchEvent(new Event("statechange"));
      await flush();
    }
    expect(notifier.state).toBe("on");
    expect(prepared).toHaveBeenCalledWith(reg);
    expect(its.register).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(7000);
  },
);

it("keeps the digest when the worker changes just after a stop reply", async () => {
  const postMessage = vi.fn();
  const first = Object.assign(new EventTarget(), { postMessage });
  const reg = { active: first, update: async () => reg };
  its.found = reg;
  const stopped = { kind: "stopped", digest: "device" };
  vi.stubGlobal(
    "MessageChannel",
    class {
      port1 = { onmessage: () => {}, close: () => {} };
      port2 = this.port1;
    },
  );
  postMessage.mockImplementationOnce((_, [port]) => {
    port.onmessage({ data: stopped });
    reg.active = Object.assign(new EventTarget(), { postMessage });
  });
  const notifier = new Notifier(null);
  const stop = notifier.ask({
    type: "stop",
    server: "https://kaoiro.test",
    user: "A",
    mode: "off",
  });
  await vi.advanceTimersByTimeAsync(5000);
  expect(await stop).toEqual(stopped);
  expect(postMessage).toHaveBeenCalledOnce();
});

it("keeps independent choices across tabs and a failed write only here", () => {
  const a = new Notifier(localStorage);
  const b = new Notifier(localStorage);
  expect(localStorage.length).toBe(0);
  a.choose("own", "sound", false);
  b.choose("peer", "notice", true);
  expect(localStorage.length).toBe(2);
  for (const tab of [a, b]) {
    for (const key of Object.keys(localStorage))
      tab.onStorage(new StorageEvent("storage", { key }));
    expect(tab.enabled("own", "sound")).toBe(false);
    expect(tab.enabled("peer", "notice")).toBe(true);
  }
  for (const key of Object.keys(localStorage)) localStorage.setItem(key, "bad");
  const c = new Notifier(localStorage);
  expect(c.enabled("own", "sound")).toBe(true);
  expect(c.enabled("peer", "notice")).toBe(false);
  const offline = new Notifier({
    getItem: () => null,
    setItem: () => {
      throw Error("full");
    },
  } as unknown as Storage);
  offline.choose("own", "notice", false);
  expect(offline.enabled("own", "notice")).toBe(false);
  expect(c.enabled("own", "notice")).toBe(true);
});

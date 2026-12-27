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
  return notifier;
}

describe("the switch", () => {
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
    lacking.read();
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
    notifier.tell(notice);
    localStorage.setItem(KEY, "off");
    // Until it learns of it, it goes on.
    notifier.tell(notice);
    expect(its.asked.map(({ type }) => type)).toEqual(["show", "show"]);
    notifier.read();
    expect(notifier.state).toBe("off");
    expect(its.asked.at(-1)).toEqual({ type: "close", all: false });
    localStorage.setItem(KEY, "on");
    notifier.read();
    await flush();
    expect(notifier.state).toBe("on");
  });

  it("stops the setting up when another tab turned it off", async () => {
    localStorage.setItem(KEY, "on");
    let refuse: (reason: Error) => void = () => {};
    its.register.mockImplementation(() => new Promise((_, reject) => (refuse = reject)));
    const notifier = await start();
    expect(notifier.state).toBe("preparing");
    localStorage.setItem(KEY, "off");
    notifier.read();
    expect(notifier.state).toBe("off");
    refuse(new TypeError("404"));
    await flush();
    expect(notifier.state).toBe("off");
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
    await start();
    its.focus(true);
    expect(its.asked).toEqual([{ type: "close", all: true }]);
  });
});

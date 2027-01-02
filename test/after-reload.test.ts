// What a reload comes back to; see docs/specs/places.md. What needs a layout is tried in a browser.
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import Root from "../src/ui/Root.svelte";
import { Router } from "../src/ui/router.svelte";
import { child, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";
import { changeMedia, matching } from "./setup";

const KEY = "kaoiro-client-ng.place";
const DESK = "#/desk/r1";
const ROOMS: [string, unknown] = [
  "rooms_snapshot",
  {
    rooms: [
      { id: "lobby", name: null },
      { id: "r1", name: "Team", representative_agent_id: "a" },
      { id: "r2", name: "Other" },
    ],
    memberships: { a: "r1", b: "r1", c: "r2" },
  },
];
const EVENTS: Events = [
  ["snapshot", { agents: { a: wire("a"), b: wire("b"), c: wire("c") } }],
  ROOMS,
  ["matters_snapshot", { matters: [] }],
];

let abort: AbortController;
let now: number;
/** How far the page is from the top of the window. */
let top: number;
const scrollBy = vi.fn();

/** The next load of this tab, of that kind. */
function load(type = "reload", hash = DESK): Router {
  abort?.abort();
  history.replaceState(null, "", hash);
  vi.spyOn(performance, "getEntriesByType").mockReturnValue([{ type } as unknown as never]);
  abort = new AbortController();
  const router = new Router();
  router.start(abort.signal, sessionStorage);
  return router;
}
const leave = (event = "beforeunload") => dispatchEvent(new Event(event));
const kept = (...lines: (string | number)[]) => sessionStorage.setItem(KEY, lines.join("\n"));
const written = () => sessionStorage.getItem(KEY)?.split("\n");
/** The reports are there, and what this starts is over. */
const whole = async (router: Router) => {
  router.drawn(true);
  await tick();
  await tick();
};

beforeEach(() => {
  i18n.locale = "en";
  sessionStorage.clear();
  matching.clear();
  now = 1_000;
  top = 56;
  scrollBy.mockReset();
  vi.stubGlobal("scrollBy", scrollBy);
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    () => ({ top, width: 0, height: 0 }) as DOMRect,
  );
  document.body.append(document.createElement("main"));
});
afterEach(() => {
  cleanup();
  abort?.abort();
  document.querySelectorAll("main").forEach((main) => main.remove());
  Reflect.deleteProperty(document, "wasDiscarded");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  history.replaceState(null, "", "#/");
});

describe("what is kept", () => {
  it("the address, the distance from the top and the names of the open folds", () => {
    const router = load("navigate");
    const page = router.open();
    page.flip("others");
    page.flip("lead:a");
    page.flip("desk");
    page.flip("desk");
    top = -844.5;
    expect(written()).toBeUndefined();
    leave();
    expect(written()).toEqual([DESK, "-844.5", "others", "lead:a"]);
  });

  it("is written at each announcement of the end, and by `pagehide` only without one", () => {
    load("navigate");
    top = -1;
    leave("pagehide");
    expect(written()?.[1]).toBe("-1");
    top = -2;
    leave();
    // The connection has ended by now, and the page is shorter.
    top = -3;
    leave("pagehide");
    expect(written()?.[1]).toBe("-2");
    top = -4;
    leave();
    expect(written()?.[1]).toBe("-4");
  });

  it("is written when the tab goes out of sight only where the browser puts tabs away", () => {
    load("navigate");
    leave("visibilitychange");
    expect(written()).toBeUndefined();
    Object.defineProperty(document, "wasDiscarded", { configurable: true, value: false });
    load("navigate");
    leave("visibilitychange");
    expect(written()).toEqual([DESK, "56"]);
  });

  it.each(["reload", "navigate", "back_forward"])("is taken out by the next load: %s", (type) => {
    kept(DESK, -500, "others");
    load(type);
    expect(written()).toBeUndefined();
  });

  it("is given up without an error if the storage refuses", () => {
    load("navigate");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    const failed = vi.fn((event: Event) => event.preventDefault());
    addEventListener("error", failed, { signal: abort.signal });
    leave();
    expect(failed).not.toHaveBeenCalled();
    expect(written()).toBeUndefined();
  });
});

describe("the folds of a conversation", () => {
  const TALK = "#/desk/r1/agent/a";
  const events: Events = [...EVENTS, ["task_snapshot", { tasks: { a: { t: child("a", "t") } } }]];
  const visit = async (hash: string) => {
    const done = new Promise((moved) => addEventListener("hashchange", moved, { once: true }));
    location.hash = hash;
    await done;
    await tick();
  };
  const draw = async (router: Router) => {
    const app = new FakeApp("", events, { action_marker: "v1" });
    app.router = router as never;
    render(Root, { app: app.app });
    await tick();
  };
  const status = () => screen.getByRole("button", { name: en.agent.workStatus });
  const running = () => document.querySelector<HTMLDetailsElement>("details.running-work")!;
  const state = () => [status().getAttribute("aria-expanded"), running().open];
  const press = async () => {
    await fireEvent.click(status());
    running().open = true;
    await fireEvent(running(), new Event("toggle"));
  };

  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
  });

  it("stay over a change of desk, come back after a reload and close with it", async () => {
    const first = load("navigate", TALK);
    await draw(first);
    await press();
    const field = document.querySelector<HTMLTextAreaElement>("dialog textarea")!;
    await fireEvent.input(field, { target: { value: "half written" } });
    await visit("#/desk/r2/agent/a");
    expect(state()).toEqual(["true", true]);
    expect(field.isConnected && field.value).toBe("half written");
    leave();
    expect(written()).toEqual(expect.arrayContaining(["status:a", "running:a"]));
    const lines = sessionStorage.getItem(KEY)!;
    cleanup();
    sessionStorage.setItem(KEY, lines);
    await draw(load("reload", "#/desk/r2/agent/a"));
    expect(state()).toEqual(["true", true]);
    await visit("#/desk/r2");
    leave();
    expect(written()).not.toContain("status:a");
    await visit("#/desk/r2/agent/a");
    expect(state()).toEqual(["false", false]);
  });

  it("are gone if it is left before a reload has drawn it", async () => {
    kept(TALK, -844, "status:a");
    const router = load("reload", TALK);
    expect(router.talk.isOpen("status:a")).toBe(true);
    await visit("#/desk/r1");
    expect(router.talk.folds.size).toBe(0);
  });
});

describe("a reload", () => {
  it("opens the folds with the page, and goes once when the reports are there", async () => {
    kept(DESK, -844, "others", "lead:a");
    const router = load();
    const page = router.open();
    expect([...page.folds]).toEqual(["others", "lead:a"]);
    router.drawn(false);
    await tick();
    expect(scrollBy).not.toHaveBeenCalled();
    await whole(router);
    expect(scrollBy).toHaveBeenCalledExactlyOnceWith(0, 900);
    await whole(router);
    expect(scrollBy).toHaveBeenCalledOnce();
    // The next page of the client is one that opens anew.
    expect(router.open().folds.size).toBe(0);
  });

  it("of a tab that the browser put away counts as one", async () => {
    Object.defineProperty(document, "wasDiscarded", { configurable: true, value: true });
    kept(DESK, -844, "others");
    const router = load("back_forward");
    expect(router.open().isOpen("others")).toBe(true);
    await whole(router);
    expect(scrollBy).toHaveBeenCalledExactlyOnceWith(0, 900);
  });

  it.each([
    ["opened anew", "navigate", DESK],
    ["back from another site", "back_forward", DESK],
    ["at another address", "reload", "#/desk/r2"],
  ])("does nothing for a page %s", async (_, type, hash) => {
    kept(DESK, -844, "others", "status:a");
    const router = load(type, hash);
    expect(router.open().folds.size).toBe(0);
    expect(router.talk.folds.size).toBe(0);
    await whole(router);
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it("does nothing for another desk that is opened before the first is drawn", async () => {
    kept(DESK, -844, "others");
    const router = load();
    history.replaceState(null, "", "#/desk/r2");
    expect(router.open().folds.size).toBe(0);
    await whole(router);
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it("is over for good once another page is drawn in its place", async () => {
    kept(DESK, -844, "others");
    const router = load();
    history.replaceState(null, "", "#/desk/r2");
    router.open();
    await whole(router);
    history.replaceState(null, "", DESK);
    expect(router.open().folds.size).toBe(0);
    await whole(router);
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it.each([
    [4_999, 1],
    [5_001, 0],
  ])("waits 5 seconds from the drawing of the page: %i ms", async (ms, times) => {
    kept(DESK, -844, "others");
    const router = load();
    now += 60_000;
    const page = router.open();
    router.drawn(false);
    now += ms;
    await whole(router);
    expect(scrollBy).toHaveBeenCalledTimes(times);
    expect(page.isOpen("others")).toBe(true);
  });

  it("again before the page is there keeps the place of the first", async () => {
    kept(DESK, -844, "others");
    load();
    leave();
    expect(written()).toEqual([DESK, "-844", "others"]);
    const router = load();
    router.open();
    router.drawn(false);
    leave();
    expect(written()).toEqual([DESK, "-844", "others"]);
  });
});

describe("the person", () => {
  const acts = ["wheel", "pointerdown", "keydown"];

  it.each(acts)("ends it with a %s, and what is open stays open", async (act) => {
    kept(DESK, -844, "others");
    const router = load();
    const page = router.open();
    router.drawn(false);
    document.body.dispatchEvent(new Event(act, { bubbles: true }));
    await whole(router);
    expect(scrollBy).not.toHaveBeenCalled();
    expect(page.isOpen("others")).toBe(true);
    top = 20;
    leave();
    expect(written()).toEqual([DESK, "20", "others"]);
  });

  it.each(acts)("ends it with a %s before the page is drawn, and the folds stay closed", (act) => {
    kept(DESK, -844, "others");
    const router = load();
    document.body.dispatchEvent(new Event(act, { bubbles: true }));
    expect(router.open().folds.size).toBe(0);
  });

  it("ends it also where a part of the page keeps the event to itself", async () => {
    kept(DESK, -844);
    const router = load();
    const part = document.querySelector("main")!;
    for (const act of acts) part.addEventListener(act, (event) => event.stopPropagation());
    part.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    await whole(router);
    expect(scrollBy).not.toHaveBeenCalled();
  });

  const press = (key: string, more: KeyboardEventInit = {}) =>
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...more }));

  it.each<[string, string[], KeyboardEventInit]>([
    ["F5", ["F5"], {}],
    ["Ctrl+R", ["Control", "r"], { ctrlKey: true }],
    ["Cmd+R", ["Meta", "r"], { metaKey: true }],
    ["Ctrl+Shift+R", ["Control", "Shift", "R"], { ctrlKey: true, shiftKey: true }],
  ])("asks for another reload with %s and keeps the place of the first", (_, keys, more) => {
    kept(DESK, -844, "others");
    load();
    for (const key of keys) press(key, more);
    leave();
    expect(written()).toEqual([DESK, "-844", "others"]);
  });

  it.each<[string, KeyboardEventInit]>([
    ["End", { ctrlKey: true }],
    ["ArrowDown", { metaKey: true }],
    ["r", {}],
    ["Alt", { altKey: true }],
    ["F6", {}],
  ])("ends it with any other key: %s %j", async (key, more) => {
    kept(DESK, -844, "others");
    const router = load();
    press(key, more);
    await whole(router);
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it("does not end it by moving the mouse", async () => {
    kept(DESK, -844);
    const router = load();
    for (const event of ["pointermove", "mousemove", "scroll", "focusin"])
      document.body.dispatchEvent(new Event(event, { bubbles: true }));
    await whole(router);
    expect(scrollBy).toHaveBeenCalledOnce();
  });
});

describe("something else in its place", () => {
  /** The rest of the start has run too. */
  const started = (router: Router) => {
    expect(history.state).toEqual({});
    history.replaceState(null, "", "#/");
    dispatchEvent(new PopStateEvent("popstate"));
    expect(router.place.desk).toBeNull();
  };

  it.each(["getItem", "removeItem"] as const)("a storage that refuses `%s`", async (name) => {
    kept(DESK, -844, "others");
    vi.spyOn(Storage.prototype, name).mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    const router = load();
    expect(router.open().folds.size).toBe(0);
    await whole(router);
    expect(scrollBy).not.toHaveBeenCalled();
    started(router);
  });

  it.each([
    "",
    "x{",
    "null",
    "5",
    "{}",
    '["#/desk/r1",-844,"others"]',
    DESK,
    `${DESK}\n`,
    `${DESK}\nx\nothers`,
    `${DESK}\n\nothers`,
    `${DESK}\n \nothers`,
  ])("is taken out and ignored: %j", async (text) => {
    sessionStorage.setItem(KEY, text);
    const router = load();
    expect(written()).toBeUndefined();
    expect(router.open().folds.size).toBe(0);
    await whole(router);
    expect(scrollBy).not.toHaveBeenCalled();
    started(router);
  });
});

describe("the page", () => {
  const sheets = { state_sheet: "v1", matters: "v1" };
  /** The page with this router, before its connection. */
  function show(router: Router) {
    document.querySelector("main")!.remove();
    const fake = new FakeApp(DESK, EVENTS, sheets);
    const { lobby } = fake.link;
    const rooms = new Map([
      ["r1", { matterId: null, requestId: "q", sheet: { kind: "unconfirmed" } as const }],
    ]);
    const link = {
      ...fake.link,
      lobby: { ...lobby!, sheets: { unavailable: false, rooms } },
    };
    fake.link = { ...fake.link, phase: "connecting", lobby: null };
    Object.assign(fake, { router });
    render(Root, { app: fake.app });
    return { fake, link };
  }
  const SHEET: [string, unknown] = [
    "state_sheet_snapshot",
    { room_id: "r1", request_id: "q", target: "none:room:r1", rows: [] },
  ];

  it("goes neither before the connection is live nor before the reports", async () => {
    kept(DESK, -844, "others");
    const router = load();
    const { fake, link } = show(router);
    await tick();
    expect(scrollBy).not.toHaveBeenCalled();
    fake.link = link;
    await tick();
    await tick();
    const others = screen.getByRole("button", { name: en.desk.others });
    expect(others.getAttribute("aria-expanded")).toBe("true");
    expect(scrollBy).not.toHaveBeenCalled();
    fake.push(SHEET);
    await tick();
    await tick();
    expect(scrollBy).toHaveBeenCalledExactlyOnceWith(0, 900);
  });

  it("goes at once if no reports are asked for, or if they cannot be read", async () => {
    for (const lobbyOf of [
      (lobby: NonNullable<FakeApp["link"]["lobby"]>) => ({
        ...lobby,
        sheets: { unavailable: true, rooms: new Map() },
      }),
      (lobby: NonNullable<FakeApp["link"]["lobby"]>) => ({
        ...lobby,
        sheets: { unavailable: false, rooms: new Map() },
      }),
    ]) {
      scrollBy.mockReset();
      kept(DESK, -844);
      const { fake, link } = show(load());
      fake.link = { ...link, lobby: lobbyOf(link.lobby) };
      await tick();
      await tick();
      expect(scrollBy).toHaveBeenCalledOnce();
      cleanup();
      document.body.append(document.createElement("main"));
    }
  });

  it("keeps the folds of the page that is open now, not those of an earlier one", async () => {
    const router = load("navigate");
    const { fake, link } = show(router);
    fake.link = link;
    await tick();
    await fireEvent.click(screen.getByRole("button", { name: en.desk.others }));
    leave();
    expect(written()?.slice(2)).toEqual(["others"]);
    history.replaceState(null, "", "#/desk/r2");
    dispatchEvent(new PopStateEvent("popstate"));
    await tick();
    const others = screen.getByRole("button", { name: en.desk.others });
    expect(others.getAttribute("aria-expanded")).toBe("false");
    leave();
    expect(written()).toEqual(["#/desk/r2", "56"]);
    history.replaceState(null, "", "#/");
    dispatchEvent(new PopStateEvent("popstate"));
    changeMedia("max-width");
    await tick();
    leave();
    expect(written()).toEqual(["#/", "56"]);
    await fireEvent.click(screen.getByRole("button", { name: en.desks.listFold }));
    leave();
    expect(written()).toEqual(["#/", "56", "list"]);
  });
});

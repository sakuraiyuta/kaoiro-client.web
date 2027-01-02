import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { modal } from "../src/ui/focus";
import Root from "../src/ui/Root.svelte";
import { Router } from "../src/ui/router.svelte";
import { wire } from "./envelope";
import { FakeApp } from "./fake-app.svelte";

const hashes = ["#/", "#/desk/r1", "#/desk/r1/agent/a"];
const find = document.querySelector.bind(document);
let abort: AbortController;
let router: Router;
let nav: ReturnType<typeof browser>;
const ends: (() => void)[] = [];

/** Three entries of the history, told as a browser with a Navigation API tells them. */
function browser() {
  let at = 1;
  const trips: { resolve: () => void; reject: (reason: Error) => void }[] = [];
  const traverseTo = vi.fn((_key: string) => ({
    committed: new Promise<void>((resolve, reject) => trips.push({ resolve, reject })),
  }));
  const back = vi.fn((_options: object) => ({ committed: Promise.resolve() }));
  const api = Object.assign(new EventTarget(), { traverseTo, back });
  Object.defineProperty(api, "currentEntry", { get: () => ({ key: `k${at}`, index: at }) });
  /** The entry is current, and nothing has been told yet. */
  const commit = (to: number) => {
    at = to;
    history.replaceState(to === 2 ? { opened: true } : {}, "", hashes[to]);
  };
  const move = (to: number, { info, between }: { info?: string; between?: () => void } = {}) => {
    const event = { navigationType: "traverse", destination: { index: to }, info };
    api.dispatchEvent(Object.assign(new Event("navigate"), event));
    between?.();
    commit(to);
    dispatchEvent(new PopStateEvent("popstate"));
  };
  vi.stubGlobal("navigation", api);
  commit(1);
  return { traverseTo, back, trips, commit, move };
}

/** A window on top, as `modal` shows one. */
function shown(held = false) {
  const dialog = document.body.appendChild(document.createElement("dialog"));
  const close = (dialog.close = vi.fn());
  const attach = modal(
    () => false,
    () => held,
  );
  ends.push(attach(dialog) as () => void);
  return { dialog, close };
}

beforeEach(() => {
  i18n.locale = "en";
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  document.body.innerHTML = "<main></main>";
  nav = browser();
  abort = new AbortController();
  router = new Router();
  router.start(abort.signal);
});
afterEach(() => {
  cleanup();
  ends.splice(0).forEach((end) => end());
  abort.abort();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  history.replaceState(null, "", "#/");
});

describe("back with a window open", () => {
  it("returns to the page, and closes the window only once it is there", () => {
    const window_ = shown();
    nav.move(0);
    expect(nav.traverseTo).toHaveBeenCalledExactlyOnceWith("k1");
    expect(router.place.desk).toBe("r1");
    expect(window_.close).not.toHaveBeenCalled();
    nav.move(1);
    expect(window_.close).toHaveBeenCalledOnce();
  });

  it.each([
    ["a move forward", () => (shown(), nav.move(2))],
    ["the conversation", () => ((shown().dialog.dataset.address = ""), nav.move(0))],
    ["a window that opens after the move", () => nav.move(0, { between: () => shown() })],
    ["the client's own return", () => (shown(), nav.move(0, { info: "own" }))],
  ])("takes nothing from %s", (_name, act) => {
    act();
    expect(nav.traverseTo).not.toHaveBeenCalled();
  });

  it("closes nothing once another window is on top, or while one cannot close", () => {
    const first = shown();
    nav.move(0, { between: () => shown() });
    nav.move(1);
    const busy = shown(true);
    nav.move(0);
    nav.move(1);
    expect(nav.traverseTo).toHaveBeenCalledTimes(2);
    expect(first.close).not.toHaveBeenCalled();
    expect(busy.close).not.toHaveBeenCalled();
  });

  it("closes the explanation alone, and not one that came later", () => {
    const window_ = shown();
    const [first, second] = [{ hidePopover: vi.fn() }, { hidePopover: vi.fn() }];
    let note = first as unknown as Element;
    vi.spyOn(document, "querySelector").mockImplementation((s) =>
      s.includes(":popover-open") ? note : find(s),
    );
    nav.move(0);
    nav.move(1);
    nav.move(0, { between: () => (note = second as unknown as Element) });
    nav.move(1);
    expect(first.hidePopover).toHaveBeenCalledOnce();
    expect(second.hidePopover).not.toHaveBeenCalled();
    expect(window_.close).not.toHaveBeenCalled();
  });

  it("makes the last waiting move once back, and none from another place", () => {
    shown();
    nav.move(0);
    router.replace({ desk: "r2" });
    router.replace({ desk: "r3" });
    expect(location.hash).toBe("#/");
    nav.move(1);
    expect(location.hash).toBe("#/desk/r3");
    nav.move(2);
    nav.move(1);
    router.replace({ desk: "r2" });
    nav.move(0);
    expect(location.hash).toBe("#/");
  });

  it("ends once, whether the traversal is refused or settles before the report", async () => {
    const window_ = shown();
    nav.move(0);
    nav.trips[0]!.reject(new Error("gone"));
    await tick();
    expect(router.place.desk).toBeNull();
    nav.move(2);
    nav.move(1);
    nav.commit(2);
    nav.trips[1]!.resolve();
    await tick();
    dispatchEvent(new PopStateEvent("popstate"));
    expect(window_.close).toHaveBeenCalledOnce();
  });

  it("moves nothing once its signal has ended", async () => {
    const window_ = shown();
    nav.move(0);
    router.replace({ desk: "r2" });
    abort.abort();
    nav.commit(1);
    nav.trips[0]!.resolve();
    await tick();
    expect(window_.close).not.toHaveBeenCalled();
    expect(location.hash).toBe("#/desk/r1");
  });

  it("leaves a conversation whose agent the server deleted, once it is back", async () => {
    const rooms = { rooms: [{ id: "r1", name: "One" }], memberships: { a: "r1" } };
    const events: [string, unknown][] = [
      ["snapshot", { agents: { a: wire("a") } }],
      ["rooms_snapshot", rooms],
    ];
    const fake = new FakeApp("", events, { action_marker: "v1" });
    fake.router = router as never;
    render(Root, { app: fake.app });
    nav.move(2);
    await tick();
    await fireEvent.click(screen.getAllByRole("button", { name: en.settings.title })[0]!);
    nav.move(1);
    fake.push(["agent_deleted", { agent_id: "a" }]);
    await tick();
    expect(nav.back).not.toHaveBeenCalled();
    nav.move(2);
    expect(nav.back).toHaveBeenCalledExactlyOnceWith({ info: "own" });
  });
});

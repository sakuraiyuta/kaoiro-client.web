import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Router } from "../src/ui/router.svelte";

describe("the history", () => {
  let abort: AbortController;
  let router: Router;
  const moved = () => new Promise((done) => addEventListener("hashchange", done, { once: true }));
  const visit = async (hash: string) => {
    const done = moved();
    location.hash = hash;
    await done;
  };
  beforeEach(() => {
    history.replaceState(null, "", "#/");
    abort = new AbortController();
    router = new Router();
    router.start(abort.signal);
  });
  afterEach(() => {
    abort.abort();
    history.replaceState(null, "", "#/");
  });

  it("hands what lies over a page the state of that page", () => {
    const page = router.open();
    expect(router.page).toBe(page);
  });

  it("closing a conversation goes back to where it was opened", async () => {
    await visit("#/desk/r1");
    const { length } = history;
    await visit("#/desk/r1/agent/a");
    const back = vi.spyOn(history, "back");
    const done = moved();
    router.closeAgent();
    await done;
    expect(back).toHaveBeenCalledOnce();
    expect(router.place).toEqual({ desk: "r1", agent: null });
    expect(history.length).toBe(length + 1);
  });

  it("is at the new place before the browser scrolls the page back", async () => {
    await visit("#/desk/r1");
    const places: (string | null)[] = [];
    // The browser scrolls between the two events; this listener comes after the router.
    addEventListener("popstate", () => places.push(router.place.desk), { signal: abort.signal });
    await visit("#/");
    const done = moved();
    history.back();
    await done;
    expect(places).toEqual([null, "r1"]);
  });

  it("starts nothing again for a link to where the person is", async () => {
    await visit("#/desk/r1/agent/a");
    const { place } = router;
    dispatchEvent(new PopStateEvent("popstate"));
    expect(router.place).toBe(place);
  });

  it("closing one that was opened by its address does not leave the page", async () => {
    abort.abort();
    history.replaceState(null, "", "#/desk/r1/agent/a");
    abort = new AbortController();
    router = new Router();
    router.start(abort.signal);
    const back = vi.spyOn(history, "back");
    const replace = vi.spyOn(router, "replace").mockReturnValue();
    router.closeAgent();
    expect(back).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledExactlyOnceWith({ desk: "r1" });
  });

  it("does not take a visited conversation for one that was just opened", async () => {
    abort.abort();
    history.replaceState(null, "", "#/desk/r1/agent/a");
    abort = new AbortController();
    router = new Router();
    router.start(abort.signal);
    await visit("#/desk/r1");
    const done = moved();
    history.back();
    await done;
    expect(router.place.agent).toBe("a");
    expect(history.state).toEqual({});
  });
});

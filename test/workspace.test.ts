import { flushSync } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Leads } from "../src/leads.svelte";
import { PersonaImages } from "../src/personas.svelte";
import type { Outcome } from "../src/protocol/connection";
import { Workspace } from "../src/workspace.svelte";
import { watch } from "./watch.svelte";

const images = () => ({ release: vi.fn() }) as unknown as PersonaImages;
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe("sending", () => {
  let answer: (outcome: Outcome) => void;
  const request = vi.fn();
  const create = () => new Workspace(images(), request, () => null);
  beforeEach(() => {
    request.mockReset();
    request.mockImplementation(() => new Promise<Outcome>((resolve) => (answer = resolve)));
  });

  it("clears the draft only when the server passed the message on", async () => {
    const workspace = create();
    workspace.write("a", " hello ");
    const sending = workspace.send("a");
    expect(request).toHaveBeenCalledExactlyOnceWith("instruction", {
      agent_id: "a",
      text: "hello",
    });
    expect(workspace.sends.get("a")).toEqual({ kind: "sending" });
    expect(workspace.drafts.get("a")).toBe(" hello ");
    answer({ kind: "done", reply: {} });
    await sending;
    expect(workspace.sends.get("a")).toEqual({ kind: "passed_on" });
    expect(workspace.drafts.has("a")).toBe(false);
  });

  it.each([
    [{ kind: "refused", reason: "agent_unavailable" }],
    [{ kind: "unconfirmed" }],
  ] satisfies [Outcome][])("keeps the draft and sends nothing again after %j", async (outcome) => {
    const workspace = create();
    workspace.write("a", "hello");
    const sending = workspace.send("a");
    answer(outcome);
    await sending;
    expect(workspace.sends.get("a")).toEqual(outcome);
    expect(workspace.drafts.get("a")).toBe("hello");
    expect(request).toHaveBeenCalledOnce();
  });

  it("sends once while an answer is awaited, and nothing empty", async () => {
    const workspace = create();
    workspace.write("a", "  ");
    await workspace.send("a");
    expect(request).not.toHaveBeenCalled();
    workspace.write("a", "one");
    void workspace.send("a");
    void workspace.send("a");
    expect(request).toHaveBeenCalledOnce();
  });

  it("keeps what was typed while the message was on its way", async () => {
    const workspace = create();
    workspace.write("a", "one");
    const sending = workspace.send("a");
    workspace.write("a", "one and two");
    answer({ kind: "done", reply: {} });
    await sending;
    expect(workspace.drafts.get("a")).toBe("one and two");
  });

  it("keeps the warning after an unconfirmed message while the person writes on", async () => {
    const workspace = create();
    workspace.write("a", "one");
    const sending = workspace.send("a");
    answer({ kind: "unconfirmed" });
    await sending;
    workspace.write("a", "one!");
    expect(workspace.sends.get("a")).toEqual({ kind: "unconfirmed" });
  });

  it("leaves nothing behind when the login ends, also not from a late answer", async () => {
    const workspace = create();
    workspace.write("a", "secret");
    const sending = workspace.send("a");
    workspace.end();
    answer({ kind: "unconfirmed" });
    await sending;
    expect(workspace.drafts.size + workspace.sends.size).toBe(0);
    expect(workspace.images.release).toHaveBeenCalledOnce();
  });
});

describe("persona images", () => {
  const png = () => new Response("x", { headers: { "content-type": "image/png" } });
  const manifest = (states: object) =>
    new Response(JSON.stringify({ version: "1", personas: { mio: { name: "Mio", states } } }));
  const calls: { url: string; init: RequestInit }[] = [];
  let answers: (() => Response)[];
  const fetchFn = ((url: string, init: RequestInit) => {
    calls.push({ url, init });
    const next = answers.shift();
    return next === undefined ? Promise.reject(new TypeError("network")) : Promise.resolve(next());
  }) as unknown as typeof fetch;
  const create = () => new PersonaImages("https://kaoiro.test", () => "tok", fetchFn);

  beforeEach(() => {
    calls.length = 0;
    let made = 0;
    URL.createObjectURL = vi.fn(() => `blob:${++made}`);
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => vi.restoreAllMocks());

  it("loads each image once with the token and falls back to idle", async () => {
    answers = [() => manifest({ idle: { url: "/personas/mio/idle.png?v=1&auth=1" } }), png];
    const store = create();
    store.load("mio", "idle");
    expect(calls).toHaveLength(0);
    await store.refresh();
    store.load("mio", "thinking");
    store.load("mio", "idle");
    await settle();
    expect(calls.map(({ url }) => url)).toEqual([
      "https://kaoiro.test/api/personas",
      "https://kaoiro.test/personas/mio/idle.png?v=1&auth=1&client=1",
    ]);
    expect(calls[1]!.init.headers).toEqual({ Authorization: "Bearer tok" });
    expect(store.url("mio", "thinking")).toBe("blob:1");
    expect(store.url("nobody", "idle")).toBeNull();
  });

  it("sends the token to no other server", async () => {
    answers = [
      () =>
        manifest({
          idle: { url: "https://evil.test/a.png" },
          done: { url: "//evil.test/a.png" },
          error: { url: "/\\evil.test/a.png" },
        }),
    ];
    const store = create();
    await store.refresh();
    for (const state of ["idle", "done", "error"]) store.load("mio", state);
    await settle();
    expect(calls).toHaveLength(1);
  });

  it("reads a failed image once more past the cache, then waits for the next connection", async () => {
    const list = () => manifest({ idle: { url: "/a.png" } });
    answers = [list];
    const store = create();
    await store.refresh();
    const stop = watch(() => store.load("mio", "idle"));
    flushSync();
    await settle();
    flushSync();
    await settle();
    expect(calls.map(({ init }) => init.cache)).toEqual(["default", "default", "reload"]);
    answers = [list, png];
    await store.refresh();
    flushSync();
    await settle();
    expect(store.url("mio", "idle")).toBe("blob:1");
    stop();
  });

  it("frees the images at the end and ignores a late one", async () => {
    answers = [() => manifest({ idle: { url: "/a.png" }, done: { url: "/b.png" } }), png, png];
    const store = create();
    await store.refresh();
    store.load("mio", "idle");
    await settle();
    store.load("mio", "done");
    store.release();
    await settle();
    expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:1");
    expect(URL.createObjectURL).toHaveBeenCalledOnce();
    expect(store.url("mio", "idle")).toBeNull();
  });
});

describe("the lead of a room", () => {
  beforeEach(() => localStorage.clear());

  it("is remembered by the browser and can be taken back", () => {
    new Leads(localStorage).choose("r1", "a");
    const leads = new Leads(localStorage);
    expect(leads.of("r1")).toBe("a");
    expect(leads.of("constructor")).toBeNull();
    leads.choose("r1", null);
    expect(new Leads(localStorage).of("r1")).toBeNull();
  });

  it("is nobody when the record is unreadable or storage is refused", () => {
    localStorage.setItem("kaoiro-client-ng.leads", '{"r1":5');
    expect(new Leads(localStorage).of("r1")).toBeNull();
    const leads = new Leads(null);
    leads.choose("r1", "a");
    expect(leads.of("r1")).toBe("a");
  });
});

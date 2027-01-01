// @vitest-environment node
import { createHash } from "node:crypto";
import { PRODUCT_NAME } from "../src/product";
import type { PushReply } from "../src/auth/enrollment";
import { notificationScript } from "../vite.config";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface Shown {
  title: string;
  tag: string;
  body: string;
  data: unknown;
  silent?: boolean;
  renotify?: boolean;
  close: () => void;
}
interface Page {
  id: string;
  focused: boolean;
  focus: () => Promise<void>;
}
type Handler = (event: object) => void;

const code = await notificationScript("https://kaoiro.test");
/** What the browser was asked for, in the order in which it answered. */
let done: string[];
let shown: Shown[];
let pages: Page[];
/** While this is set, the browser does not answer when it is asked to show one. */
let held: Promise<void> | null;
let handlers: Map<string, Handler>;
let waits: Promise<unknown>[];

const page = (id: string, focused = false): Page => ({
  id,
  focused,
  focus: async () => void done.push(`focus ${id}`),
});

const server = "https://kaoiro.test";
const endpoint = "https://relay.test/one";
const digest = createHash("sha256").update(endpoint).digest("hex");
const choices = { language: "en", turn_ends: true, excluded: ["x"] } as const;
const visit = { type: "check", kept: true, reason: "visit" };
const state = { type: "state" };
const stop = { type: "stop", mode: "owner" };
const off = { ...stop, mode: "off" };
const save = (generation: string) => ({
  type: "save",
  generation,
  digest,
  choices,
  waitToken: "first",
  expiresAt: Date.now() + 60000,
});

const fetchWait = vi.fn<typeof fetch>();
let sub: string | null;
let row: Record<string, unknown> | undefined;
let broken: boolean;
let remove: () => Promise<boolean>;
let beforeOpen: () => void | Promise<void>;
let beforeRead: () => void | Promise<void>;
let beforeList: () => void | Promise<void>;
let beforeShow: () => void;
let startBundle: () => Promise<void>;
const skipWaiting = vi.fn(async () => {});

function pause() {
  let start = () => {};
  let release = () => {};
  const started = new Promise<void>((resolve) => (start = resolve));
  const pending = new Promise<void>((resolve) => (release = resolve));
  return {
    started,
    release,
    wait: () => {
      start();
      return pending;
    },
  };
}

// A transaction only publishes its write on completion.
function open() {
  const read = { result: structuredClone(row), onsuccess: () => {} };
  const store = {
    get: () => {
      queueMicrotask(complete);
      return read;
    },
    put: (next: typeof row) => {
      pending = structuredClone(next);
    },
  };
  let pending = row;
  let aborted = false;
  const tx = {
    objectStore: () => store,
    abort: () => {
      aborted = true;
    },
    onabort: () => {},
    oncomplete: () => {},
  };
  const request = {
    result: { transaction: () => tx, close: () => {} },
    onsuccess: () => {},
    onerror: () => {},
  };
  Promise.resolve(beforeOpen()).then(
    () => request.onsuccess(),
    () => request.onerror(),
  );
  function complete() {
    read.onsuccess();
    if (aborted || broken) return tx.onabort();
    row = pending;
    tx.oncomplete();
  }
  return request;
}

async function call(message: object, user = "A") {
  let reply: PushReply | undefined;
  fire("message", {
    source: { id: user },
    data: { server, user, ...message },
    ports: [
      {
        postMessage: (result: PushReply) => {
          reply = result;
        },
      },
    ],
  });
  await waits.at(-1);
  return reply;
}

async function check(user = "A", message: object = visit) {
  const result = await call(message, user);
  if (result?.kind !== "state") throw Error("Expected state");
  return result;
}

async function enroll(user = "A") {
  const { generation } = await check(user);
  sub = endpoint;
  expect(await call(save(generation), user)).toEqual({ kind: "saved" });
  return generation;
}

afterEach(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  row = undefined;
  sub = null;
  broken = false;
  beforeOpen = beforeRead = beforeShow = beforeList = () => {};
  remove = async () => {
    sub = null;
    return true;
  };

  [done, shown, pages, held, handlers, waits] = [
    [],
    [],
    [page("p1"), page("p2")],
    null,
    new Map(),
    [],
  ];
  const self = {
    addEventListener: (name: string, handler: Handler) => handlers.set(name, handler),
    skipWaiting,
    clients: {
      matchAll: async (options: object) => {
        expect(options).toEqual({ type: "window", includeUncontrolled: true });
        return pages;
      },
      get: async (id: string) => pages.find((one) => one.id === id),
      openWindow: async (url: string) => void done.push(`open ${url}`),
    },
    registration: {
      pushManager: {
        getSubscription: async () => {
          await beforeRead();
          return sub && { endpoint: sub, unsubscribe: remove };
        },
      },
      getNotifications: async (options?: { tag: string }) => {
        await beforeList();
        return shown.filter((n) => !options || options.tag === n.tag);
      },
      showNotification: async (title: string, options: Omit<Shown, "title" | "close">) => {
        beforeShow();
        await held;
        const one: Shown = {
          title,
          ...options,
          close: () => {
            done.push(`close ${one.tag}`);
            shown = shown.filter((other) => other !== one);
          },
        };
        done.push(`show ${one.tag}`);
        shown = [...shown.filter(({ tag }) => tag !== one.tag), one];
      },
    },
  };
  fetchWait.mockReset();
  startBundle = async () => {
    const bundle = await notificationScript(null);
    new Function("self", "indexedDB", "fetch", "navigator", "location", bundle)(
      self,
      { open },
      fetchWait,
      { languages: ["en"] },
      { origin: server },
    );
  };
  new Function("self", "indexedDB", "fetch", "navigator", code)(self, { open }, fetchWait, {
    languages: ["de", "ja-JP"],
  });
});

it("uses the cookie and stored digest for the bundled worker's push lookup", async () => {
  await startBundle();
  const generation = await enroll("~");
  expect(await call({ ...save(generation), waitToken: digest }, "~")).toEqual({ kind: "saved" });
  fetchWait.mockResolvedValueOnce(reply());
  await push();
  expect(fetchWait).toHaveBeenCalledWith(
    server + "/api/push/wait",
    expect.objectContaining({
      credentials: "same-origin",
      headers: { "X-Push-Device": digest },
    }),
  );
  expect(shown).toMatchObject([notice]);
});

const fire = (name: string, event: object) =>
  handlers.get(name)!({ waitUntil: (one: Promise<unknown>) => waits.push(one), ...event });
const ask = (from: string, data: unknown) => fire("message", { data, source: { id: from } });
const show = (from: string, tag: string) =>
  ask(from, { type: "show", tag, title: `t-${tag}`, body: "2 waiting" });
const close = (from: string, all = false) => ask(from, { type: "close", all });
const settle = () => Promise.allSettled(waits);
const tags = () => shown.map(({ tag }) => tag);

it("shows what a page asks for, unless a page of the client has the focus", async () => {
  show("p1", "q1");
  await settle();
  expect(shown).toMatchObject([
    { title: "t-q1", tag: "q1", body: "2 waiting", data: { page: "p1" } },
  ]);
  pages = [page("p1"), page("p2", true)];
  show("p1", "q2");
  await settle();
  expect(done).toEqual(["show q1"]);
});

it("closes the one with another tag before it, and leaves the same one to the browser", async () => {
  show("p1", "q1");
  show("p2", "q1");
  await settle();
  expect(done).toEqual(["show q1", "show q1"]);
  expect(shown).toMatchObject([{ data: { page: "p2" } }]);
  show("p1", "q2");
  await settle();
  expect(done.slice(2)).toEqual(["close q1", "show q2"]);
});

it("does one thing after another, also while the browser takes its time", async () => {
  let go = () => {};
  held = new Promise((resolve) => (go = resolve));
  show("p1", "q1");
  close("p1");
  show("p1", "q2");
  await new Promise((resolve) => setTimeout(resolve));
  expect(done).toEqual([]);
  go();
  await settle();
  expect(done).toEqual(["show q1", "close q1", "show q2"]);
});

it("goes on after the browser refused something", async () => {
  held = Promise.reject(new TypeError("no permission"));
  show("p1", "q1");
  await settle();
  held = null;
  show("p1", "q2");
  await settle();
  expect(tags()).toEqual(["q2"]);
});

it("closes what the page asked for, or all of them", async () => {
  show("p1", "q1");
  close("p2");
  await settle();
  expect(tags()).toEqual(["q1"]);
  close("p1");
  await settle();
  expect(tags()).toEqual([]);
  show("p1", "q1");
  close("p2", true);
  await settle();
  expect(tags()).toEqual([]);
  // A page that did not hear of it can still ask, and that one stays.
  show("p1", "q2");
  await settle();
  expect(tags()).toEqual(["q2"]);
});

describe("the answer on which a page plays its sound", () => {
  let now: number;
  let heard: string[];
  const loud = (from: string, tag: string, type = "show") =>
    fire("message", {
      data: { type, tag, title: `t-${tag}`, body: "2 waiting" },
      source: { id: from },
      ports: [{ postMessage: () => heard.push(`${from} ${tag}`) }],
    });
  const at = async (time: number, from: string, tag: string) => {
    now = time;
    loud(from, tag);
    await settle();
    return heard.splice(0);
  };
  beforeEach(() => {
    now = 50;
    heard = [];
    vi.spyOn(performance, "now").mockImplementation(() => now);
  });
  afterEach(() => void vi.restoreAllMocks());

  it.each(["separate", "bundle"])("comes at most once in three seconds: %s", async (build) => {
    if (build === "bundle") await startBundle();
    expect(await at(50, "p1", "q1")).toEqual(["p1 q1"]);
    expect(await at(60, "p2", "q1")).toEqual([]);
    expect(await at(3_049, "p2", "q2")).toEqual([]);
    expect(await at(3_050, "p1", "q3")).toEqual(["p1 q3"]);
    expect(await at(6_150, "p1", "q3")).toEqual(["p1 q3"]);
    expect(tags()).toEqual(["q3"]);
  });

  it.each([true, false])("protects other tags and the next cue, shared: %s", async (shared) => {
    const end = shared ? "kaoiro:wait" : "end";
    show("p1", shared ? "error" : "permission");
    loud("p1", end, "completion");
    await settle();
    expect(tags()).toEqual([shared ? "error" : "permission", end]);
    expect(heard.splice(0)).toEqual(["p1 " + end]);
    expect(await at(1050, "p2", "permission2")).toEqual(["p2 permission2"]);
    expect(tags()).toEqual(["permission2"]);
  });
  it.each(["separate", "bundle"])(
    "checks another desk and keeps the shared completion on empty: %s",
    async (build) => {
      if (build === "bundle") await startBundle();
      const focus = (path: string) => Object.assign(page("other", true), { url: server + path });
      pages = [focus("/web/#/other")];
      loud("p1", "end", "completion");
      await settle();
      expect(tags()).toEqual([]);
      pages = build === "bundle" ? [focus("/index.html")] : [];
      show("p1", "kaoiro:wait");
      loud("p1", "kaoiro:wait", "completion");
      ask("p1", { type: "close", all: false, waiting: true });
      await settle();
      expect(shown).toMatchObject([{ tag: "kaoiro:wait", data: { completion: true } }]);
      expect(heard).toEqual(["p1 kaoiro:wait"]);
      loud("p2", "next", "completion");
      await settle();
      expect(tags()).toEqual(["next"]);
      expect(heard).toHaveLength(1);
      close("p2");
      await settle();
      expect(tags()).toEqual([]);
    },
  );
  it("is counted from the answer before it, not from the request", async () => {
    let go = () => {};
    held = new Promise((resolve) => (go = resolve));
    loud("p1", "q1");
    await new Promise((resolve) => setTimeout(resolve));
    expect(heard).toEqual([]);
    now = 450;
    go();
    await settle();
    expect(heard.splice(0)).toEqual(["p1 q1"]);
    expect(await at(3_150, "p2", "q2")).toEqual([]);
    expect(await at(3_450, "p2", "q3")).toEqual(["p2 q3"]);
  });

  it("does not come for what was not shown, and the next one has it", async () => {
    pages = [page("p1"), page("p2", true)];
    expect(await at(50, "p1", "q1")).toEqual([]);
    pages = [page("p1"), page("p2")];
    held = Promise.reject(new TypeError("no permission"));
    expect(await at(60, "p1", "q1")).toEqual([]);
    held = null;
    show("p1", "q1");
    expect(await at(70, "p1", "q1")).toEqual(["p1 q1"]);
  });

  it("comes for the shared tag too, but not for a push", async () => {
    await push();
    expect(await at(60, "p1", "kaoiro:wait")).toEqual(["p1 kaoiro:wait"]);
    now = 4_000;
    await push();
    expect(heard).toEqual([]);
    expect(await at(4_010, "p1", "kaoiro:wait")).toEqual(["p1 kaoiro:wait"]);
  });
});

it("leads to the page that asked, and to the start of the client if that is gone", async () => {
  const click = async (data: unknown) => {
    const notification = { data, close: () => done.push("closed") };
    fire("notificationclick", { notification });
    await settle();
    return done.splice(0);
  };
  expect(await click({ page: "p1" })).toEqual(["closed", "focus p1"]);
  pages = [page("p2")];
  expect(await click({ page: "p1" })).toEqual(["closed", "open /"]);
  expect(await click(null)).toEqual(["closed", "open /"]);
});

it("answers a click in its turn, so that the same tag is replaced first", async () => {
  show("p1", "q1");
  await settle();
  const [first] = shown;
  let go = () => {};
  held = new Promise((resolve) => (go = resolve));
  show("p2", "q1");
  fire("notificationclick", { notification: first });
  await new Promise((resolve) => setTimeout(resolve));
  expect([done, tags()]).toEqual([["show q1"], ["q1"]]);
  go();
  await settle();
  expect(done).toEqual(["show q1", "show q1", "close q1", "focus p1"]);
});

it("handles no request of the page and ignores what it does not know", async () => {
  expect([...handlers.keys()].sort()).toEqual(["install", "message", "notificationclick", "push"]);
  for (const data of [null, undefined, "show", {}, { type: "constructor" }]) ask("p1", data);
  await settle();
  expect([done, waits]).toEqual([[], []]);
});

it("rejects malformed, foreign and unknown requests before the queue", async () => {
  for (const m of [
    { ...visit, server: "https://other.test" },
    { ...visit, reason: "on" },
    { ...visit, kept: 1 },
    { ...stop, mode: "unknown" },
    { ...stop, user: "" },
    { ...save("g"), choices: {} },
    { ...save("g"), choices: { ...choices, excluded: [1] } },
    { ...save("g"), digest: "short" },
    { ...save("g"), digest: 1 },
    { ...save("g"), waitToken: " " },
    { ...save("g"), type: "other" },
  ])
    expect(await call(m)).toBeUndefined();
  expect(waits).toHaveLength(0);
});

it("keeps page notices, clicks and close independent of a broken transaction", async () => {
  broken = true;
  expect(await call(visit)).toEqual({ kind: "failed" });
  show("p1", "first");
  await settle();
  fire("notificationclick", { notification: shown[0] });
  show("p1", "second");
  close("p1");
  await settle();
  expect(done).toEqual(["show first", "close first", "focus p1", "show second", "close second"]);
});

it("checks tab-only visitors before kept logins and rejects a stale On", async () => {
  const generation = await enroll();
  expect(await call(visit, "")).toEqual({ kind: "different" });
  expect(await check()).toMatchObject({ generation, choices, matches: true });
  const b = await check("B", { ...visit, kept: false });
  expect(b.generation).not.toBe(generation);
  expect(b.choices).toBeUndefined();
  expect(sub).toBeNull();
  const on = { ...visit, reason: "on", generation };
  expect(await call(on)).toEqual({ kind: "stale" });
  expect(await call(state)).toEqual({ kind: "different" });
  expect(await check("B", state)).toEqual(b);
  sub = endpoint;
  expect(await call(save(generation))).toEqual({ kind: "different" });
  expect(await call({ ...stop, generation })).toEqual({ kind: "different" });
  expect(sub).toBe(endpoint);
  for (const reason of ["visit", "on"]) {
    expect(await check("B", { ...visit, reason, generation: b.generation })).toEqual(b);
    expect(sub).toBe(endpoint);
  }
  expect(await check("B", { ...visit, reason: "open" })).toMatchObject({ lost: true, digest });
  expect(sub).toBeNull();
});

it("saves consent only with a matching pair, then accepts choices alone", async () => {
  const { generation } = await check();
  const update = { type: "choices", choices, generation };
  expect(await call(update)).toEqual({ kind: "stale" });
  expect(await call(save(generation))).toEqual({ kind: "stale" });
  sub = endpoint;
  const extra = { login: "unwanted" };
  const put = { ...save(generation), ...extra, choices: { ...choices, ...extra } };
  expect(await call({ ...put, expiresAt: Date.now() })).toEqual({ kind: "stale" });
  broken = true;
  expect(await call(put)).toEqual({ kind: "failed" });
  broken = false;
  expect((await check("A", state)).choices).toBeUndefined();
  expect(await call(put)).toEqual({ kind: "saved" });
  expect(JSON.stringify(row)).not.toContain("unwanted");
  const changed = { ...choices, excluded: [] };
  expect(await call({ ...update, choices: changed })).toEqual({ kind: "saved" });
  vi.spyOn(Date, "now").mockReturnValue(put.expiresAt);
  expect(await check("A", state)).toMatchObject({
    generation,
    matches: true,
    choices: changed,
    expiresAt: put.expiresAt,
  });
  sub = null;
  expect(await check("A", state)).toMatchObject({ generation, matches: false, choices: changed });
  const lost = await check();
  expect(lost).toMatchObject({ lost: true, digest });
  expect(lost.generation).not.toBe(generation);
  expect((await check("A", state)).choices).toBeUndefined();
});

it("commits removal before reading, ignores old stamps on stops and never returns a stamp", async () => {
  const old = await enroll();
  const reads: unknown[] = [];
  beforeRead = () => {
    reads.push(row);
  };
  expect(await call(off)).toEqual({ kind: "stopped", digest });
  expect(reads[0]).toMatchObject({ pending: true, generation: expect.not.stringMatching(old) });
  expect(reads[0]).not.toHaveProperty("key");
  expect((await check("A", state)).choices).toBeUndefined();
  await enroll();
  expect(await call({ ...stop, generation: old })).toEqual({ kind: "stopped", digest });
  expect(await call(stop)).toEqual({ kind: "stopped" });
  expect(sub).toBeNull();
  expect(await check()).toMatchObject({ choices, matches: false });
  sub = endpoint;
  expect(await call(save(old))).toEqual({ kind: "stale" });
  expect(await call({ ...visit, kept: false })).toEqual({ kind: "stopped", digest });
  await enroll("B");
  expect(await call({ ...stop, mode: "all" })).toEqual({ kind: "stopped" });
  expect(sub).toBeNull();
  expect(await check("B")).toMatchObject({ choices, matches: false });
  await enroll("B");
  await call({ ...visit, kept: false }, "");
  expect(sub).toBeNull();
});

it("erases shared-token consent during an all-owner stop", async () => {
  await enroll("~");
  expect(await call({ ...stop, mode: "all", erase: true }, "~")).toEqual({
    kind: "stopped",
    digest,
  });
  expect((await check("~", state)).choices).toBeUndefined();
  expect(sub).toBeNull();
  await enroll("~");
  expect(await call({ ...visit, kept: false }, "")).toEqual({ kind: "stopped", digest: undefined });
  expect((await check("~", state)).choices).toBeUndefined();
});

it.each(["off", "shared logout"])("erases consent after a failed %s", async (cause) => {
  const user = cause === "off" ? "A" : "~";
  await enroll(user);
  remove = async () => false;
  const first = cause === "off" ? off : { ...stop, mode: "all", erase: true };
  expect(await call(first, user)).toEqual({ kind: "failed" });
  remove = async () => {
    sub = null;
    return true;
  };
  const retry = cause === "off" ? off : { ...stop, erase: true };
  expect(await call(retry, user)).toMatchObject({ kind: "stopped" });
  expect((await check(user, state)).choices).toBeUndefined();
  expect(sub).toBeNull();
});

it("keeps the new owner's subscription and consent on the old owner's stop", async () => {
  await enroll("B");
  expect(await call(stop, "A")).toEqual({ kind: "different" });
  expect(await check("B", state)).toMatchObject({ choices, matches: true });
  expect(sub).toBe(endpoint);
});

it("replays failed cleanup before replying and releases the queue only after removal", async () => {
  await enroll();
  remove = async () => false;
  expect(await call(stop)).toEqual({ kind: "failed" });
  expect(row?.pending).toBe(true);
  expect(await call(state)).toEqual({ kind: "failed" });
  let go = () => {};
  const hold = new Promise<boolean>((resolve) => (go = () => resolve(true)));
  remove = () => hold;
  const b = call(visit, "B");
  const next = call(state, "B");
  await new Promise((resolve) => setTimeout(resolve));
  expect(row?.user).toBe("A");
  sub = null;
  go();
  expect(await b).toMatchObject({ kind: "state" });
  expect(await next).toEqual(await b);
  expect(row?.pending).toBe(false);
});

const tag = "kaoiro:wait";
const named = { kind: "waiting_question", name: "A" };
const notice = { tag, title: "Action requested - A", body: "Waiting for an answer" };
const generic = { tag, title: PRODUCT_NAME, body: "An agent may need your attention" };
const reply = (wait: unknown = named, language = "en") => Response.json({ language, wait });
async function push() {
  const count = waits.length;
  fire("push", { data: { server: "https://other.test" } });
  expect(waits).toHaveLength(count + 1);
  await waits[count];
}

it("uses only the built destination, even in focus, and falls back without clearing", async () => {
  await enroll();
  pages = [page("p1", true)];
  fetchWait.mockResolvedValueOnce(reply());
  await push();
  expect(fetchWait).toHaveBeenCalledWith(
    server + "/api/push/wait",
    expect.objectContaining({
      headers: { Authorization: "PushWait first" },
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
    }),
  );
  expect(code).not.toContain("Bearer");
  expect(shown).toMatchObject([notice]);
  for (const status of [401, 403]) {
    fetchWait.mockResolvedValueOnce(new Response(null, { status }));
    await push();
    expect(shown).toMatchObject([{ tag, title: PRODUCT_NAME, body: "対応が必要かもしれません" }]);
  }
  fetchWait.mockResolvedValueOnce(reply({ kind: "other" }));
  await push();
  expect(shown).toMatchObject([generic]);
  fetchWait.mockResolvedValueOnce(reply(null, "ja"));
  await push();
  expect(shown).toMatchObject([
    { title: PRODUCT_NAME, body: "対応待ちはなくなったようです", silent: true },
  ]);
  fetchWait.mockResolvedValueOnce(reply({ kind: "waiting_input", name: "😀".repeat(81) }, "ja"));
  await push();
  expect(shown).toMatchObject([{ title: "ターン終了 - " + "😀".repeat(80), body: "入力待ち" }]);
  fetchWait.mockResolvedValueOnce(reply({ kind: "waiting_permission", name: "<u>" }));
  await push();
  expect(shown).toMatchObject([
    { title: "Action requested - <u>", body: "Waiting for permission" },
  ]);
  close("p1", true);
  await settle();
  expect(shown).toEqual([]);
});

it("never looks up an expired, missing or mismatched pair or failed pending cleanup", async () => {
  const generation = await enroll();
  const expiresAt = Date.now() + 30000;
  await call({ ...save(generation), expiresAt });
  const clock = vi.spyOn(Date, "now").mockReturnValue(expiresAt);
  await push();
  clock.mockRestore();
  sub = endpoint + "2";
  await push();
  sub = null;
  await push();
  sub = endpoint;
  broken = true;
  await push();
  broken = false;
  remove = async () => {
    throw Error("offline");
  };
  expect(await call(stop)).toEqual({ kind: "failed" });
  await push();
  expect(row?.pending).toBe(true);
  remove = async () => {
    sub = null;
    return true;
  };
  await push();
  expect(row?.pending).toBe(false);
  expect(sub).toBeNull();
  expect(done).toEqual([...Array(5).fill("show " + tag), "close " + tag, "show " + tag]);
  expect(fetchWait).not.toHaveBeenCalled();
  expect(shown).toMatchObject([{ title: PRODUCT_NAME }]);
});

it.each([
  "B visits",
  "B enrolls",
  "Off",
  "stop twice",
  "A returns",
  "new key",
  "new expiry",
  "expires",
  "subscription",
  "storage",
  "unchanged",
])("rechecks before display during %s", async (change) => {
  const now = Date.now();
  const clock = vi.spyOn(Date, "now").mockReturnValue(now);
  const generation = await enroll();
  let finish = () => {};
  const started = new Promise<void>((resolve) =>
    fetchWait.mockImplementationOnce(() => {
      resolve();
      return new Promise((complete) => {
        finish = () => complete(reply());
      });
    }),
  );
  const pending = push();
  await started;
  switch (change) {
    case "B visits":
      await call({ ...visit, kept: false }, "B");
      break;
    case "B enrolls":
      await enroll("B");
      break;
    case "Off":
      await call(off);
      break;
    case "stop twice":
      await call(stop);
      await call(stop);
      break;
    case "A returns":
      await call(stop);
      await enroll();
      break;
    case "new key":
      await call({ ...save(generation), waitToken: "second" });
      break;
    case "new expiry":
      await call({ ...save(generation), expiresAt: now + 90000 });
      break;
    case "expires":
      clock.mockReturnValue(now + 60000);
      break;
    case "subscription":
      sub = endpoint + "2";
      break;
    case "storage":
      broken = true;
      break;
  }
  finish();
  await pending;
  expect(shown).toMatchObject([change === "unchanged" ? notice : generic]);
  if (change === "B enrolls") {
    fetchWait.mockResolvedValueOnce(reply({ ...named, name: "B" }));
    await push();
    expect(shown).toMatchObject([{ title: "Action requested - B" }]);
  }
});

it("opens the root on a push click while another lookup is in flight", async () => {
  await enroll();
  fetchWait.mockResolvedValueOnce(reply());
  await push();
  let finish = () => {};
  const started = new Promise<void>((resolve) =>
    fetchWait.mockImplementationOnce(() => {
      resolve();
      return new Promise((complete) => {
        finish = () => complete(reply());
      });
    }),
  );
  const pending = push();
  await started;
  fire("notificationclick", { notification: shown[0] });
  await waits.at(-1);
  expect(done).toEqual(["show " + tag, "close " + tag, "open /"]);
  finish();
  await pending;
});

it.each([2999, 3000])("shares only identical visible page and push text at %i ms", async (ms) => {
  const now = Date.now();
  const clock = vi.spyOn(Date, "now").mockReturnValue(now);
  await enroll();
  ask("p1", { type: "show", ...notice });
  await settle();
  clock.mockReturnValue(now + ms);
  fetchWait.mockResolvedValueOnce(reply());
  await push();
  const alerts = { ...notice, silent: ms < 3000, renotify: ms >= 3000 };
  expect(shown).toMatchObject([alerts]);
  clock.mockReturnValue(now + 2 * ms);
  ask("p1", { type: "show", ...notice });
  await settle();
  expect(shown).toMatchObject([{ ...alerts, data: { page: "p1" } }]);
  ask("p1", { type: "show", ...notice, body: "different" });
  await settle();
  expect(shown[0]?.silent).toBe(false);
  await call(stop);
  expect(shown).toEqual([]);
});

it("asks to replace the old worker during install", async () => {
  fire("install", {});
  await settle();
  expect(skipWaiting).toHaveBeenCalledOnce();
});

it("reports an open failure without losing the last commit", async () => {
  const generation = await enroll();
  beforeOpen = async () => {
    throw Error("unavailable");
  };
  expect(await call(off)).toEqual({ kind: "failed" });
  beforeOpen = () => {};
  expect(await check()).toMatchObject({ generation, matches: true });
});

it.each(["open", "getSubscription", "unsubscribe"])(
  "keeps page work and generic push moving during stalled %s",
  async (op) => {
    await enroll();
    const gate = pause();
    if (op === "open") beforeOpen = gate.wait;
    if (op === "getSubscription") beforeRead = gate.wait;
    if (op === "unsubscribe")
      remove = async () => {
        await gate.wait();
        sub = null;
        return true;
      };
    const request = call(op === "unsubscribe" ? off : state);
    await gate.started;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    const pending = push();
    show("p1", "first");
    await waits.at(-1);
    fire("notificationclick", { notification: shown[0] });
    show("p1", "second");
    close("p1");
    await waits.at(-1);
    await vi.advanceTimersByTimeAsync(2999);
    expect(done).toEqual(["show first", "close first", "focus p1", "show second", "close second"]);
    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(shown).toMatchObject([{ tag, title: PRODUCT_NAME, body: "対応が必要かもしれません" }]);
    gate.release();
    await request;
    await call(state);
    expect(fetchWait).not.toHaveBeenCalled();
    expect(done.filter((x) => x === "show " + tag)).toHaveLength(1);
  },
);

it("times out a late final check once, using the returned language", async () => {
  await enroll();
  const gate = pause();
  fetchWait.mockImplementationOnce(async () => {
    beforeRead = gate.wait;
    return reply();
  });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  const pending = push();
  await gate.started;
  await vi.advanceTimersByTimeAsync(3000);
  await pending;
  gate.release();
  await call(state);
  expect(done).toEqual(["show " + tag]);
  expect(shown).toMatchObject([generic]);
});

it.each(["deadline", "expiry"])(
  "drops a name past the %s while waiting for visible notices",
  async (reason) => {
    const generation = await enroll();
    const now = Date.now();
    await call({ ...save(generation), expiresAt: now + 30000 });
    const gate = pause();
    beforeList = gate.wait;
    fetchWait.mockResolvedValueOnce(reply());
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    const pending = push();
    await gate.started;
    if (reason === "deadline") await vi.advanceTimersByTimeAsync(3000);
    else vi.spyOn(Date, "now").mockReturnValue(now + 30000);
    gate.release();
    await pending;
    expect(shown).toMatchObject([generic]);
    expect(done).toEqual(["show " + tag]);
  },
);

it("holds the record queue until a name on its way can be closed by Off", async () => {
  const generation = await enroll();
  const gate = pause();
  beforeShow = () => {
    held = gate.wait();
  };
  fetchWait.mockResolvedValueOnce(reply());
  const pending = push();
  await gate.started;
  const stopping = call(off);
  await new Promise((resolve) => setImmediate(resolve));
  expect(row?.generation).toBe(generation);
  gate.release();
  await pending;
  expect(await stopping).toEqual({ kind: "stopped", digest });
  expect(done).toEqual(["show " + tag, "close " + tag]);
  expect(shown).toEqual([]);
});

it("closes the shared notice after a slow page display", async () => {
  await enroll();
  const gate = pause();
  beforeShow = () => {
    held = gate.wait();
  };
  ask("p1", { type: "show", ...notice });
  await gate.started;
  const stopping = call(off);
  await vi.waitFor(() => expect(sub).toBeNull());
  gate.release();
  await stopping;
  await settle();
  expect(done).toEqual(["show " + tag, "close " + tag]);
});

it("skips further subscription reads when the lookup finishes after timeout", async () => {
  await enroll();
  const gate = pause();
  fetchWait.mockImplementationOnce(async () => {
    await gate.wait();
    return reply();
  });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  const pending = push();
  await gate.started;
  const read = vi.fn();
  beforeRead = read;
  await vi.advanceTimersByTimeAsync(3000);
  await pending;
  gate.release();
  await new Promise((resolve) => setImmediate(resolve));
  expect(read).not.toHaveBeenCalled();
  expect(done).toEqual(["show " + tag]);
  expect(shown[0]?.title).toBe(PRODUCT_NAME);
});

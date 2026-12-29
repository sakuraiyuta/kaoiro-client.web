// @vitest-environment node
import { createHash } from "node:crypto";
import type { PushReply } from "../src/auth/enrollment";
import { notificationScript } from "../vite.config";
import { beforeEach, expect, it, vi } from "vitest";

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
let beforeRead: () => void;
let remove: () => Promise<boolean>;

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
  };
  queueMicrotask(() => request.onsuccess());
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

beforeEach(() => {
  row = undefined;
  sub = null;
  broken = false;
  beforeRead = () => {};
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
    skipWaiting: vi.fn(async () => {}),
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
          beforeRead();
          return sub && { endpoint: sub, unsubscribe: remove };
        },
      },
      getNotifications: async (options?: { tag: string }) =>
        shown.filter((n) => !options || options.tag === n.tag),
      showNotification: async (title: string, options: Omit<Shown, "title" | "close">) => {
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
  new Function("self", "indexedDB", "fetch", "navigator", code)(self, { open }, fetchWait, {
    languages: ["de", "ja-JP"],
  });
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
  beforeRead = () => reads.push(row);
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
const generic = { tag, title: "kaoiro", body: "An agent may need your attention" };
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
    expect(shown).toMatchObject([{ tag, title: "kaoiro", body: "対応が必要かもしれません" }]);
  }
  fetchWait.mockResolvedValueOnce(reply({ kind: "other" }));
  await push();
  expect(shown).toMatchObject([generic]);
  fetchWait.mockResolvedValueOnce(reply(null, "ja"));
  await push();
  expect(shown).toMatchObject([
    { title: "kaoiro", body: "対応待ちはなくなったようです", silent: true },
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
  expect(shown).toMatchObject([{ title: "kaoiro" }]);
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

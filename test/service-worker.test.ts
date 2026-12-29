// @vitest-environment node
import { notificationScript } from "../vite.config";
import { beforeEach, expect, it, vi } from "vitest";

interface Shown {
  title: string;
  tag: string;
  body: string;
  data: unknown;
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

beforeEach(() => {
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
      getNotifications: async () => [...shown],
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
  new Function("self", code)(self);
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
  expect([...handlers.keys()].sort()).toEqual(["install", "message", "notificationclick"]);
  for (const data of [null, undefined, "show", {}, { type: "constructor" }]) ask("p1", data);
  await settle();
  expect([done, waits]).toEqual([[], []]);
});

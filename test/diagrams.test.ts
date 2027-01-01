// What docs/specs/diagrams.md promises, with a stand-in for the worker and for loading a picture.
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { ja } from "../src/i18n/ja";
import type { Json } from "../src/protocol/types";
import { Diagrams, type Failure, type Picture } from "../src/ui/diagrams";
import { readMarkdown } from "../src/ui/markdown";
import Root from "../src/ui/Root.svelte";
import { at, log, message, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";
import { changeMedia } from "./setup";

const words = en.talk.diagram;
const fence = (text: string) => "```mermaid\n" + text + "\n```";
const drawn = (width: unknown = 200, height: unknown = 100) => ({ svg: "<svg/>", width, height });

class FakeWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  asked: { text: string; dark: boolean } | null = null;
  ended = false;
  constructor(
    readonly url: URL,
    readonly options: WorkerOptions,
  ) {
    workers.push(this);
  }
  postMessage(asked: { text: string; dark: boolean }): void {
    this.asked = asked;
  }
  terminate(): void {
    this.ended = true;
  }
  /** Also when it is ended, as an answer that was on its way. */
  answer(data: unknown = drawn()): void {
    this.onmessage?.({ data });
  }
}
let workers: FakeWorker[];
let images: HTMLImageElement[];
let given: string[];
let back: string[];

const asked = () => workers.map(({ asked }) => asked!.text);
const last = <T>(list: readonly T[]) => list.at(-1)!;
/** The browser has read a picture, the newest one by default. */
const loaded = (image = last(images), event = "load") => image.dispatchEvent(new Event(event));
/** The worker that runs answers, and the browser reads the picture. */
async function picture(): Promise<void> {
  last(workers).answer();
  loaded();
  await tick();
}

beforeEach(() => {
  workers = [];
  images = [];
  given = [];
  back = [];
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  vi.stubGlobal("Worker", FakeWorker);
  vi.stubGlobal("Image", function () {
    images.push(document.createElement("img"));
    return last(images);
  });
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => {
    given.push(`blob:${given.length}`);
    return last(given);
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation((url) => void back.push(url));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  changeMedia();
});

const ROOMS: Events[number] = [
  "rooms_snapshot",
  { rooms: [{ id: "r1", name: "Z" }], memberships: { a: "r1", b: "r1" } },
];
const ALL: Events[number] = ["snapshot", { agents: { a: wire("a"), b: wire("b") } }];
const said = (second: number, text: string, more: Json = {}) =>
  log("a", second, { payload: { kind: "assistant", text }, ...more });
const past = (rows: Json[]): Events => [ALL, ROOMS, ["history", { agents: { a: rows } }]];

async function open(...texts: string[]) {
  const fake = new FakeApp("#/agent/a", past(texts.map((text, second) => said(second, text))), {});
  render(Root, { app: fake.app });
  await tick();
  return fake;
}
const pictures = () => screen.queryAllByRole<HTMLImageElement>("img", { name: words.name });
const addresses = () => pictures().map((image) => image.getAttribute("src"));
const code = (text: string) => screen.queryByText(text, { selector: "pre:not([hidden]) code" });

describe("which blocks", () => {
  it.each<[string, string[]]>([
    ["```mermaid\na\n```", ["a"]],
    ["- x\n\n  ```mermaid\n  a\n  ```", ["a"]],
    ["> ```mermaid\n> a\n> ```", ["a"]],
    ["~~~mermaid title here\na\n~~~", ["a"]],
    ["```mermaid\na\nb", ["a\nb"]],
    ["```Mermaid\na\n```", []],
    ["```mermaid-js\na\n```", []],
    ["```\na\n```", []],
    ["    mermaid\n    a", []],
    ["`mermaid`", []],
    ['<pre class="mermaid">a</pre>\n\n<pre><code class="language-mermaid">a</code></pre>', []],
  ])("reads %j", (text, texts) => {
    const { html, diagrams } = readMarkdown(text)!;
    expect(diagrams.map(({ text }) => text)).toEqual(texts);
    expect(html).not.toMatch(/<[a-z]+ /);
  });

  it("finds each by its place among all code, also in a list", () => {
    const text = `\`\`\`js\n1\n\`\`\`\n\n- x\n\n  \`\`\`mermaid\n  a\n  \`\`\`\n\n${fence("b")}`;
    const { html, diagrams } = readMarkdown(text)!;
    const holder = document.createElement("div");
    holder.innerHTML = html;
    const blocks = [...holder.querySelectorAll("pre")].map((pre) => pre.textContent);
    expect(diagrams.map(({ at }) => blocks[at])).toEqual(["a\n", "b\n"]);
  });

  it("takes the first 20 of a message, and says nothing of the others", async () => {
    const texts = Array.from({ length: 21 }, (_, i) => `d${i}`);
    const text = `\`\`\`\nx\n\`\`\`\n${texts.map(fence).join("\n")}`;
    expect(readMarkdown(text)!.diagrams.map(({ text }) => text)).toEqual(texts.slice(0, 20));
    await open(text, fence("other"));
    for (let i = 0; i < 21; i += 1) (last(workers).answer(null), await tick());
    expect(asked().toSorted()).toEqual([...texts.slice(0, 20), "other"].toSorted());
    expect(screen.getAllByText(words.failed)).toHaveLength(21);
    expect(code("d20")?.closest("pre")?.nextElementSibling).toBeNull();
  });

  it("starts nothing for other messages, also for one that is shown as plain text", async () => {
    await open("```js\na\n```", "text", "x".repeat(100_000) + "\n" + fence("a"));
    expect(workers).toEqual([]);
  });

  it("draws the messages of both sides and those between agents", async () => {
    const rows = [
      said(1, fence("agent")),
      said(2, fence("person"), { payload: { kind: "user", text: fence("person") } }),
      message("b", "a", 3, { payload: { to: "a", kind: "inform", body: fence("peer") } }),
    ];
    render(Root, { app: new FakeApp("#/agent/a", past(rows), {}).app });
    await fireEvent.click(screen.getByLabelText(en.talk.messages));
    for (const _ of rows) await picture();
    // That of the person ran already when the messages between agents were shown.
    expect(asked()).toEqual(["person", "peer", "agent"]);
    expect(pictures()).toHaveLength(3);
  });
});

describe("drawing", () => {
  it("gives a worker of its own nothing but the text and the colours", async () => {
    await open(fence("a"));
    expect(workers).toHaveLength(1);
    expect(workers[0]!.url.pathname).toMatch(/\/src\/diagram-worker\.ts$/);
    expect(workers[0]!.options).toEqual({ type: "module" });
    expect(workers[0]!.asked).toEqual({ text: "a", dark: false });
  });

  it("shows the code until the browser has read the picture", async () => {
    await open(fence("a"));
    expect(code("a")).not.toBeNull();
    expect(screen.queryByText(words.failed)).toBeNull();
    workers[0]!.answer();
    await tick();
    expect(workers[0]!.ended).toBe(true);
    expect(code("a")).not.toBeNull();
    loaded();
    await tick();
    expect(code("a")).toBeNull();
    const [image] = pictures();
    expect([image!.width, image!.height]).toEqual([200, 100]);
    expect(image!.getAttribute("src")).toBe(images[0]!.getAttribute("src"));
    expect(document.querySelector("[role=log] svg")).toBeNull();
  });

  it("changes to the text and back, in both languages", async () => {
    await open(fence("a"));
    await picture();
    await fireEvent.click(screen.getByRole("button", { name: words.text }));
    expect(code("a")).not.toBeNull();
    expect(pictures()).toEqual([]);
    const button = screen.getByRole("button", { name: words.show });
    i18n.locale = "ja";
    await tick();
    expect(button.textContent?.trim()).toBe(ja.talk.diagram.show);
    await fireEvent.click(button);
    expect(code("a")).toBeNull();
    expect(screen.getByRole("img", { name: ja.talk.diagram.name })).toBeTruthy();
    expect(back).toEqual([]);
    expect(workers).toHaveLength(1);
  });

  it.each([
    [19_999, 1],
    [20_000, 1],
    [20_001, 0],
  ])("starts for %i characters: %i", async (length, started) => {
    await open(fence("x".repeat(length)));
    await tick();
    expect(workers).toHaveLength(started);
    expect(screen.queryByText(words.large) === null).toBe(started === 1);
  });

  const { failed, large } = words;
  it.each([
    [1, 1, null],
    [3_999, 4_000, null],
    [4_000, 3_999, null],
    [4_001, 100, large],
    [100, 4_001, large],
    [0, 100, failed],
    [100, 0, failed],
    [-1, 100, failed],
    [100, undefined, failed],
    [undefined, 100, failed],
    ["100", 100, failed],
    [100, "100%", failed],
    [NaN, 100, failed],
    [100, Infinity, failed],
  ])("takes %s by %s: %s", async (width, height, words) => {
    await open(fence("a"));
    workers[0]!.answer({ svg: "<svg/>", width, height });
    for (const image of images) loaded(image);
    await tick();
    expect(pictures()).toHaveLength(words === null ? 1 : 0);
    if (words === null) return;
    expect(screen.getByText(words)).toBeTruthy();
    expect(code("a")).not.toBeNull();
    expect(given).toEqual([]);
  });

  it.each([
    ['<svg><image href="data:image/webp;base64,AA"/></svg>', failed],
    ["<svg><g><script>1</script></g></svg>", failed],
    ["<svg><foreignObject><p/></foreignObject></svg>", failed],
    ["<svg><FOREIGNOBJECT/></svg>", failed],
    ["<svg><text>&lt;image> a script</text></svg>", null],
  ])("uses %s: %s", async (svg, words) => {
    await open(fence("a"));
    workers[0]!.answer({ svg, width: 10, height: 10 });
    expect(given).toHaveLength(words === null ? 1 : 0);
    for (const image of images) loaded(image);
    await tick();
    expect(pictures()).toHaveLength(words === null ? 1 : 0);
    if (words !== null) expect(screen.getByText(words)).toBeTruthy();
  });

  it.each<[string, () => void]>([
    ["Mermaid refuses it", () => workers[0]!.answer(null)],
    ["the worker fails", () => workers[0]!.onerror!()],
    [
      "the picture cannot be read",
      () => {
        workers[0]!.answer();
        loaded(images[0], "error");
      },
    ],
    ["it takes too long to load or draw", () => vi.advanceTimersByTime(10_000)],
    [
      "it takes too long until the picture is read",
      () => {
        vi.advanceTimersByTime(9_000);
        workers[0]!.answer();
        vi.advanceTimersByTime(1_000);
      },
    ],
  ])("says that it failed when %s, and goes on with the next", async (_, fail) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await open(fence("b"), fence("a"));
    expect(asked()).toEqual(["a"]);
    fail();
    await tick();
    expect(screen.getAllByText(words.failed)).toHaveLength(1);
    expect(code("a")).not.toBeNull();
    expect(workers[0]!.ended).toBe(true);
    expect(asked()).toEqual(["a", "b"]);
    expect(back).toEqual(given);
    // What comes too late changes nothing.
    for (const image of images) loaded(image);
    // Its own time begins with its own worker.
    vi.advanceTimersByTime(9_999);
    await tick();
    expect(pictures()).toEqual([]);
    await picture();
    expect(pictures()).toHaveLength(1);
    vi.advanceTimersByTime(10_000);
    expect(pictures()).toHaveLength(1);
  });
});

describe("the order", () => {
  it("begins with the last of those that were asked for together", async () => {
    await open(fence("a"), `${fence("b")}\n\n${fence("c")}`, fence("d"));
    for (let i = 0; i < 4; i += 1) await picture();
    expect(asked()).toEqual(["d", "c", "b", "a"]);
  });

  it("finishes the one that runs, and then takes the newest", async () => {
    const fake = await open(fence("a"), fence("b"));
    fake.push(["envelope", said(20, fence("c"))]);
    await tick();
    fake.push(["envelope", said(21, fence("d"))]);
    await tick();
    expect(asked()).toEqual(["b"]);
    for (let i = 0; i < 4; i += 1) await picture();
    expect(asked()).toEqual(["b", "d", "c", "a"]);
  });
});

it("says that it failed when a worker cannot be made, and goes on", async () => {
  let refused = 0;
  vi.stubGlobal(
    "Worker",
    class extends FakeWorker {
      constructor(url: URL, options: WorkerOptions) {
        if ((refused += 1) === 1) throw new DOMException("no", "SecurityError");
        super(url, options);
      }
    },
  );
  await open(fence("a"), fence("b"));
  expect(screen.getAllByText(words.failed)).toHaveLength(1);
  expect(asked()).toEqual(["a"]);
  await picture();
  expect(pictures()).toHaveLength(1);
});

describe("what is kept", () => {
  it.each<[string, (fake: FakeApp) => void, (fake: FakeApp) => void]>([
    [
      "the conversation is closed",
      (fake) => (fake.router = { ...fake.router, place: { ...fake.router.place, agent: null } }),
      (fake) => (fake.router = { ...fake.router, place: { ...fake.router.place, agent: "a" } }),
    ],
    ["the role ends", (fake) => (fake.operator = false), (fake) => (fake.operator = true)],
    [
      "the login ends",
      (fake) => (fake.link = { ...fake.link, lobby: null }),
      (fake) => fake.reconnected(past(["c", "b", "bad", "a"].map((t, i) => said(i, fence(t))))),
    ],
    [
      "the history is cleared",
      (fake) =>
        fake.push(["history_cleared", { agent_id: "a", session_id: "s2", clear_watermark: at(9) }]),
      (fake) =>
        fake.push(
          ...["c", "b", "bad", "a"].map(
            (text, i) => ["envelope", said(20 + i, fence(text), { session_id: "s2" })] as const,
          ),
        ),
    ],
  ])("goes when %s, with what is drawn and what waits", async (_, end, again) => {
    const fake = await open(...["c", "b", "bad", "a"].map(fence));
    await picture();
    last(workers).answer(null);
    await tick();
    expect(asked()).toEqual(["a", "bad", "b"]);
    end(fake);
    await tick();
    expect(workers.every(({ ended }) => ended)).toBe(true);
    expect(workers).toHaveLength(3);
    expect(back.toSorted()).toEqual(given.toSorted());
    again(fake);
    await tick();
    expect(asked()).toEqual(["a", "bad", "b", "a"]);
    await picture();
    expect(asked().slice(3)).toEqual(["a", "bad"]);
  });

  it("is the same for new entries and after a new connection", async () => {
    const fake = await open(fence("a"), fence("bad"));
    await picture();
    last(workers).answer(null);
    await tick();
    const [image] = pictures();
    fake.push(["envelope", said(30, "more")]);
    await tick();
    fake.link = { ...fake.link, phase: "connecting" };
    await tick();
    expect(pictures()[0]).toBe(image);
    fake.reconnected(past([said(0, fence("a")), said(1, fence("bad")), said(30, "more")]));
    await tick();
    // The very same element, so nothing was taken away and put back.
    expect(pictures()[0]).toBe(image);
    expect(screen.getAllByText(words.failed)).toHaveLength(1);
    expect(workers).toHaveLength(2);
    expect(back).toEqual([]);
  });

  it("keeps the address of each picture on the page, also of more than 50", async () => {
    await open(...Array.from({ length: 52 }, (_, i) => fence(`d${i}`)));
    for (let i = 0; i < 52; i += 1) await picture();
    expect(new Set(addresses()).size).toBe(52);
    expect(back).toEqual([]);
    cleanup();
    await tick();
    expect(back.toSorted()).toEqual(given.toSorted());
  });

  /** The queue alone, and blocks that hold their picture as long as they are there. */
  function queue() {
    const diagrams = new Diagrams((_, change) => change());
    const told: [string, Picture | Failure][] = [];
    /** One more block. What it returns takes it away. */
    const block = (text: string) => {
      let free = () => {};
      const end = () => document.body;
      const drop = diagrams.ask(text, false, end, (result) => {
        told.push([text, result]);
        if (typeof result !== "string") free = result.hold();
      });
      return () => {
        drop();
        free();
      };
    };
    const settle = async (text: string) => {
      const before = workers.length;
      const remove = block(text);
      await tick();
      const isNew = workers.length > before;
      if (isNew) last(workers).answer(text.startsWith("bad") ? null : drawn());
      if (isNew && !text.startsWith("bad")) loaded();
      await tick();
      return { remove, isNew, result: last(told)[1] };
    };
    return { block, settle, told, close: diagrams.close };
  }

  it("keeps the last 50, pictures and failures alike", async () => {
    const { settle } = queue();
    await settle("a");
    await settle("bad");
    for (let i = 0; i < 48; i += 1) await settle(`x${i}`);
    expect((await settle("a")).isNew).toBe(false);
    expect(await settle("bad")).toMatchObject({ isNew: false, result: "failed" });
    await settle("x48");
    expect((await settle("bad")).isNew).toBe(false);
    expect((await settle("a")).isNew).toBe(true);
    expect(await settle("bad")).toMatchObject({ isNew: true, result: "failed" });
  });

  it("takes no answer for what nobody wants any more", async () => {
    const { block, settle, told } = queue();
    block("b");
    const remove = block("a");
    await tick();
    expect(asked()).toEqual(["a"]);
    const handler = workers[0]!.onmessage!;
    remove();
    await tick();
    expect(workers[0]!.ended).toBe(true);
    expect(asked()).toEqual(["a", "b"]);
    workers[0]!.answer();
    expect(handler).not.toBe(workers[0]!.onmessage);
    expect([given, told]).toEqual([[], []]);
    await picture();
    expect(told.map(([text]) => text)).toEqual(["b"]);
    expect((await settle("a")).isNew).toBe(true);
  });

  it("goes on with a text that another block waits for, and reads it once for all", async () => {
    const { block, told } = queue();
    const first = block("a");
    block("a");
    await tick();
    first();
    block("a");
    await tick();
    expect(workers).toHaveLength(1);
    expect(workers[0]!.ended).toBe(false);
    await picture();
    expect(told).toHaveLength(2);
    expect([images.length, given.length, back.length]).toEqual([1, 1, 0]);
  });

  it("keeps it as a failure when the browser cannot read it", async () => {
    const { block, settle, told } = queue();
    block("a");
    await tick();
    workers[0]!.answer();
    loaded(images[0], "error");
    await tick();
    expect(told).toEqual([["a", "failed"]]);
    expect(back).toEqual(given);
    expect(await settle("a")).toMatchObject({ isNew: false, result: "failed" });
    expect([workers.length, images.length]).toEqual([1, 1]);
  });

  it("keeps the address of a picture that is shown but is none of the last 50", async () => {
    const { settle } = queue();
    const { remove } = await settle("a");
    for (let i = 0; i < 50; i += 1) (await settle(`x${i}`)).remove();
    expect(back).toEqual([]);
    remove();
    expect(back).toEqual(["blob:0"]);
    await settle("x50");
    expect(back).toEqual(["blob:0", "blob:1"]);
  });

  it("keeps the address of one that is not shown but among the last 50", async () => {
    const { settle, close } = queue();
    (await settle("a")).remove();
    expect(back).toEqual([]);
    const again = await settle("a");
    expect(again).toMatchObject({ isNew: false, result: { url: "blob:0" } });
    const { remove } = await settle("b");
    again.remove();
    close();
    expect(back).toEqual(["blob:0"]);
    remove();
    close();
    expect(back).toEqual(["blob:0", "blob:1"]);
  });

  it("gives the address back when nobody waits for the reading any more", async () => {
    const { block, told } = queue();
    const remove = block("a");
    await tick();
    workers[0]!.answer();
    remove();
    await tick();
    expect(back).toEqual(["blob:0"]);
    loaded();
    await tick();
    expect([told, back]).toEqual([[], ["blob:0"]]);
  });
});

describe("light and dark", () => {
  const dark = async (on: boolean) => {
    changeMedia(...(on ? ["prefers-color-scheme: dark"] : []));
    await tick();
  };

  it("keeps the old picture until the new one is there", async () => {
    await open(fence("a"));
    await picture();
    await dark(true);
    expect(last(workers).asked).toEqual({ text: "a", dark: true });
    last(workers).answer();
    await tick();
    expect(addresses()).toEqual(["blob:0"]);
    loaded();
    await tick();
    expect(addresses()).toEqual(["blob:1"]);
    await dark(false);
    expect(addresses()).toEqual(["blob:0"]);
    expect([workers.length, images.length, back.length]).toEqual([2, 2, 0]);
    cleanup();
    expect(back.toSorted()).toEqual(given.toSorted());
  });

  it("gives way to the code if the new one fails", async () => {
    await open(fence("a"));
    await picture();
    await dark(true);
    last(workers).answer(null);
    await tick();
    expect(pictures()).toEqual([]);
    expect(code("a")).not.toBeNull();
    expect(screen.getByText(words.failed)).toBeTruthy();
    await dark(false);
    expect(pictures()).toHaveLength(1);
    expect(screen.queryByText(words.failed)).toBeNull();
  });
});

/** Heights that jsdom does not have: a line of text, the code, the picture and what is below it. */
describe("what is read stays in place", () => {
  const [VIEW, LINE, CODE, PICTURE, WORDS] = [300, 10, 50, 140, 100];
  /** A narrow conversation breaks the lines of the code. */
  let width: number;
  let edgeTop: number;
  let observers: ((entries: never[]) => void)[];
  const viewHeight = () => VIEW - edgeTop;

  const heightOf = (node: Element): number => {
    if (node.matches("li")) {
      const parts = [...node.querySelectorAll("pre, figure, .md > p")].map(heightOf);
      return LINE + parts.reduce((sum, height) => sum + height, 0);
    }
    if (node.matches("pre")) return (node as HTMLElement).hidden ? 0 : CODE * (width < 300 ? 2 : 1);
    if (node.matches("p")) return WORDS;
    return node.querySelector("img") === null ? LINE : PICTURE;
  };
  const rows = () => [...screen.getByRole("log").querySelectorAll("ol > li")];
  const total = () => rows().reduce((sum, row) => sum + heightOf(row), 0);
  const topOf = (node: Element): number => {
    const before = rows().slice(0, rows().indexOf(node.closest("li")!));
    let top =
      before.reduce((sum, row) => sum + heightOf(row), 0) - screen.getByRole("log").scrollTop;
    if (node.matches("pre, figure")) top += LINE;
    if (node.matches("figure")) top += heightOf(node.previousElementSibling!);
    return top;
  };

  beforeEach(() => {
    width = 500;
    edgeTop = 0;
    observers = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(told: (entries: never[]) => void) {
          observers.push(told);
        }
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    const real = Element.prototype.getBoundingClientRect;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element,
    ) {
      if (this.matches("[role=log] :is(li, pre, figure)"))
        return new DOMRect(0, edgeTop + topOf(this), width, heightOf(this));
      if (this.matches("[role=log] > div") && this.querySelector("ol"))
        return new DOMRect(0, edgeTop - screen.getByRole("log").scrollTop, width, total());
      if (this.matches("[role=log]")) return new DOMRect(0, edgeTop, width, viewHeight());
      return real.call(this);
    });
  });

  /** Ten messages with code, of which these are diagrams, at the end and with the last being drawn. */
  async function read(which = [0], after = "", same = false) {
    const text = (i: number) =>
      which.includes(i) ? fence(same ? "d" : `d${i}`) : `\`\`\`\nc${i}\n\`\`\``;
    const fake = await open(...Array.from({ length: 10 }, (_, i) => text(i) + after));
    const box = screen.getByRole("log");
    let top = 0;
    Object.defineProperties(box, {
      clientHeight: { get: viewHeight },
      scrollHeight: { get: total },
      scrollTop: {
        get: () => top,
        set: (to: number) => (top = Math.max(0, Math.min(to, total() - viewHeight()))),
      },
    });
    const observed = () => observers.forEach((tell) => tell([]));
    observed();
    expect(box.scrollTop).toBe(total() - VIEW);
    /** The person scrolls until the first diagram ends this far below the upper edge. */
    const until = async (bottom: number) => {
      const first = last([...box.querySelector(".md")!.querySelectorAll("pre, figure")]);
      box.scrollTop += topOf(first) + heightOf(first) - bottom;
      await fireEvent.scroll(box);
    };
    return { fake, box, until, observed };
  }

  it.each([
    ["wholly above", 0, PICTURE - CODE],
    ["far above", -110, PICTURE - CODE],
    ["across the edge by 10 pixels", 10, 0],
    ["in view", 55, 0],
  ])("moves for what is %s", async (_, bottom, by) => {
    const { box, until, observed } = await read();
    await until(bottom);
    const before = box.scrollTop;
    await picture();
    expect(box.scrollTop - before).toBe(by);
    observed();
    await fireEvent.scroll(box);
    expect(box.scrollTop - before).toBe(by);
  });

  it("keeps the reading position when the work panel grows over a diagram", async () => {
    const { until, observed } = await read();
    await until(20);
    const growth = 60;
    const row = rows().find((node) => topOf(node) >= growth)!;
    const before = topOf(row);
    // The panel covers the end of the code before the size observer runs.
    edgeTop = growth;
    await picture();
    expect(pictures()).toHaveLength(1);
    expect(edgeTop + topOf(row)).toBe(before);
    observed();
    expect(edgeTop + topOf(row)).toBe(before);
  });

  it("does not move for what is below", async () => {
    const { box, until } = await read([1]);
    await until(55);
    const before = box.scrollTop;
    await picture();
    expect(pictures()).toHaveLength(1);
    expect(box.scrollTop).toBe(before);
  });

  it("does the same for a failure", async () => {
    const { box, until } = await read();
    await until(0);
    const before = box.scrollTop;
    last(workers).answer(null);
    await tick();
    expect(box.scrollTop - before).toBe(LINE);
  });

  it("does the same for the button", async () => {
    const { box, until } = await read();
    await picture();
    await until(-20);
    const before = box.scrollTop;
    const button = screen.getByRole("button", { name: words.text });
    await fireEvent.click(button);
    expect(box.scrollTop - before).toBe(CODE + LINE - PICTURE);
    await fireEvent.click(button);
    expect(box.scrollTop).toBe(before);
  });

  it("moves once by all those above for one text in many places", async () => {
    const { box, until } = await read([0, 1, 2, 3, 4], "", true);
    // The first two end 125 and 65 pixels above the edge, the third one 5: the fourth lies across it.
    await until(-125);
    const before = box.scrollTop;
    await picture();
    expect(pictures()).toHaveLength(5);
    expect(box.scrollTop - before).toBe(3 * (PICTURE - CODE));
  });

  it("keeps the end in view while it is followed", async () => {
    const { box } = await read();
    await picture();
    expect(box.scrollTop).toBe(total() - VIEW);
    await fireEvent.click(screen.getByRole("button", { name: words.text }));
    expect(box.scrollTop).toBe(total() - VIEW);
  });

  it("leaves the person where they just scrolled, before the browser told it", async () => {
    const { box } = await read();
    box.scrollTop -= 100;
    const before = box.scrollTop;
    await picture();
    expect(box.scrollTop - before).toBe(PICTURE - CODE);
  });

  it("does not start to follow at the end after the person stopped that", async () => {
    const { box, fake } = await read([9]);
    box.scrollTop -= 2;
    await fireEvent.scroll(box);
    expect(screen.getByRole("button", { name: en.talk.newest })).toBeTruthy();
    const before = box.scrollTop;
    await picture();
    expect(box.scrollTop).toBe(before);
    expect(total() - VIEW - before).toBe(PICTURE - CODE + 2);
    fake.push(["envelope", said(40, "more")]);
    await tick();
    expect(box.scrollTop).toBe(before);
  });

  it.each([-20, 10])("keeps the place once with another width (%i)", async (bottom) => {
    const { box, until, observed } = await read();
    await until(bottom);
    const seen = rows().find((row) => topOf(row) + heightOf(row) > 0)!;
    const offset = topOf(seen);
    width = 200;
    await picture();
    // What is read is at its place, whether the observer or the picture comes first.
    expect(topOf(seen)).toBe(offset);
    observed();
    expect(topOf(seen)).toBe(offset);
    expect(box.scrollTop).toBeGreaterThan(0);
  });

  it("keeps the words that are read below a diagram, with another width at the same time", async () => {
    const { until, observed } = await read([0], "\n\nwords");
    await until(-CODE - LINE);
    const end = () => topOf(rows()[1]!) + heightOf(rows()[1]!);
    expect(end()).toBe(WORDS - CODE - LINE);
    // The entry keeps its place by the rule for a width, and the diagram ends 10 pixels above.
    width = 200;
    await picture();
    expect(end()).toBe(WORDS - LINE);
    observed();
    expect(end()).toBe(WORDS - LINE);
  });
});

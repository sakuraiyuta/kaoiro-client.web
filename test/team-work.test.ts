import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { ja } from "../src/i18n/ja";
import type { Outcome } from "../src/protocol/connection";
import { applyEvent } from "../src/protocol/lobby";
import { readMarkdown, renderMarkdown } from "../src/ui/markdown";
import Root from "../src/ui/Root.svelte";
import { formOf, partsOf } from "../src/ui/status-parts";
import { at, permission, wire } from "./envelope";
import { FakeApp } from "./fake-app.svelte";

// The reader of the client itself; one test lets it give up on one text.
vi.mock("../src/ui/markdown", async (original) => {
  const actual = await original<typeof import("../src/ui/markdown")>();
  return {
    readMarkdown: vi.fn(actual.readMarkdown),
    renderMarkdown: vi.fn(actual.renderMarkdown),
  };
});

const request = vi.fn<(event: string, payload: object) => Promise<Outcome>>();

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  request.mockReset();
  request.mockResolvedValue({ kind: "done", reply: {} });
});
afterEach(cleanup);

const LINE = "WORKING | the page | work: Kay | next: read it";
/** The agent A asks for a permission, so one row waits. */
const ASKING = permission("a", "p1");

/** What the parts say, as the text that a person reads. */
function said(html: string | null): string | null {
  if (html === null) return null;
  const holder = document.createElement("p");
  holder.innerHTML = html;
  return holder.textContent;
}

describe("the form of a first line", () => {
  it("has four parts, without what stands in front of work and next", () => {
    expect(partsOf(LINE, false)).toEqual({
      state: "WORKING",
      token: "WORKING",
      detail: null,
      target: "the page",
      work: "Kay",
      next: "read it",
      rest: "",
    });
  });

  it("leaves out none", () => {
    const parts = partsOf("  IDLE | the page | work: none | next: none", false)!;
    expect(parts).toMatchObject({ target: "the page", work: null, next: null });
  });

  it.each([
    ["three parts", "WORKING | work: Kay | next: read it"],
    ["five parts", "WORKING | the page | work: Kay | next: read it | more"],
    ["five parts by a code", "WORKING | `a | b` | work: Kay | next: read it"],
    ["a small letter", "working | the page | work: Kay | next: read it"],
    ["a small letter after the colon of work", "WORKING | the page | Work: Kay | next: x"],
    ["an unknown token", "RESTING | the page | work: Kay | next: read it"],
    ["a longer word", "WORKINGS | the page | work: Kay | next: read it"],
    ["a colon and no text", "WAITING: | the page | work: Kay | next: read it"],
    ["an empty target", "WORKING |   | work: Kay | next: read it"],
    ["an empty work", "WORKING | the page | work: | next: read it"],
    ["an empty next", "WORKING | the page | work: Kay | next:"],
    ["work and next exchanged", "WORKING | the page | next: read it | work: Kay"],
  ])("is not met with %s", (_, line) => {
    // The rule itself holds, before anything is read and compared.
    expect(formOf(line)).toBeNull();
    expect(partsOf(line, false)).toBeNull();
  });
});

describe("nothing is torn", () => {
  it.each([
    ["a line alone", LINE],
    ["a paragraph below", `${LINE}\n\nMore about it.`],
    ["a list below", `${LINE}\n- one\n- two`],
    ["a link and code in a part", "DONE | [PR](https://example.org) `x` | work: none | next: y"],
    ["a CR before the LF", `${LINE}\r\n\r\n# A heading`],
    ["a link that is refused", "WORKING | [a](/x) | work: none | next: y"],
  ])("gives the same in parts as whole with %s", (_, text) => {
    expect(partsOf(text, false)).not.toBeNull();
  });

  it("takes a heading mark after next as words", () => {
    expect(said(partsOf("WORKING | t | work: none | next: # x", false)!.next)).toBe("# x");
  });

  it.each([
    ["a next line that makes a table", `${LINE}\n---|---|---|---`],
    ["a next line that makes a heading", `${LINE}\n---`],
    ["a next line that is only more text", `${LINE}\nmore`],
    ["a no-break space between them", `${LINE}\n\u00a0\nmore`],
    ["two spaces before a separator", "WORKING  | a | work: b | next: x"],
    ["a space at the end of the line", `${LINE} `],
    ["a target that is a heading alone", "WORKING | # a | work: b | next: x"],
    ["a target that is a list alone", "WORKING | - a | work: b | next: x"],
    ["an emphasis over two parts", "WORKING | **a | work: b** | next: x"],
    ["a code over two parts", "WORKING | `a | work: b` | next: x"],
    ["a link over two parts", "WORKING | [a | work: b](https://example.org) | next: x"],
    ["an emphasis into a later line", "WORKING | a | work: b | next: **x\ny**"],
    [
      "a link whose address stands below",
      "WORKING | [a][r] | work: b | next: x\n\n[r]: https://x.test",
    ],
  ])("is torn by %s", (_, text) => {
    expect(renderMarkdown(text)).not.toBeNull();
    expect(partsOf(text, false)).toBeNull();
  });

  it("is torn where the reader gives up on a part", async () => {
    const actual = await vi.importActual<typeof import("../src/ui/markdown")>("../src/ui/markdown");
    const reader = vi.mocked(renderMarkdown);
    expect(partsOf(LINE, false)).not.toBeNull();
    reader.mockImplementation((text) =>
      text === "work: Kay" ? null : actual.renderMarkdown(text),
    );
    expect(partsOf(LINE, false)).toBeNull();
    reader.mockImplementation(actual.renderMarkdown);
  });
});

describe("a cut text", () => {
  it("is read only if its first line is whole", () => {
    expect(partsOf(LINE.slice(0, 20), true)).toBeNull();
    expect(partsOf(LINE, true)).toBeNull();
    expect(partsOf(`${LINE}\n`, true)).toMatchObject({ work: "Kay", rest: "" });
  });

  it.each([
    ["a link", "WORKING | [the page](https://example.org) | work: none | next: x", "the page"],
    [
      "an address in brackets",
      "WORKING | see [http://a.example] | work: none | next: x",
      "see [http://a.example]",
    ],
    ["a code that is opened", "WORKING | a ` b | work: none | next: x", "a ` b"],
  ])("has no links in its parts, but the words of %s", (_, line, words) => {
    const parts = partsOf(`${line}\nrest`, true)!;
    expect(parts.target).not.toContain("<a");
    expect(parts.target).not.toContain("where");
    expect(said(parts.target)).toBe(words);
  });

  it("asks of its first line alone that nothing is torn", () => {
    // The whole text would make a table of the line, but the rest is not known.
    expect(partsOf(`${LINE}\n---|---|---|---`, true)).not.toBeNull();
    expect(partsOf("WORKING | **a | work: b** | next: x\nmore", true)).toBeNull();
  });
});

const EVENTS = (lines: Record<string, object>): [string, unknown][] => [
  ["snapshot", { agents: { a: wire("a"), b: wire("b") } }],
  ["rooms_snapshot", { rooms: [{ id: "r1", name: "Team" }], memberships: { a: "r1", b: "r1" } }],
  ["status_line_snapshot", { agents: lines }],
];

const line = (head: string, more: object = {}) => ({
  seq: 1,
  head,
  truncated: false,
  updated_at: at(1),
  ...more,
});

function open(lines: Record<string, object>, { hash = "#/desk/r1", lead = "a" } = {}) {
  const fake = new FakeApp(hash, EVENTS(lines), {}, request);
  fake.lead(lead);
  render(Root, { app: fake.app });
  if (hash !== "#/") flushSync(() => screen.getByRole("button", { name: en.desk.others }).click());
  return fake;
}

/** The row of the agent B on the paper with the others. */
const row = () => screen.getByRole("heading", { name: "B" }).closest("li")!;
const links = (inside: HTMLElement) =>
  [...inside.querySelectorAll("a")].map((link) => link.getAttribute("href"));

const answer = (entry: object) =>
  request.mockResolvedValue({ kind: "done", reply: { entries: [entry] } });
const readAll = async (inside: HTMLElement = row()) =>
  fireEvent.click(within(inside).getByRole("button", { name: en.desk.readAll }));

describe("the rows of the desk", () => {
  it.each([
    ["IDLE", "No assignment", "割り当てなし", null],
    ["WORKING", "Working", "作業中", null],
    ["COORDINATING", "Directing the work of others", "取りまとめ中", null],
    ["WAITING: reply", "Waiting for a reply", "返信待ち", null],
    ["WAITING: review", "Waiting for a review", "レビュー待ち", null],
    ["WAITING: CI", "Waiting for CI", "CI 待ち", null],
    ["WAITING: operator", "Waiting for the operator", "operator の対応待ち", null],
    ["WAITING: quota", "Waiting for a limit to reset", "利用枠の回復待ち", null],
    ["WAITING", "Waiting", "待機中", null],
    ["WAITING: a build", "Waiting", "待機中", "a build"],
    ["WAITING: Review", "Waiting", "待機中", "Review"],
    ["BLOCKED: no access", "Cannot go on", "続行できない状態", "no access"],
    ["DONE: all of it", "Result returned", "結果を返却済み", "all of it"],
    ["IDLE: since noon", "No assignment", "割り当てなし", "since noon"],
  ])("says %s", async (state, english, japanese, detail) => {
    open({ b: line(`${state} | the page | work: none | next: none`) });
    const token = () => row().querySelector(".token")!;
    expect(token().textContent).toBe(english);
    expect(token().parentElement!.textContent!.trim()).toBe(
      detail === null ? english : `${english} ${detail}`,
    );
    i18n.locale = "ja";
    await tick();
    expect(token().textContent).toBe(japanese);
  });

  it("shows the parts in their places, the rest below them, and no words for none", async () => {
    open({
      a: line("WORKING | the **page** | work: none | next: none"),
      b: line(
        "WAITING: review | the [issue](https://example.org/1) | work: Kay | next: fix\n\n- a",
      ),
    });
    const texts = [...row().querySelectorAll(".part")].map((part) =>
      part.textContent!.replace(/\s+/g, " ").trim(),
    );
    expect(texts).toEqual([
      "Waiting for a review",
      "the issue (example.org)",
      "For Kay",
      "Next: fix",
    ]);
    expect(links(row())).toEqual(["https://example.org/1"]);
    expect(row().querySelector(".said li")?.textContent).toBe("a");
    expect(within(row()).queryByRole("button", { name: en.desk.readAll })).toBeNull();
    // The paper of the lead shows the same parts, without what is "none".
    expect(screen.getByText("page").tagName).toBe("STRONG");
    const lead = screen.getByRole("heading", { name: en.desk.says("A") }).closest("section")!;
    const leads = [...lead.querySelectorAll(".part")].map((part) => part.textContent!.trim());
    expect(leads).toEqual(["Working", "the page"]);
    expect(screen.getAllByText(en.desk.ownWords)).toHaveLength(2);
    i18n.locale = "ja";
    await tick();
    expect(row().textContent).toContain(`${ja.desk.forWhom} Kay`);
    expect(row().textContent).toContain(`${ja.desk.next} fix`);
  });

  it("shows a line without the form in the words of the agent, all of it", () => {
    open({ b: line("WORKING | the page | work: Kay\n\nmore") });
    expect(row().querySelector(".part")).toBeNull();
    expect(row().querySelector(".said")!.textContent).toContain("WORKING | the page | work: Kay");
    expect(row().querySelector(".said")!.textContent).toContain("more");
  });

  it("leaves the list of desks as it is", () => {
    open({ a: line(LINE) }, { hash: "#/" });
    expect(screen.getByText(LINE)).toBeTruthy();
    expect(document.querySelector(".part")).toBeNull();
  });

  it("does not read a line again that has not changed", async () => {
    const fake = open({ a: line(LINE), b: line(LINE) });
    const readers = [vi.mocked(readMarkdown), vi.mocked(renderMarkdown)];
    for (const reader of readers) reader.mockClear();
    const next = { seq: 2, head: "new", truncated: false, updated_at: at(2) };
    const lobby = applyEvent(fake.link.lobby!, "status_line", { agent_id: "b", ...next });
    fake.link = { ...fake.link, lobby };
    await tick();
    expect(readers.flatMap(({ mock }) => mock.calls)).toEqual([["new", false]]);
  });

  it("changes no row, order or number of what waits", () => {
    const shown = (state: string) => {
      const fake = open({ b: line(`${state} | x | work: none | next: y`) });
      fake.link = { ...fake.link, lobby: applyEvent(fake.link.lobby!, "envelope", ASKING) };
      flushSync();
      const waiting = document.querySelector(".desk .waits")?.textContent;
      const names = [...document.querySelectorAll("h3")].map((name) => name.textContent);
      cleanup();
      return { waiting, names };
    };
    const idle = shown("IDLE");
    expect(idle.waiting).toContain(en.waiting.title(1));
    expect(shown("WAITING: operator")).toEqual(idle);
    expect(shown("BLOCKED: the operator")).toEqual(idle);
  });

  it("tells a cleared line from lines that are not known", () => {
    const cleared = { seq: 2, cleared: true, updated_at: at(2) };
    const fake = open({ b: cleared });
    expect(within(row()).getByText(en.desk.noLine)).toBeTruthy();
    expect(within(row()).queryByRole("time")).toBeNull();
    fake.link = { ...fake.link, lobby: { ...fake.link.lobby!, statusLines: null } };
    return tick().then(() => expect(within(row()).getByText(en.desk.linesUnknown)).toBeTruthy());
  });
});

describe("a cut line on the desk", () => {
  it.each([
    ["inside the first line", LINE.slice(0, 20), false],
    ["directly before its LF", LINE, false],
    ["directly after its LF", `${LINE}\n`, true],
    ["inside an address of the rest", `${LINE}\n\nsee https://exam`, true],
  ])("is shown with its button, cut %s", async (_, head, inParts) => {
    open({ a: line(head, { truncated: true }), b: line(head, { truncated: true }) });
    expect(row().querySelector(".part") !== null).toBe(inParts);
    expect(links(row())).toEqual([]);
    expect(screen.getAllByRole("button", { name: en.desk.readAll })).toHaveLength(2);
  });

  it("shows what came of the rest as plain text", () => {
    open({ b: line(`${LINE}\n\n  **see** https://exam`, { truncated: true }) });
    expect(row().querySelector(".cut")!.textContent).toBe("  **see** https://exam…");
  });

  it("shows no rest of empty lines alone", () => {
    open({ b: line(`${LINE}\n\n`, { truncated: true }) });
    expect(row().querySelector(".part")).not.toBeNull();
    expect(row().querySelector(".cut")).toBeNull();
  });

  it("shows the whole text in the place of the parts and the rest", async () => {
    open({
      b: line("WORKING | see [http://a.example] | work: none | next: `x\n", { truncated: true }),
    });
    expect(links(row())).toEqual([]);
    const text =
      "WORKING | see [http://a.example] | work: none | next: `x\ny`\n\n" +
      "[http://a.example]: http://b.example";
    answer({ seq: 1, updated_at: at(1), text });
    await readAll();
    expect(row().querySelector(".part")).toBeNull();
    expect(links(row())).toEqual(["http://b.example"]);
    expect(row().querySelector("code")?.textContent).toBe("x y");
  });

  it.each([
    ["only another version", { seq: 2, updated_at: at(2), text: "other" }],
    ["the same time and another number", { seq: 2, updated_at: at(1), text: "other" }],
  ])("keeps the parts if the answer has %s", async (_, entry) => {
    open({ b: line(`${LINE}\n`, { truncated: true }) });
    answer(entry);
    await readAll();
    expect(within(row()).getByRole("status").textContent).toBe(en.desk.readFailed);
    expect(row().querySelector(".part")).not.toBeNull();
    expect(row().textContent).not.toContain("other");
    answer({ seq: 1, updated_at: at(1), text: "all of it" });
    await readAll();
    expect(row().textContent).toContain("all of it");
    expect(row().querySelector(".part")).toBeNull();
  });

  it.each([
    ["a newer line", { seq: 2, head: "newer", truncated: false, updated_at: at(2) }, "newer"],
    ["a cleared line", { seq: 2, cleared: true, updated_at: at(2) }, en.desk.noLine],
  ])("ends the open text with %s, also one that is asked for", async (_, next, shown) => {
    const fake = open({ b: line(`${LINE}\n`, { truncated: true }) });
    let settle: (outcome: Outcome) => void = () => {};
    request.mockImplementation(() => new Promise((done) => (settle = done)));
    await readAll();
    const lobby = applyEvent(fake.link.lobby!, "status_line", { agent_id: "b", ...next });
    fake.link = { ...fake.link, lobby };
    await tick();
    settle({ kind: "done", reply: { entries: [{ seq: 1, updated_at: at(1), text: "old" }] } });
    // Until everything that the answer starts has run.
    await new Promise((done) => setTimeout(done));
    await tick();
    expect(row().textContent).toContain(shown);
    expect(row().textContent).not.toContain("old");
    expect(row().querySelector(".part")).toBeNull();
  });
});

describe("the links of a part", () => {
  it("lead where they lead today, and the same addresses are refused", () => {
    const text =
      "WORKING | [a](https://example.org) [b](javascript:alert(1)) [c](https://kaoiro.test/x) " +
      "| work: none | next: y";
    open({ b: line(text) });
    expect(links(row())).toEqual(["https://example.org"]);
    const link = row().querySelector(".part a")!;
    expect([link.getAttribute("target"), link.getAttribute("rel")]).toEqual([
      "_blank",
      "noopener noreferrer",
    ]);
    const where = row().querySelector(".part .where")!;
    expect([where.textContent, where.getAttribute("dir")]).toEqual(["(example.org)", "ltr"]);
  });
});

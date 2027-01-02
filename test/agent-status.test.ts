import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { ja } from "../src/i18n/ja";
import type { Outcome } from "../src/protocol/connection";
import { applyEvent } from "../src/protocol/lobby";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { at, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";
import { changeMedia } from "./setup";

/** "The status line in the agent view" in docs/specs/dashboard-gaps.md. */
const t = en.agent;
const NARROW = "max-width: 640px";
const LOW = "max-height: 800px";
const request = vi.fn<(event: string, payload: Json) => Promise<Outcome>>();
beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  changeMedia();
  request.mockReset();
  request.mockResolvedValue({ kind: "done", reply: {} });
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});
afterEach(cleanup);

const line = (head: string, more: object = {}) => ({
  seq: 1,
  head,
  truncated: false,
  updated_at: at(1),
  ...more,
});
const cut = (head: string) => line(head, { truncated: true });
const PARTS = "WORKING | The target | work: Sam | next: Run the tests";
const LINK = "[an issue](https://example.org/issues/12)";
const REST = `\n\n- one thing done\n- ${LINK}`;
const events = (lines: Record<string, object> | null): Events => [
  ["snapshot", { agents: { a: wire("a") } }],
  ["rooms_snapshot", { rooms: [{ id: "r1", name: "Team" }], memberships: { a: "r1" } }],
  ...(lines === null ? [] : [["status_line_snapshot", { agents: lines }] as const]),
];

function open(lines: Record<string, object> | null, operator = true) {
  const capabilities = operator ? { action_marker: "v1" } : {};
  const fake = new FakeApp("#/desk/r1/agent/a", events(lines), capabilities, request);
  fake.operator = operator;
  fake.lead("a");
  render(Root, { app: fake.app });
  flushSync();
  return fake;
}
const settle = async () => {
  for (let i = 0; i < 10; i += 1) await tick();
};
const view = () => screen.getAllByRole("dialog").at(-1)!;
const section = () => within(view()).getByRole("region", { name: t.workStatus });
const said = () => section().textContent!;
const button = (name: string | RegExp) => within(section()).queryByRole("button", { name });
const press = async (name: string) => {
  await fireEvent.click(button(name)!);
  await settle();
};
const hrefs = () => [...section().querySelectorAll("a")].map((link) => link.getAttribute("href"));
const expanded = () => button(t.workStatus)!.getAttribute("aria-expanded");
const push = async (fake: FakeApp, change: object) => {
  const lobby = applyEvent(fake.link.lobby!, "status_line", { agent_id: "a", ...change });
  fake.link = { ...fake.link, lobby };
  await settle();
};
const width = async (narrow: boolean) => {
  changeMedia(...(narrow ? [NARROW] : []));
  await settle();
};

describe("the section of the line", () => {
  it.each([
    ["an operator", true, []],
    ["an operator in a narrow window", true, [NARROW]],
    ["an operator in a low window", true, [LOW]],
    ["a viewer", false, []],
    ["a viewer in a narrow window", false, [NARROW]],
  ])("shows %s one line while closed, and everything once opened", async (_, operator, media) => {
    changeMedia(...media);
    open({ a: line(PARTS + REST) }, operator);
    expect(expanded()).toBe("false");
    expect(section().querySelector("time")!.textContent!.trim()).toBe(i18n.shortMoment(at(1)));
    expect(said()).not.toContain("Written");
    expect(button(/History/i)).not.toBeNull();
    for (const words of ["Working", "The target", "one thing done", "Run the tests"])
      expect(said()).not.toContain(words);
    expect(hrefs()).toEqual([]);
    await press(t.workStatus);
    expect(expanded()).toBe("true");
    for (const words of ["Working", "The target", "Sam", "Run the tests", "one thing done"])
      expect(said()).toContain(words);
    expect(hrefs()).toEqual(["https://example.org/issues/12"]);
    expect(button(t.showAll)).toBeNull();
    expect(section().querySelector("[aria-live], [role=status], [role=alert]")).toBeNull();
    await press(t.workStatus);
    expect(said()).not.toContain("The target");
  });

  it("stands between the head and the filters", () => {
    open({ a: line(PARTS) });
    const after = (one: Node, two: Node) =>
      one.compareDocumentPosition(two) === Node.DOCUMENT_POSITION_FOLLOWING;
    expect(after(view().querySelector("header")!, section())).toBe(true);
    expect(after(section(), view().querySelector(".tools")!)).toBe(true);
  });

  it("writes an older time with its month and no weekday", () => {
    const short = i18n.shortMoment("2020-03-05T12:34:00.000Z");
    expect(short).toContain("Mar 5");
    expect(short).not.toContain("Thu");
    expect(i18n.shortMoment(new Date().toISOString())).not.toMatch(/[A-Z][a-z]{2} \d/);
  });

  it("is closed when the conversation opens again, and open when the page kept it", async () => {
    const first = open({ a: line(PARTS) });
    await press(t.workStatus);
    expect(first.router.page.isOpen("status:a")).toBe(true);
    cleanup();
    expect(first.router.page.isOpen("status:a")).toBe(false);
    const again = new FakeApp("#/desk/r1/agent/a", events({ a: line(PARTS) }), {}, request);
    again.router.page.folds.add("status:a");
    render(Root, { app: again.app });
    await settle();
    expect(expanded()).toBe("true");
    expect(said()).toContain("The target");
  });

  it("stays open through a new line and another width", async () => {
    await width(true);
    const fake = open({ a: line(PARTS + REST) });
    await press(t.workStatus);
    await push(fake, line(PARTS + REST + "\n- one more", { seq: 2, updated_at: at(2) }));
    expect(said()).toContain("one more");
    await width(false);
    expect(said()).toContain("one more");
    await press(t.workStatus);
    await width(true);
    expect(expanded()).toBe("false");
    expect(said()).not.toContain("The target");
  });

  const cleared = { a: { seq: 2, cleared: true, updated_at: at(2) } };
  it.each([
    ["no line", {}, en.desk.noLine, false],
    ["a list that did not arrive", null, en.desk.linesUnknown, false],
    ["a cleared line, which keeps History", cleared, en.desk.noLine, true],
  ])("has the words of the desk for %s once opened", async (_, lines, words, history) => {
    open(lines);
    expect(said()).not.toContain(words);
    expect(button(/History/i) !== null).toBe(history);
    expect(section().querySelector("time")).toBeNull();
    await press(t.workStatus);
    expect(said()).toContain(words);
  });

  it("reads the whole text only when asked, and drops it with a newer line", async () => {
    const entry = { seq: 1, updated_at: at(1), text: `${PARTS}\nthe whole rest` };
    request.mockResolvedValue({ kind: "done", reply: { entries: [entry] } });
    const fake = open({ a: cut(PARTS) });
    await settle();
    expect(button(en.desk.readAll)).toBeNull();
    await press(t.workStatus);
    expect(request.mock.calls.filter(([event]) => event === "status_line_history")).toEqual([]);
    await press(en.desk.readAll);
    expect(said()).toContain("the whole rest");
    await push(fake, line(PARTS, { truncated: true, seq: 2, updated_at: at(2) }));
    expect(said()).not.toContain("the whole rest");
  });

  it("is in Japanese", () => {
    i18n.locale = "ja";
    open({ a: line(PARTS + REST) });
    const region = within(view()).getByRole("region", { name: ja.agent.workStatus });
    expect(within(region).getByRole("button", { name: ja.agent.workStatus })).toBeTruthy();
  });
});

describe("markup in the line", () => {
  const HTML = "<img src=x onerror=alert(1)> <b>bold</b>";
  const page = "[the page](https://example.org/p)";
  const read = () => ({
    made: section().querySelectorAll("img, b, script").length,
    links: hrefs(),
    where: [...section().querySelectorAll(".where")].map((node) => node.textContent),
  });

  it.each([
    ["in parts", `WORKING | ${HTML} | work: none | next: x\n${page}`],
    ["not in parts", `${HTML}\n${page}`],
  ])("is read by the reader of Markdown only, %s", async (_, head) => {
    for (const narrow of [false, true]) {
      await width(narrow);
      open({ a: line(head) });
      await settle();
      await press(t.workStatus);
      expect(read()).toEqual({
        made: 0,
        links: ["https://example.org/p"],
        where: ["(example.org)"],
      });
      expect(said()).toContain("<b>bold</b>");
      cleanup();
    }
  });

  it("makes no link of a cut text", async () => {
    // Read as Markdown, the address that the cut ended would be a link of its own.
    open({ a: cut(`${HTML} https://example.or`) });
    await settle();
    await press(t.workStatus);
    expect(read()).toEqual({ made: 0, links: [], where: [] });
    expect(said()).toContain("<b>bold</b>");
    expect(read()).toEqual({ made: 0, links: [], where: [] });
  });
});

describe("History from the view", () => {
  it("opens over the view, and Escape comes back to the button of the view", async () => {
    const fake = open({ a: line(PARTS) });
    const here = button(/History/i)!;
    const behind = screen
      .getAllByRole("button", { name: /History/i })
      .filter((one) => !view().contains(one));
    expect(behind.length).toBeGreaterThan(0);
    here.focus();
    await fireEvent.click(here);
    await settle();
    const title = en.statusHistory.title("A");
    screen.getByRole<HTMLDialogElement>("dialog", { name: title }).close();
    await settle();
    expect(screen.queryByRole("dialog", { name: title })).toBeNull();
    expect(fake.router.closeAgent).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button(/History/i));
  });
});

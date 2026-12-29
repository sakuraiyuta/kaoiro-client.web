import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import { PANEL_V1 } from "../src/protocol/panels";
import { askSheets } from "../src/protocol/sheets";
import type { Json } from "../src/protocol/types";
import * as reports from "../src/ui/reports";
import Root from "../src/ui/Root.svelte";
import { at, wire } from "./envelope";
import { FakeApp } from "./fake-app.svelte";
import { changeMedia } from "./setup";

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  changeMedia();
});
afterEach(cleanup);

const capabilities = { matters: "v1", state_sheet: "v1", panels: "v1" };
const rooms = [
  { id: "r1", name: "Team" },
  { id: "lobby", name: null },
];
const members = { a: "r1", b: "r1", w: "lobby" };
const matter = {
  id: "m",
  room_id: "r1",
  room_name: "Team",
  title: "A matter",
  goal: null,
  opened_at: at(0),
  closed_at: null,
};
function open(home = false, offered: Json = capabilities) {
  const fake = new FakeApp(
    home ? "#/" : "#/desk/r1",
    [
      ["snapshot", { agents: { a: wire("a"), b: wire("b"), w: wire("w") } }],
      ["directory", { entries: { z: { display_name: "Zoe", persona: wire("z").persona } } }],
      ["rooms_snapshot", { rooms, memberships: members }],
      ["matters_snapshot", { matters: [matter] }],
    ],
    offered,
  );
  fake.lead("a");
  render(Root, { app: fake.app });
  return fake;
}

const report = (id: string, name = id.toUpperCase()) => ({
  agent_id: id,
  display_name: name,
  revision: 1,
  reported_at: at(1),
  course: [],
  reached: "Work " + id,
});
const literal = '<img src="/x">  [Allow?](https://example.org)';
const table = {
  component: "Table",
  columns: ["One", "Two", "Three"],
  rows: [["plus", "minus", "equal"].map((mark) => ({ mark, text: "Test " + mark }))],
};
const steps = { component: "Steps", items: [{ state: "active", text: "Review", note: "שלום" }] };
const text = { component: "Text", text: literal };
function surface(...blocks: Json[]) {
  const ids = blocks.map((_, i) => "b" + (i + 1));
  return {
    version: "1.0",
    createSurface: {
      catalogId: PANEL_V1,
      surfaceId: "panel",
      components: [
        { component: "Column", id: "root", children: ids },
        ...blocks.map((b, i) => ({ ...b, id: ids[i] })),
      ],
    },
  };
}
const panel = (id: string, more: Json = {}) => ({
  agent_id: id,
  title: "Title " + id,
  revision: 1,
  reported_at: at(2),
  text: "Bad\n\nאבג",
  surface: surface(text),
  ...more,
});
async function show(fake: FakeApp, panels: unknown, rows: Json[] = [], room = "r1") {
  const { lobby } = askSheets(fake.link.lobby!, () => "ask-" + room);
  fake.link = { ...fake.link, lobby };
  fake.push([
    "state_sheet_snapshot",
    {
      request_id: lobby.sheets.rooms.get(room)!.requestId,
      room_id: room,
      target: room === "lobby" ? "none:room:lobby" : "m",
      rows,
      panels,
    },
  ]);
  await tick();
}
const articles = () => [...document.querySelectorAll("article")];
const frame = (id: string) => screen.getByText("Title " + id).closest("article")!;
const title = (id: string, level: number) =>
  screen.getByRole("heading", { name: "Title " + id, level });
const before = (a: Element, b: Element) =>
  expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

describe("panels on the desk", () => {
  const openOthers = () => fireEvent.click(screen.getByRole("button", { name: en.desk.others }));

  it("places the lead and other seats, moving the panel with its author", async () => {
    const fake = open();
    await show(fake, [panel("a"), panel("b")], [report("b", "Old")]);
    expect(screen.queryByText("Title b")).toBeNull();
    expect(screen.queryByText("Work b")).toBeNull();
    await openOthers();
    // Without a report no heading of the lead is before it, and it is no part of the matter.
    expect(title("a", 2)).toBeTruthy();
    expect(title("b", 4)).toBeTruthy();
    const lead = frame("a").closest("section")!;
    expect(within(lead).queryByText(en.reports.where)).toBeNull();
    expect(within(lead).queryByRole("button", { name: en.desk.says("A") })).toBeNull();
    expect(within(lead).getByText(en.desk.linesUnknown)).toBeTruthy();
    const status = screen.getByText(en.desk.says("A"));
    before(frame("a"), status);
    const aboutStatus = within(lead).getByRole("button", { name: "About the status" });
    expect(status.nextElementSibling).toBe(aboutStatus);
    expect(aboutStatus.getAttribute("aria-describedby")).toBe(
      within(lead).getByText(en.desk.ownWords).id,
    );
    expect(frame("b").closest("li")).toBe(screen.getByText("Work b").closest("li"));
    before(screen.getByText("Work b"), frame("b"));
    expect(frame("b").textContent).not.toContain("Old");
    fake.lead("b");
    await tick();
    before(screen.getByText("Work b"), frame("b"));
    before(frame("b"), screen.getByText(en.desk.says("B")));
    const current = frame("b");
    await fireEvent.click(screen.getByRole("button", { name: en.desk.says("B") }));
    expect(frame("b")).toBe(current);
    expect(frame("a").closest("li")).toBeTruthy();
    expect(screen.getAllByText(en.desk.ownWords)).toHaveLength(2);
    fake.push([
      "snapshot",
      { agents: { a: wire("a"), b: wire("b", { display_name: "Renamed" }) } },
    ]);
    await tick();
    expect(frame("b").textContent).toContain("Renamed");
    fake.push(["rooms_snapshot", { rooms, memberships: { ...members, b: "lobby" } }]);
    await tick();
    expect(frame("b").textContent).toContain("Old");
    expect(within(frame("b").closest("li")!).getAllByText(en.reports.left)).toHaveLength(1);
  });
  it("starts the panel of a new lead afresh, without the scroll position of the last", async () => {
    const fake = open();
    const wide = { surface: surface(table) };
    await show(fake, [panel("a", wide), panel("b", wide)]);
    const last = frame("a");
    const scrolled = within(last).getByRole("region");
    scrolled.scrollLeft = 81;
    // The same lead keeps the position.
    fake.lead("a");
    await tick();
    expect(within(frame("a")).getByRole("region").scrollLeft).toBe(81);
    fake.lead("b");
    await tick();
    expect(title("b", 2)).toBeTruthy();
    expect(frame("b")).not.toBe(last);
    expect(within(frame("b")).getByRole("region").scrollLeft).toBe(0);
    expect(scrolled.isConnected).toBe(false);
  });
  it("places panels by the confirmed lead only, even without a seat", async () => {
    const place = vi.spyOn(reports, "placeReports");
    const fake = open();
    await show(fake, [panel("a"), panel("z")], [report("a"), report("z")]);
    await openOthers();
    expect(title("a", 3)).toBeTruthy();
    expect(place.mock.lastCall?.[4]).toBe("a");

    // Without a seat both IDs would give the same layout. Check the boundary too.
    for (const [lead, memberships, confirmed] of [
      ["z", members, null],
      ["z", { ...members, z: "r1" }, "z"],
      [null, members, null],
    ] as const) {
      fake.push(["rooms_snapshot", { rooms, memberships }]);
      fake.lead(lead);
      await tick();
      expect(place.mock.lastCall?.[4]).toBe(confirmed);
      expect(articles()).toHaveLength(2);
      for (const id of ["a", "z"]) {
        expect(title(id, 4).closest("li")).toBe(screen.getByText("Work " + id).closest("li"));
      }
    }
    fake.lead("a");
    await tick();
    expect(title("a", 3)).toBeTruthy();
    fake.operator = false;
    fake.link = { ...fake.link, capabilities: {} };
    await tick();
    expect(articles()).toHaveLength(0);
    expect(screen.queryByText(en.desk.says("A"))).toBeNull();
  });
  it("keeps a paper just for an unseated panel and merges names by ID", async () => {
    const fake = open();
    fake.push(["snapshot", { agents: { a: wire("a") } }]);
    await show(fake, [panel("z")]);
    expect(screen.queryByText("Title z")).toBeNull();
    await openOthers();
    expect(title("z", 4)).toBeTruthy();
    expect(frame("z").closest("li")!.querySelector("h3")!.textContent).toBe("Zoe");
    fake.push(["agent_deleted", { agent_id: "z" }]);
    await tick();
    expect(within(frame("z").closest("li")!).getByText(en.reports.left)).toBeTruthy();
    fake.push(["state_sheet_reset", {}]);
    await show(
      fake,
      [panel("y"), panel("x"), panel("__proto__")],
      [report("y", "Ann"), report("x", "Ann")],
    );
    expect(articles().map((a) => a.querySelector("h4")!.textContent)).toEqual([
      "Title __proto__",
      "Title x",
      "Title y",
    ]);
    expect(screen.getAllByText("Work y")).toHaveLength(1);
    expect(frame("y").closest("li")).toBe(screen.getByText("Work y").closest("li"));
    expect(frame("__proto__").querySelectorAll("bdi")).toHaveLength(1);
  });
  it("draws literal values, names the table and keeps it across a replacement", async () => {
    const fake = open();
    await show(fake, [panel("a", { surface: surface(text, table, steps) })]);
    const article = frame("a");
    const view = within(article);
    expect(article.querySelector("time")?.textContent).toBe(
      i18n.moment(at(2)) + " (2026-12-27 00:00 UTC)",
    );
    expect(article.querySelector("img,a,button,input")).toBeNull();
    expect(article.textContent).toContain(literal);
    const region = view.getByRole("region", { name: "Title a" });
    expect(region.tabIndex).toBe(0);
    expect(view.getAllByRole("columnheader").map((th) => th.getAttribute("scope"))).toEqual([
      "col",
      "col",
      "col",
    ]);
    expect(
      [...article.querySelectorAll('td [aria-hidden="true"]')].map((e) => e.textContent),
    ).toEqual(["+", "−", "="]);
    expect([...article.querySelectorAll("td .unseen")].map((e) => e.textContent)).toEqual([
      "Plus",
      "Minus",
      "Equal",
    ]);
    expect(view.getByRole("listitem").textContent).toMatch(/In progress\s*Review\s*שלום/);
    region.focus();
    region.scrollLeft = 81;
    const change = async (surface: Json) => {
      fake.push([
        "panel_changed",
        { room_id: "r1", target: "m", row: panel("a", { surface }), removed: [] },
      ]);
      await tick();
    };
    await change(surface(steps, text, table));
    expect(frame("a")).toBe(article);
    expect(document.activeElement).toBe(region);
    expect(region.scrollLeft).toBe(81);
    before(view.getByRole("list"), region);
    // Chrome resets the scroll position even if the same node is reinserted.
    const removed: Node[] = [];
    const observer = new MutationObserver((records) => {
      for (const record of records) removed.push(...record.removedNodes);
    });
    observer.observe(article, { childList: true, subtree: true });
    await change(surface(table, text));
    const extra = { component: "Text", text: "Another paragraph" };
    await change(surface(text, extra, table));
    before(view.getByText(extra.text), region);
    await change(surface(table, extra, text));
    observer.disconnect();
    before(region, view.getByText(extra.text));
    expect(removed.some((node) => node.contains(region))).toBe(false);
    expect(view.getByRole("region")).toBe(region);
    expect(document.activeElement).toBe(region);
    await change(surface(text));
    expect(view.queryByRole("table")).toBeNull();
    expect(view.queryByRole("list")).toBeNull();
  });
  it("falls back per author, keeping blank lines and replacing unsafe text entirely", async () => {
    const fake = open();
    await show(fake, [
      panel("a", { surface: null, reported_at: "?" }),
      panel("b", { surface: {}, text: "hidden\u202e" }),
      panel("z"),
    ]);
    await openOthers();
    expect(articles()).toHaveLength(3);
    const first = articles()[0]!;
    expect(first.textContent).toContain("—");
    expect([...first.querySelectorAll('div[dir="auto"]')].map((e) => e.textContent)).toEqual([
      "Bad",
      "",
      "אבג",
    ]);
    expect(screen.getByText(en.panels.unsafe)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Title [ab]|hidden/);
    expect(frame("z")).toBeTruthy();
  });
  it.each([{}, { panels: [] }])("adds nothing to reports for %j", async ({ panels }: Json) => {
    const fake = open();
    await show(fake, panels, [report("a")]);
    await openOthers();
    expect(screen.getByText("Work a")).toBeTruthy();
    expect(articles()).toHaveLength(0);
    expect(screen.queryByText(en.panels.failed)).toBeNull();
  });

  it("places one failure above the lead, keeping reports until the sheet fails", async () => {
    const fake = open();
    await show(fake, [panel("a"), panel("b"), panel("x", { title: undefined })], [report("a")]);
    await openOthers();
    before(screen.getByText(en.panels.failed), screen.getByText("Work a"));
    expect(articles()).toHaveLength(0);
    fake.push(["state_sheet_snapshot", { unavailable: true }]);
    await tick();
    expect(screen.queryByText(en.panels.failed)).toBeNull();
    expect(screen.getByText(en.reports.unavailable)).toBeTruthy();
  });
});
describe("the lobby", () => {
  it("lists panels alone, with one note and the seat name ahead of a report name", async () => {
    changeMedia("max-width: 640px");
    const fake = open(true);
    await show(fake, [panel("w"), panel("a")], [report("w", "Old"), report("a", "Ann")], "lobby");
    expect(articles()).toEqual([frame("a"), frame("w")]);
    expect(title("w", 3)).toBeTruthy();
    // A panel without a table still draws its blocks.
    expect(frame("w").textContent).toContain(literal);
    before(screen.getByText(en.reports.unchecked), frame("a"));
    expect(frame("a").textContent).toContain(en.reports.left);
    expect(frame("w").textContent).not.toContain(en.reports.left);
    expect(frame("w").textContent).toContain("W");
    expect(document.body.textContent).not.toMatch(/Work [wa]|Old/);
    expect(frame("w").closest("[data-fold],.wall")).toBeNull();
    fake.push([
      "panel_changed",
      { room_id: "lobby", target: "none:room:lobby", unavailable: true },
    ]);
    await tick();
    expect(screen.getByText(en.panels.failed)).toBeTruthy();
    expect(screen.queryByText(en.reports.unchecked)).toBeNull();
    fake.push(["state_sheet_snapshot", { unavailable: true }]);
    await tick();
    expect(screen.queryByText(en.panels.failed)).toBeNull();
    expect(screen.queryByText(en.reports.unavailable)).toBeNull();
  });
  it.each([true, false])("hides panels on loss of access, home %s", async (home) => {
    const fake = open(home);
    await show(fake, [panel("a")], [], home ? "lobby" : "r1");
    expect(articles()).toHaveLength(1);
    for (const key of Object.keys(capabilities)) {
      fake.link = { ...fake.link, capabilities: { ...capabilities, [key]: undefined } };
      await tick();
      expect(articles()).toHaveLength(0);
    }
    fake.link = { ...fake.link, capabilities, phase: "waiting" };
    await tick();
    expect(articles()).toHaveLength(0);
  });
});

describe("panels in a closed matter", () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  const click = async (name: string) => {
    await fireEvent.click(screen.getByRole("button", { name }));
    await settle();
  };
  const answer = (more: Json = {}): Outcome => ({
    kind: "done",
    reply: { target: "m", room_id: "r1", rows: [], panels: [panel("a")], ...more },
  });
  async function read(home = false, offered = true) {
    const fake = open(home, { ...capabilities, panels: offered ? "v1" : undefined });
    const pending: ((outcome: Outcome) => void)[] = [];
    fake.request.mockImplementation(async (event) =>
      event === "read_closed_sheet"
        ? new Promise<Outcome>((resolve) => pending.push(resolve))
        : { kind: "done", reply: { matters: [{ ...matter, closed_at: at(3) }], next: null } },
    );
    await click(home ? en.matters.closedAll : en.matters.closedHere);
    await click(en.reports.last);
    return {
      fake,
      reply: async (outcome: Outcome) => {
        pending.shift()!(outcome);
        await settle();
      },
    };
  }
  it.each([true, false])("shows panels independently in both lists, home %s", async (home) => {
    const { fake, reply } = await read(home);
    await reply(answer({ rows: [report("a", "Earlier")], panels: [panel("a"), panel("x")] }));
    expect(title("a", 6)).toBeTruthy();
    expect(frame("a").textContent).toContain("Earlier");
    before(screen.getByText("Work a"), frame("a"));
    expect(frame("x")).toBeTruthy();
    expect(screen.queryByText(en.reports.left)).toBeNull();
    fake.push(["state_sheet_reset", {}]);
    await tick();
    expect(articles()).toHaveLength(2);
    await click(en.reports.close);
    expect(articles()).toHaveLength(0);
  });
  it("ignores late readings, including the old answer for the very same matter", async () => {
    const { reply } = await read();
    await click(en.reports.close);
    await click(en.reports.last);
    await reply(answer({ panels: [panel("late")] }));
    expect(articles()).toHaveLength(0);
    await reply(answer());
    expect(screen.getByText(en.panels.none)).toBeTruthy();
    before(screen.getByText(en.reports.unchecked), frame("a"));
    expect(articles()).toEqual([frame("a")]);
  });
  it("can show good panels when all reports failed", async () => {
    const { reply } = await read();
    await reply(answer({ rows: [{}] }));
    expect(frame("a")).toBeTruthy();
    expect(screen.getByText(en.reports.failed)).toBeTruthy();
  });
  it("distinguishes an unreadable panel list from no reports", async () => {
    const { reply } = await read();
    await reply(answer({ panels: "unavailable" }));
    expect(screen.getByText(en.reports.none)).toBeTruthy();
    expect(screen.getByText(en.panels.failed)).toBeTruthy();
  });
  it.each([{ target: "wrong" }, { room_id: "other" }, { rows: null }])(
    "requires a matching sheet %j",
    async (bad) => {
      const { reply } = await read();
      await reply(answer(bad));
      expect(screen.getByText(en.reports.failed)).toBeTruthy();
      expect(articles()).toHaveLength(0);
    },
  );
  it("never shows a panel from a refused read", async () => {
    const { reply } = await read();
    await reply({ kind: "refused", reason: "forbidden" });
    expect(screen.getByText(en.reports.failed)).toBeTruthy();
    expect(articles()).toHaveLength(0);
  });

  it("ignores panels when only reports were offered", async () => {
    const { reply } = await read(false, false);
    await reply(answer());
    expect(screen.getByText(en.reports.none)).toBeTruthy();
    expect(screen.queryByText(en.panels.failed)).toBeNull();
    expect(articles()).toHaveLength(0);
  });
});

import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { ja } from "../src/i18n/ja";
import { askSheets } from "../src/protocol/sheets";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { done, example, partOf, rowOf, stagesOf, surfaceOf, V2 } from "./assignments";
import { at, wire } from "./envelope";
import { FakeApp } from "./fake-app.svelte";
import { changeMedia } from "./setup";

/** jsdom has no layout: each place is as wide as this, at once and when it is observed. */
let width = 2000;
const observed = new Map<Element, ResizeObserverCallback>();
globalThis.ResizeObserver = class {
  constructor(private callback: ResizeObserverCallback) {}
  observe(target: Element): void {
    observed.set(target, this.callback);
  }
  unobserve(): void {}
  disconnect(): void {}
};
async function widen(to: number): Promise<void> {
  width = to;
  for (const [target, callback] of observed)
    callback([{ target, contentRect: { width } } as unknown as ResizeObserverEntry], null!);
  await tick();
}
const zone = process.env.TZ;

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  changeMedia();
  width = 2000;
  process.env.TZ = "Asia/Tokyo";
  vi.useFakeTimers({ now: Date.parse("2026-12-30T12:00:00Z") });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    () => ({ width, height: 0 }) as DOMRect,
  );
});
afterEach(() => {
  cleanup();
  observed.clear();
  vi.useRealTimers();
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

const panel = (parts: Json[], more: Json = {}): Json => ({
  ...example,
  agent_id: "a",
  title: "Who",
  surface: surfaceOf(parts),
  ...more,
});
const persona = (id: string) => ({ id, name: `${id} persona`, sprite_set: id });
const agent = (id: string, more: Json = {}) => wire(id, { persona: persona(id), ...more });
let asked = 0;
/** The desk of `a`, its lead, whose panel has these parts. `z` is known only by the directory. */
async function show(value: Json) {
  const room = { id: "r1", name: "Team", representative_agent_id: "a" };
  const other = { id: "r2", name: "Other", representative_agent_id: null };
  const matter = {
    id: "m",
    room_id: "r1",
    room_name: "Team",
    title: "A matter",
    goal: null,
    opened_at: at(0),
    closed_at: null,
  };
  const fake = new FakeApp(
    "#/desk/r1",
    [
      ["snapshot", { agents: { a: agent("a"), b: agent("b"), c: agent("c") } }],
      ["directory", { entries: { z: { display_name: "Zoe", persona: persona("z") } } }],
      ["rooms_snapshot", { rooms: [room, other], memberships: { a: "r1", b: "r1", c: "r2" } }],
      ["matters_snapshot", { matters: [matter] }],
    ],
    { matters: "v1", state_sheet: "v1", panels: "v1" },
  );
  const load = vi.fn();
  Object.assign(fake.workspace.images, { load });
  render(Root, { app: fake.app });
  const { lobby } = askSheets(fake.link.lobby!, () => `q${++asked}`);
  fake.link = { ...fake.link, lobby };
  const { requestId } = lobby.sheets.rooms.get("r1")!;
  load.mockClear();
  fake.push([
    "state_sheet_snapshot",
    { request_id: requestId, room_id: "r1", target: "m", rows: [], panels: [value] },
  ]);
  await tick();
  return Object.assign(fake, {
    load,
    replace: async (row: Json) => {
      fake.push(["panel_changed", { room_id: "r1", target: "m", removed: [], row }]);
      await tick();
    },
  });
}
const article = () => document.querySelector("article")!;
const view = () => within(article());
const words = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, " ").trim();
/** What a screen reader gets, each text by itself, without what is hidden from it. */
function read(element: Element): string {
  const texts: string[] = [];
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  while (walker.nextNode())
    if (!walker.currentNode.parentElement!.closest('[aria-hidden="true"]'))
      texts.push(walker.currentNode.textContent!.trim());
  return texts.filter(Boolean).join(" ");
}
const cells = (...list: unknown[]) =>
  partOf({ stages: stagesOf(list.length), rows: [rowOf({ cells: list })] });
const stages = () => [...article().querySelectorAll("td:nth-child(n + 3)")].map(read);
const notes = () => [...article().querySelectorAll("p:not([aria-hidden])")].slice(1).map(words);

describe("the two forms", () => {
  it.each([1, 2, 3, 4, 5, 6])("with %i stages change at their own width", async (count) => {
    const limit = 300 + 130 * count;
    width = limit - 0.5;
    const rows = [rowOf({ cells: Array(count).fill(null) })];
    await show(panel([partOf({ stages: stagesOf(count), rows })]));
    // The first drawing already has the right form: nothing was observed yet.
    expect(view().queryByRole("table")).toBeNull();
    expect(view().getAllByRole("term")).toHaveLength(count);
    await widen(limit);
    expect(view().getAllByRole("columnheader")).toHaveLength(count + 2);
    expect(view().queryByRole("list")).toBeNull();
    await widen(limit - 0.5);
    expect(view().queryByRole("table")).toBeNull();
  });
  it("has the table at once where there is room", async () => {
    width = 430;
    await show(panel([partOf()]));
    expect(view().getByRole("table")).toBeTruthy();
  });
  it("reads the shared example as a table with headings", async () => {
    await show({ ...example, agent_id: "a" });
    expect(view().getByRole("table", { name: "Release" })).toBeTruthy();
    const names = view().getAllByRole("columnheader").map(words);
    expect(names).toEqual(["Work", "Agent", "Design", "Build", "Check"]);
    expect(view().getAllByRole("rowheader").map(words)).toEqual(["App", "Guide"]);
    expect(
      view()
        .getAllByRole("row")
        .slice(1)
        .map((row) => [...row.children].map(read)),
    ).toEqual([
      [
        "App",
        "desk.writer",
        "Done Dec 28 10:00 AM (author)",
        "In progress Dec 30 12:00 PM",
        "Not started",
      ],
      ["Guide", "Unassigned", "Left out No change", 'Stopped Waiting for "App"', "Not started"],
    ]);
  });
  it("reads it as blocks with the names of the stages", async () => {
    width = 400;
    await show({ ...example, agent_id: "a" });
    const blocks = within(view().getByRole("list", { name: "Release" })).getAllByRole("listitem");
    expect(blocks.map(read)).toEqual([
      "App Agent desk.writer Design Done Dec 28 10:00 AM (author) Build In progress Dec 30 12:00 PM Check Not started",
      'Guide Agent Unassigned Design Left out No change Build Stopped Waiting for "App" Check Not started',
    ]);
    expect(within(blocks[0]!).getAllByRole("term").map(words)).toEqual([
      "Design",
      "Build",
      "Check",
    ]);
  });
  it("has nothing to press and nothing that takes the focus", async () => {
    await show(
      panel([cells(done, { state: "stopped", reason: "<a href='/x'>x</a> https://x.example" })]),
    );
    expect(article().querySelector("a, button, input, [tabindex]")).toBeNull();
    expect(stages()[1]).toBe("Stopped <a href='/x'>x</a> https://x.example");
  });
});

describe("a stage", () => {
  const TIMES = [
    ["2026-12-30T02:39:59Z", "Dec 30 11:39 AM", "12/30 11:39"],
    ["2026-12-31T14:59:59Z", "Dec 31 11:59 PM", "12/31 23:59"],
    // Another year on this device than in UTC.
    ["2026-12-31T15:00:00Z", "Jan 1, 2027 12:00 AM", "2027/1/1 00:00"],
    ["2025-12-31T14:59:59Z", "Dec 31, 2025 11:59 PM", "2025/12/31 23:59"],
    ["2025-12-31T15:00:00Z", "Jan 1 12:00 AM", "1/1 00:00"],
  ] as const;
  it.each(TIMES)("shows %s in the zone of the device", async (at, english, japanese) => {
    await show(panel([cells({ ...done, at })]));
    const time = article().querySelector("td time")!;
    expect(time.getAttribute("datetime")).toBe(at);
    expect(words(time)).toBe(english);
    expect([...time.children].map(words).join(" ")).toBe(english);
    i18n.locale = "ja";
    await tick();
    expect(words(article().querySelector("td time"))).toBe(japanese);
  });
  it("follows the device through summer and winter, and names the zone once for both", async () => {
    process.env.TZ = "America/New_York";
    const july = { ...done, at: "2026-07-01T04:00:00Z" };
    await show(panel([cells({ ...done, at: "2026-12-01T05:00:00Z" }, july)]));
    expect(stages()).toEqual(["Done Dec 1 12:00 AM", "Done Jul 1 12:00 AM"]);
    expect(notes()).toEqual(["Times: Eastern Time"]);
  });
  it.each([
    ["America/New_York", "0001-01-01T00:00:00Z", /^Done Dec 31, 1 /],
    ["Asia/Tokyo", "9999-12-31T23:59:59Z", /^Done Jan 1, 10000 /],
  ])("draws the end of the years in %s", async (zone, at, expected) => {
    process.env.TZ = zone;
    await show(panel([cells({ ...done, at })]));
    expect(stages()[0]).toMatch(expected);
  });
  it("gets its year when the year turns on an open page", async () => {
    vi.setSystemTime(Date.parse("2026-12-31T14:59:30Z"));
    await show(panel([cells({ ...done, at: "2026-12-30T02:39:00Z" })]));
    expect(stages()).toEqual(["Done Dec 30 11:39 AM"]);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(stages()).toEqual(["Done Dec 30, 2026 11:39 AM"]);
  });
  it("says below what is there: the zone with a time, the word for an author with one", async () => {
    const author = { ...done, source: "author" };
    const fake = await show(panel([cells(null, { state: "skipped", reason: "x" })]));
    expect(notes()).toEqual([]);
    await fake.replace(panel([cells(null, done)]));
    expect(notes()).toEqual(["Times: Japan Standard Time"]);
    await fake.replace(panel([cells(author, done)]));
    expect(notes()).toEqual(["Times: Japan Standard Time", en.panels.authorNote]);
    expect(stages()).toEqual(["Done Dec 28 10:00 AM (author)", "Done Dec 28 10:00 AM"]);
    i18n.locale = "ja";
    await tick();
    expect(notes()).toEqual(["時刻: 日本標準時", ja.panels.authorNote]);
    expect(stages()[0]).toBe("完了 12/28 10:00 (申告)");
  });
  it("looks for times in every row, not only in the first", async () => {
    const later = (cell: unknown) =>
      panel([partOf({ rows: [rowOf(), rowOf({ key: "r1", cells: [cell] })] })]);
    const fake = await show(later({ ...done, source: "author" }));
    expect(notes()).toEqual(["Times: Japan Standard Time", en.panels.authorNote]);
    await fake.replace(later(done));
    expect(notes()).toEqual(["Times: Japan Standard Time"]);
    await fake.replace(later(null));
    expect(notes()).toEqual([]);
  });
  it("has a key with all five, for the eye alone", async () => {
    await show(panel([partOf()]));
    const key = article().querySelector('p[aria-hidden="true"]')!;
    const list = [...key.children].map(words);
    expect(list).toEqual(["Done", "In progress", "Stopped", "Left out", "— Not started"]);
    expect([...key.querySelectorAll("svg")].map((s) => s.classList[0])).toEqual([
      "done",
      "active",
      "stopped",
      "skipped",
    ]);
  });
  it("hides each mark from a screen reader and draws none for what has not started", async () => {
    await show({ ...example, agent_id: "a" });
    const marks = [...article().querySelectorAll("td svg")];
    expect(marks.map((mark) => mark.classList[0])).toEqual([
      "done",
      "active",
      "skipped",
      "stopped",
    ]);
    expect(marks.every((mark) => mark.getAttribute("aria-hidden") === "true")).toBe(true);
  });
});

describe("another time zone of the device while the page is open", () => {
  // In Tokyo it is 2027 already, in New York still 2026.
  const start = "2026-12-31T22:00:00Z";
  const cell = { ...done, at: "2026-12-31T14:00:00Z" };
  const next = { ...done, state: "active", at: "2026-12-31T21:00:00Z" };
  const tokyo = ["Done Dec 31, 2026 11:00 PM", "Times: Japan Standard Time"];
  const newYork = ["Done Dec 31 09:00 AM", "Times: Eastern Time"];
  const shown = () => [
    ...[...article().querySelectorAll("td:nth-child(n + 3), dd")].map(read),
    ...notes(),
  ];
  const look = () => vi.advanceTimersByTimeAsync(61_000);
  const open = async () => {
    vi.setSystemTime(Date.parse(start));
    const fake = await show(panel([cells(cell)]));
    expect(shown()).toEqual(tokyo);
    process.env.TZ = "America/New_York";
    return fake;
  };

  it("changes all of it at the next look at the clock, with nothing else arriving", async () => {
    await open();
    await look();
    expect(shown()).toEqual(newYork);
  });
  it("changes all of it when the page is shown again", async () => {
    await open();
    document.dispatchEvent(new Event("visibilitychange"));
    await tick();
    expect(shown()).toEqual(newYork);
  });
  it("does not mix the two when a new panel comes, before that look or after it", async () => {
    const fake = await open();
    await fake.replace(panel([cells(cell, next)]));
    expect(shown()).toEqual([tokyo[0], "In progress Jan 1 06:00 AM", tokyo[1]]);
    await look();
    expect(shown()).toEqual([newYork[0], "In progress Dec 31 04:00 PM", newYork[1]]);
    await fake.replace(panel([cells(next, cell)]));
    expect(shown()).toEqual(["In progress Dec 31 04:00 PM", ...newYork]);
  });
  it("does not mix them in another form or language either", async () => {
    await open();
    await widen(400);
    expect(shown()).toEqual(tokyo);
    i18n.locale = "ja";
    await tick();
    expect(shown()).toEqual(["完了 2026/12/31 23:00", "時刻: 日本標準時"]);
    await look();
    expect(shown()).toEqual(["完了 12/31 09:00", "時刻: 米国東部時間"]);
    await widen(2000);
    expect(shown()).toEqual(["完了 12/31 09:00", "時刻: 米国東部時間"]);
  });
  it("tells a zone by its region, not by its distance from UTC", async () => {
    await open();
    process.env.TZ = "Asia/Seoul";
    await look();
    expect(shown()).toEqual([tokyo[0], "Times: Korean Standard Time"]);
  });
  it("counts a device whose zone has no region as UTC, as Chrome does", async () => {
    await open();
    // Chrome gives this name for such a device, and refuses it as an option.
    process.env.TZ = "Etc/Unknown";
    expect(new Intl.DateTimeFormat().resolvedOptions().timeZone).toBe("Etc/Unknown");
    await look();
    expect(shown()).toEqual(["Done Dec 31 02:00 PM", "Times: GMT+00:00"]);
  });
  it("changes nothing at a look at the clock while the zone is the same", async () => {
    await show(panel([cells(cell, next, { ...done, source: "author" })]));
    const changes: MutationRecord[] = [];
    const observer = new MutationObserver((records) => void changes.push(...records));
    const all = { subtree: true, childList: true, attributes: true, characterData: true };
    observer.observe(article(), all);
    for (let i = 0; i < 3; i += 1) await look();
    expect([...changes, ...observer.takeRecords()]).toEqual([]);
    process.env.TZ = "America/New_York";
    await look();
    expect([...changes, ...observer.takeRecords()].length).toBeGreaterThan(0);
    observer.disconnect();
  });
});

describe("the agent", () => {
  const people = (...ids: (string | null)[]) =>
    partOf({ rows: ids.map((agent_id, i) => rowOf({ key: `r${i}`, agent_id })) });
  const agents = () => [...article().querySelectorAll("td:nth-child(2)")];

  it("has the name that a list has, or its ID, or none", async () => {
    const fake = await show(panel([people("b", "c", "z", "x", "__proto__", null)]));
    expect(agents().map(read)).toEqual(["B", "C", "Zoe", "x", "__proto__", "Unassigned"]);
    // The first letters stand for the pictures, which this page does not have.
    expect(agents().map((td) => words(td.querySelector(".face")))).toEqual([
      "b",
      "c",
      "z",
      ...Array(3).fill(undefined),
    ]);
    expect(new Set(fake.load.mock.calls.map(([set, state]) => `${set} ${state}`))).toEqual(
      new Set(["b idle", "c idle", "z idle"]),
    );
    fake.push(["agent_deleted", { agent_id: "z" }]);
    await tick();
    expect(read(agents()[2]!)).toBe("z");
    expect(agents()[2]!.querySelector(".face")).toBeNull();
  });
  it("stays as it is while the states change, and follows a new name", async () => {
    const fake = await show(panel([people("b", "c", null)]));
    const changes: MutationRecord[] = [];
    const observer = new MutationObserver((records) => void changes.push(...records));
    observer.observe(article(), {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    fake.load.mockClear();
    const states = ["thinking", "tool_running", "waiting_permission", "error", "disconnected"];
    for (const [i, state] of states.entries()) {
      fake.push(["envelope", agent("b", { state, seq: 10 + i, ts: at(10 + i) })]);
      await tick();
      changes.push(...observer.takeRecords());
      expect(changes, state).toEqual([]);
    }
    const mine = fake.load.mock.calls.filter(([, state]) => state !== "idle");
    // Other places on the page do follow the state: the seat of `b`.
    expect(mine.length).toBeGreaterThan(0);
    fake.push(["envelope", agent("b", { display_name: "Bea", seq: 20, ts: at(20) })]);
    await tick();
    changes.push(...observer.takeRecords());
    observer.disconnect();
    expect(changes.length).toBeGreaterThan(0);
    expect(read(agents()[0]!)).toBe("Bea");
  });
});

describe("a new panel", () => {
  it("replaces the old one by its arrival, whatever its time says", async () => {
    const fake = await show(panel([partOf()], { revision: 5 }));
    const older = { revision: 6, title: "Next", reported_at: "2020-01-01T00:00:00Z" };
    await fake.replace(panel([cells(done)], older));
    expect(view().getByRole("table", { name: "Next" })).toBeTruthy();
    expect(stages()).toEqual(["Done Dec 28 10:00 AM"]);
  });
  it("keeps a Table beside it, its position and the focus, also to and from v1", async () => {
    const table = { component: "Table", columns: ["One", "Two"], rows: [["x", "y"]] };
    const text = { component: "Text", text: "Note" };
    const fake = await show(panel([table, partOf()]));
    const region = view().getByRole("region", { name: "Who" });
    region.focus();
    region.scrollLeft = 42;
    const place = () =>
      region.compareDocumentPosition(view().getByRole("table", { name: "Who" })) &
      Node.DOCUMENT_POSITION_FOLLOWING;
    expect(place()).toBeTruthy();
    const steps = [
      [partOf(), table],
      [text, partOf(), table],
      [table, text],
    ];
    for (const [i, parts] of steps.entries()) {
      const id = i < 2 ? V2 : V2.replace("v2", "v1");
      await fake.replace(panel(parts, { surface: surfaceOf(parts, id) }));
      expect(view().getByRole("region", { name: "Who" })).toBe(region);
      expect(document.activeElement).toBe(region);
      expect(region.scrollLeft).toBe(42);
      expect(view().queryAllByText("Work")).toHaveLength(i < 2 ? 2 : 0);
      if (i < 2) expect(place()).toBeFalsy();
    }
  });
  it("draws the notice for an unknown catalog without a text", async () => {
    await show(panel([], { surface: surfaceOf([partOf()], "https://x.example/v3"), text: "" }));
    expect(view().getByText(en.panels.unsafe)).toBeTruthy();
  });
});

it("has the same words in the paper of the others", async () => {
  await show(panel([cells(done)], { agent_id: "b" }));
  await fireEvent.click(screen.getByRole("button", { name: en.desk.others }));
  expect(stages()).toEqual(["Done Dec 28 10:00 AM"]);
});

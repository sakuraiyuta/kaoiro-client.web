import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import { applyEvent } from "../src/protocol/lobby";
import { askSheets, withoutSheets } from "../src/protocol/sheets";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { at, permission, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";
import { changeMedia } from "./setup";

/** jsdom has no layout: every element that is watched is told that it is as wide as this. */
let width = 1000;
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
  for (const [target, callback] of observed) {
    const entry = { target, contentRect: { width } } as unknown as ResizeObserverEntry;
    callback([entry], {} as ResizeObserver);
  }
  await tick();
}

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  width = 1000;
  changeMedia();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(() => {
  cleanup();
  observed.clear();
});

const SHEETS = { matters: "v1", state_sheet: "v1" };

const matter = (more: Json = {}): Json => ({
  id: "m1",
  room_id: "r1",
  room_name: "Team",
  title: "Ship it",
  goal: null,
  opened_at: at(1),
  closed_at: null,
  ...more,
});
const line = (text: string, more: Json = {}): Json => ({
  head: text,
  truncated: false,
  seq: 1,
  updated_at: at(5),
  ...more,
});
const lines = (agents: Json): [string, unknown] => ["status_line_snapshot", { agents }];
const rooms = (memberships: Json = { a: "r1", b: "r1", w: "lobby" }): [string, unknown] => [
  "rooms_snapshot",
  {
    rooms: [
      { id: "lobby", name: null },
      { id: "r1", name: "Team" },
      { id: "r2", name: "Other" },
    ],
    memberships,
  },
];
const EVENTS: Events = [
  ["snapshot", { agents: { a: wire("a"), b: wire("b"), w: wire("w") } }],
  ["directory", { entries: {} }],
  rooms(),
  ["matters_snapshot", { matters: [matter()] }],
  lines({ a: line("WORKING | the thing | work: none | next: more"), b: line("IDLE") }),
];

function open(hash = "#/desk/r1", events = EVENTS, capabilities: Json = SHEETS) {
  const fake = new FakeApp(hash, events, capabilities);
  render(Root, { app: fake.app });
  return fake;
}

const report = (agentId: string, more: Json = {}): Json => ({
  agent_id: agentId,
  display_name: agentId.toUpperCase(),
  reported_at: at(2),
  revision: 1,
  reached: `reached by ${agentId}`,
  course: [],
  ...more,
});
const course = (count: number): Json[] =>
  Array.from({ length: count }, (_, index) => ({ name: `Step ${index}`, state: "planned" }));

let asked = 0;
/** The rows of a room arrive, as the connection would have asked for them. */
function sheet(
  fake: FakeApp,
  rows: Json[],
  roomId = "r1",
  target = "m1",
  panels: Json[] = [],
): void {
  const { lobby } = askSheets(fake.link.lobby!, () => `q${++asked}`);
  const { requestId } = lobby.sheets.rooms.get(roomId)!;
  const payload = { room_id: roomId, request_id: requestId, target, rows, panels };
  fake.link = { ...fake.link, lobby: applyEvent(lobby, "state_sheet_snapshot", payload) };
}
async function lead(fake: FakeApp, agentId: string): Promise<void> {
  fake.lead(agentId || null);
  await tick();
}
async function show(fake: FakeApp, rows: Json[], chosen = "a"): Promise<void> {
  await lead(fake, chosen);
  sheet(fake, rows);
  await tick();
  await fireEvent.click(screen.getByRole("button", { name: en.desk.others }));
  await widen(width);
}

const heading = (name: string) => screen.queryByRole("heading", { name });
const paper = (name: string) => screen.getByRole("heading", { name }).closest("section")!;
/** The paper of the lead has the choice of who leads. */
const leadPaper = () =>
  screen.getByRole("button", { name: en.desk.changeLead }).closest("section")!;
const othersPaper = () => paper(en.desk.others);
const courseList = (root: HTMLElement = document.body) =>
  within(root).getByRole("list", { name: en.reports.course });
const rowOf = (root: HTMLElement, name: string) =>
  within(root).getByRole("heading", { name, level: 3 }).closest("li")!;
const says = (name: string) => en.desk.says(name);
const text = (root: Element) => root.textContent!.replace(/\s+/g, " ").trim();
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe("replying to a report", () => {
  const reply = (root: HTMLElement) => within(root).getByRole("button", { name: en.reports.reply });
  const field = (root: ParentNode = document) => root.querySelector("textarea")!;
  const send = () => fireEvent.click(screen.getByRole("button", { name: en.composer.send }));
  const reference = en.reports.reference(1, i18n.moment(at(2)));
  const sent = (fake: FakeApp) =>
    fake.request.mock.calls.filter(([event]) => event === "instruction");

  function change(fake: FakeApp, row: Json, removed: string[] = []) {
    const lobby = applyEvent(fake.link.lobby!, "state_sheet_changed", {
      room_id: "r1",
      target: "m1",
      removed,
      row,
    });
    fake.link = { ...fake.link, lobby };
  }

  it("adds only one first line, keeps the draft and files, and focuses the lead's input", async () => {
    const events: Events = [
      ...EVENTS,
      [
        "snapshot",
        {
          agents: {
            a: wire("a", {
              ext: { session_capabilities: { supports_attachments: true } },
            }),
            b: wire("b"),
          },
        },
      ],
    ];
    const fake = open("#/desk/r1", events);
    await show(fake, [report("a")]);
    fake.workspace.write("a", "body");
    const file = new File(["a"], "a.png", { type: "image/png" });
    fake.workspace.attachments.add("a", [file]);
    await tick();
    await fireEvent.click(reply(leadPaper()));
    await fireEvent.click(reply(leadPaper()));
    expect(field().value).toBe(`${reference}\nbody`);
    expect(field().selectionStart).toBe(field().value.length);
    expect(document.activeElement).toBe(field());
    expect(fake.workspace.attachments.trays.get("a")?.map((item) => item.file)).toEqual([file]);
    expect(sent(fake)).toEqual([]);

    change(fake, report("a", { revision: 2 }));
    await tick();
    await send();
    expect(screen.getByText(en.reports.outdated)).toBeTruthy();
    expect(fake.request.mock.calls.filter(([event]) => event === "attach_open")).toEqual([]);
    let opened!: (outcome: Outcome) => void;
    fake.request.mockImplementation((event) =>
      event === "attach_open"
        ? new Promise((resolve) => (opened = resolve))
        : Promise.resolve({ kind: "done", reply: {} }),
    );
    await send();
    expect(fake.request.mock.calls.filter(([event]) => event === "attach_open")).toHaveLength(1);
    expect((reply(leadPaper()) as HTMLButtonElement).disabled).toBe(true);
    change(fake, report("a", { revision: 3 }));
    await tick();
    opened({ kind: "done", reply: {} });
    await waitFor(() => expect(sent(fake)).toHaveLength(1));
    expect(sent(fake)[0]?.[1]).toMatchObject({ agent_id: "a", text: `${reference}\nbody` });
  });

  it("uses the author's conversation and the original sheet even from another page", async () => {
    const fake = open();
    await show(fake, [report("a"), report("b")]);
    await fireEvent.click(reply(rowOf(othersPaper(), "B")));
    expect(location.hash).toBe("#/desk/r1/agent/b");
    for (const hash of ["#/desk/r2/agent/b", "#/agent/b"]) {
      fake.router.place = { desk: hash.includes("r2") ? "r2" : null, agent: "b" };
      await tick();
      const dialog = screen.getByRole("dialog");
      const input = field(dialog);
      expect(input.value).toBe(`${reference}\n`);
      if (hash.includes("r2")) {
        expect(document.activeElement).toBe(input);
        expect(input.selectionStart).toBe(input.value.length);
      }
      change(fake, report("b", { revision: hash.includes("r2") ? 2 : 3 }));
      await tick();
      await fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
      expect(sent(fake)).toEqual([]);
      expect(within(dialog).getByText(en.reports.outdated)).toBeTruthy();
    }
    await fireEvent.input(field(screen.getByRole("dialog")), {
      target: { value: `${reference}\nEdited body` },
    });
    expect(within(screen.getByRole("dialog")).getByText(en.reports.outdated)).toBeTruthy();
    await send();
    expect(sent(fake)).toEqual([
      ["instruction", { agent_id: "b", text: `${reference}\nEdited body` }],
    ]);
  });

  it("scrolls to a warning only when its own submit is stopped", async () => {
    const scroll = vi.fn();
    const old = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scroll;
    try {
      const fake = open();
      await show(fake, [report("a")]);
      await fireEvent.click(reply(leadPaper()));
      change(fake, report("a", { revision: 2 }));
      await tick();
      await send();
      expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: "nearest" });
      expect(scroll.mock.contexts[0]).toBe(screen.getByText(en.reports.outdated));

      fake.router.place = { desk: null, agent: null };
      await tick();
      expect(screen.queryByText(en.reports.outdated)).toBeNull();
      fake.router.place = { desk: "r1", agent: null };
      await tick();
      expect(screen.getByText(en.reports.outdated)).toBeTruthy();
      expect(scroll).toHaveBeenCalledOnce();

      change(fake, report("a", { revision: 3 }));
      await tick();
      expect(scroll).toHaveBeenCalledOnce();
      await send();
      expect(scroll).toHaveBeenCalledTimes(2);
      expect(sent(fake)).toEqual([]);
      await send();
      expect(sent(fake)).toHaveLength(1);
      expect(scroll).toHaveBeenCalledTimes(2);
    } finally {
      if (old) HTMLElement.prototype.scrollIntoView = old;
      else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
    }
  });

  it("requires a fresh shortcut press after a report warning", async () => {
    const fake = open();
    await show(fake, [report("a")]);
    await fireEvent.click(reply(leadPaper()));
    change(fake, report("a", { revision: 2 }));
    await tick();
    await fireEvent.keyDown(field(), { key: "Enter", ctrlKey: true });
    await fireEvent.keyDown(field(), { key: "Enter", ctrlKey: true, repeat: true });
    expect(screen.getByText(en.reports.outdated)).toBeTruthy();
    expect(sent(fake)).toEqual([]);
    await fireEvent.keyDown(field(), { key: "Enter", ctrlKey: true });
    expect(sent(fake)).toHaveLength(1);
  });

  it("warns about a lower revision and warns again when the row disappears", async () => {
    const fake = open();
    await show(fake, [report("a", { revision: 3 })]);
    await fireEvent.click(reply(leadPaper()));
    change(fake, report("a", { revision: 2 }));
    await tick();
    await send();
    expect(sent(fake)).toEqual([]);
    change(fake, report("b"), ["a"]);
    await tick();
    await send();
    expect(sent(fake)).toEqual([]);
    expect(screen.getByText(en.reports.outdated)).toBeTruthy();
    await send();
    expect(sent(fake)).toHaveLength(1);
  });

  it("warns after a target change with the same revision, including two targets with no row", async () => {
    const fake = open();
    await show(fake, [report("a")]);
    await fireEvent.click(reply(leadPaper()));
    function nextMatter(id: string, rows: Json[]) {
      const lobby = applyEvent(fake.link.lobby!, "matters_snapshot", { matters: [matter({ id })] });
      fake.link = { ...fake.link, lobby };
      sheet(fake, rows, "r1", id);
    }
    nextMatter("m2", [report("a")]);
    await tick();
    await send();
    expect(sent(fake)).toEqual([]);
    nextMatter("m3", []);
    await tick();
    await send();
    expect(sent(fake)).toEqual([]);
    nextMatter("m4", []);
    await tick();
    await send();
    expect(sent(fake)).toEqual([]);
    await send();
    expect(sent(fake)).toHaveLength(1);
  });

  it.each(["Changed first line\nBody", "Body"])(
    "sends an edited draft without warning: %j",
    async (draft) => {
      const fake = open();
      await show(fake, [report("a")]);
      await fireEvent.click(reply(leadPaper()));
      change(fake, report("a", { revision: 2 }));
      await tick();
      await send();
      expect(screen.getByText(en.reports.outdated)).toBeTruthy();
      await fireEvent.input(field(), { target: { value: draft } });
      expect(screen.queryByText(en.reports.outdated)).toBeNull();
      await send();
      expect(sent(fake)).toEqual([["instruction", { agent_id: "a", text: draft }]]);
    },
  );

  it.each(["same row", "unready sheet"])("uses ordinary Send for a %s", async (state) => {
    const fake = open();
    await show(fake, [report("a")]);
    await fireEvent.click(reply(leadPaper()));
    change(fake, report("b"));
    if (state === "unready sheet") {
      fake.link = { ...fake.link, lobby: withoutSheets(fake.link.lobby!) };
    }
    await tick();
    await send();
    expect(sent(fake)).toEqual([["instruction", { agent_id: "a", text: reference }]]);
  });

  it("pauses only the lead's reply button and excludes disconnected rows", async () => {
    const fake = open("#/desk/r1", [
      ...EVENTS,
      [
        "snapshot",
        {
          agents: {
            a: wire("a"),
            b: wire("b"),
            c: wire("c", { state: "disconnected" }),
          },
        },
      ],
      rooms({ a: "r1", b: "r1", c: "r1" }),
    ]);
    await show(fake, [report("a"), report("b"), report("c")]);
    expect(
      within(rowOf(othersPaper(), "C")).queryByRole("button", { name: en.reports.reply }),
    ).toBeNull();
    await fireEvent.click(reply(leadPaper()));
    await lead(fake, "b");
    expect((reply(leadPaper()) as HTMLButtonElement).disabled).toBe(true);
    expect((reply(rowOf(othersPaper(), "A")) as HTMLButtonElement).disabled).toBe(false);
  });

  it("allows the current sheet after closure, keeping the language of insertion", async () => {
    const fake = open("#/desk/r1", [...EVENTS, ["matters_snapshot", { matters: [] }]]);
    await lead(fake, "a");
    sheet(fake, [report("a")], "r1", "none:closed:m1");
    await tick();
    await fireEvent.click(reply(leadPaper()));
    i18n.locale = "ja";
    await tick();
    expect(field().value).toBe(`${reference}\n`);
    expect(screen.getByRole("button", { name: "この報告に返信" })).toBeTruthy();
    fake.operator = false;
    await tick();
    await fireEvent.click(screen.getByRole("button", { name: i18n.t.desk.others }));
    expect(screen.getByText("reached by a")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "この報告に返信" })).toBeNull();
  });
});

describe("the paper of the lead", () => {
  const toggle = (name = "A") => screen.getByRole("button", { name: says(name) });

  it("folds just the status when the first report arrives", async () => {
    const fake = open("#/desk/r1", [...EVENTS, lines({ a: line("cut", { truncated: true }) })]);
    await lead(fake, "a");
    expect(heading(says("A"))).toBeTruthy();
    expect(screen.queryByRole("button", { name: says("A") })).toBeNull();
    const read = screen.getByRole("button", { name: en.desk.readAll });
    read.focus();
    sheet(fake, [report("a")]);
    await tick();
    expect(read.isConnected).toBe(false);
    expect(document.activeElement).toBe(document.querySelector("main h1"));
    expect(heading(says("A"))).toBe(toggle().parentElement);
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(toggle().hasAttribute("aria-controls")).toBe(false);
    expect(screen.getByText("reached by a")).toBeTruthy();

    const others = screen.getByRole("button", { name: en.desk.others });
    await fireEvent.click(toggle());
    const words = document.getElementById(toggle().getAttribute("aria-controls")!)!;
    expect(within(words).getByRole("button", { name: en.desk.readAll })).toBeTruthy();
    expect(others.getAttribute("aria-expanded")).toBe("false");
    await fireEvent.click(others);
    expect(others.getAttribute("aria-controls")).not.toBe(words.id);
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    await fireEvent.click(toggle());
    expect(words.isConnected).toBe(false);
    expect(others.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("reached by a")).toBeTruthy();
    fake.push([
      "state_sheet_changed",
      { room_id: "r1", target: "m1", removed: [], row: report("a", { reached: "updated" }) },
    ]);
    await tick();
    expect(within(leadPaper()).getByText("updated")).toBeTruthy();
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("button", { name: en.desk.readAll })).toBeNull();
  });

  it("keeps each lead's choice through updates and reconnection on this desk", async () => {
    const fake = open();
    const rows = [report("a"), report("b")];
    await show(fake, rows);
    await fireEvent.click(toggle());
    fake.push(["status_line", { agent_id: "a", ...line("another line", { seq: 2 }) }]);
    fake.push([
      "state_sheet_changed",
      { room_id: "r1", target: "m1", removed: [], row: report("a", { reached: "progress" }) },
    ]);
    changeMedia("max-width: 640px");
    await tick();
    expect(within(leadPaper()).getByText("another line")).toBeTruthy();
    expect(within(leadPaper()).getByText("progress")).toBeTruthy();
    fake.reconnected(EVENTS);
    await lead(fake, "a");
    expect(screen.queryByRole("button", { name: says("A") })).toBeNull();
    expect(text(leadPaper())).toContain("the thing");
    sheet(fake, rows);
    await tick();
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(text(leadPaper())).toContain("the thing");
    await lead(fake, "b");
    expect(toggle("B").getAttribute("aria-expanded")).toBe("false");
    expect(text(leadPaper())).not.toContain("IDLE");
    await lead(fake, "a");
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    fake.operator = false;
    await tick();
    expect(heading(says("A"))).toBeNull();
    expect(heading(en.reports.where)).toBeNull();
  });

  it("begins with where the lead stands, and keeps the status line below", async () => {
    const fake = open();
    const steps = [
      { name: "Design", state: "done" },
      { name: "Build", state: "active", note: "two weeks" },
      { name: "Ship", state: "planned" },
    ];
    await show(fake, [report("a", { next: "test it", course: steps })]);
    const top = leadPaper();
    expect(text(top)).toContain("A (lead), reported at");
    expect(within(top).getAllByText(en.desk.ownWords)).toHaveLength(1);
    expect(within(top).getByText("reached by a")).toBeTruthy();
    expect(text(top)).toContain("Next: test it");
    expect(within(top).getByRole("heading", { name: en.reports.course, level: 3 })).toBeTruthy();
    const items = within(courseList(top)).getAllByRole("listitem");
    expect(items.map(text)).toEqual(["Done Design", "In progress Build two weeks", "Planned Ship"]);
    const headings = within(top).getAllByRole("heading", { level: 2 });
    expect(headings.map(text)).toEqual([en.reports.where, says("A")]);
  });

  it("computes nothing from the course: no percentage and no count", async () => {
    const fake = open();
    const steps = ["done", "done", "done", "active", "planned"].map((state, index) => ({
      name: `Step ${index}`,
      state,
    }));
    await show(fake, [report("a", { course: steps }), report("b", { course: steps })]);
    for (const shown of [leadPaper(), othersPaper()]) {
      expect(text(shown)).toContain("Step 4");
      expect(text(shown)).not.toMatch(/%|\d\s*\/\s*\d|\d+ of \d+/);
    }
  });

  it("has no next step and no course where the report has none", async () => {
    const fake = open();
    await show(fake, [report("a")]);
    const reply = screen.getByText("reached by a").nextElementSibling!;
    expect(reply.textContent).toBe(en.reports.reply);
    expect(reply.nextElementSibling!.textContent).toBe(says("A"));
    expect(screen.queryByRole("list", { name: en.reports.course })).toBeNull();
    expect(heading(en.reports.course)).toBeNull();
  });

  it("is as before without a report, and without a lead", async () => {
    const fake = open();
    await show(fake, [report("b")]);
    expect(heading(en.reports.where)).toBeNull();
    expect(within(leadPaper()).getAllByText(en.desk.ownWords)).toHaveLength(1);
    expect(heading(says("A"))).toBeTruthy();
    await lead(fake, "");
    expect(heading(en.reports.where)).toBeNull();
    expect(heading(says("A"))).toBeNull();
  });

  it("follows the lead that is chosen", async () => {
    const fake = open();
    await show(fake, [report("a"), report("b")]);
    expect(within(leadPaper()).getByText("reached by a")).toBeTruthy();
    await lead(fake, "b");
    expect(within(leadPaper()).getByText("reached by b")).toBeTruthy();
    expect(within(rowOf(othersPaper(), "A")).getByText("reached by a")).toBeTruthy();
  });
});

describe("the rows of the others", () => {
  it("folds all the other rows until asked, independently of the lead and what waits", async () => {
    const fake = open();
    fake.push(["envelope", permission("b", "p1")]);
    await lead(fake, "a");
    const button = () => screen.getByRole("button", { name: en.desk.others });
    const closed = () => {
      expect(button().parentElement?.tagName).toBe("H2");
      expect(button().getAttribute("aria-expanded")).toBe("false");
      expect(button().hasAttribute("aria-controls")).toBe(false);
      expect(text(othersPaper())).toBe(en.desk.others);
      expect(document.querySelectorAll(".waits li")).toHaveLength(1);
    };
    closed();
    sheet(fake, [report("a"), report("b"), report("z")]);
    await tick();
    closed();
    expect(screen.getByText("reached by a")).toBeTruthy();
    await fireEvent.click(button());
    expect(button().getAttribute("aria-expanded")).toBe("true");
    const body = document.getElementById(button().getAttribute("aria-controls")!)!;
    const aboutOthers = within(othersPaper()).getByRole("button", {
      name: "About what the others say",
    });
    expect(button().parentElement?.nextElementSibling).toBe(aboutOthers);
    expect(
      document.getElementById(aboutOthers.getAttribute("aria-describedby")!)?.textContent?.trim(),
    ).toBe(en.desk.ownWords);
    expect(within(body).getByText("IDLE")).toBeTruthy();
    expect(within(body).getByText("reached by b")).toBeTruthy();
    expect(within(body).getByText("reached by z")).toBeTruthy();
    expect(document.querySelectorAll(".waits li")).toHaveLength(1);
    await fireEvent.click(button());
    closed();
    expect(body.isConnected).toBe(false);
  });

  it.each([true, false])("keeps the fold on this desk only (operator %s)", async (operator) => {
    const fake = open();
    fake.operator = operator;
    const membership = rooms({ a: "r1", b: "r1", w: "r2" });
    fake.push(membership);
    await tick();
    const button = () => screen.getByRole("button", { name: en.desk.others });
    await fireEvent.click(button());
    fake.push(["status_line", { agent_id: "b", ...line("updated", { seq: 2 }) }]);
    await tick();
    expect(screen.getByText("updated")).toBeTruthy();
    fake.reconnected([EVENTS[0]!]);
    await tick();
    expect(heading(en.desk.others)).toBeNull();
    fake.push(membership, EVENTS[4]!);
    changeMedia("max-width: 640px");
    await tick();
    expect(button().getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("IDLE")).toBeTruthy();
    fake.router.place = { desk: "r2", agent: null };
    await tick();
    expect(button().getAttribute("aria-expanded")).toBe("false");
    expect(text(othersPaper())).toBe(en.desk.others);
  });

  it("add a report below the status line, with its time", async () => {
    const fake = open();
    await show(fake, [report("b", { next: "rest", course: course(2) })]);
    const row = rowOf(othersPaper(), "B");
    expect(text(row)).toContain("reached by b");
    expect(text(row)).toContain("Reported at");
    expect(text(row)).toContain("Next: rest");
    expect(courseList(row).className).toContain("line");
    expect(row.querySelector("time:not(.when time)")!.getAttribute("datetime")).toBe(at(2));
    expect(text(row)).toContain("IDLE");
    expect(text(row).indexOf("IDLE")).toBeLessThan(text(row).indexOf("reached by b"));
  });

  it("tell the state of each step also to a screen reader, once", async () => {
    const fake = open();
    await show(fake, [report("b", { course: [{ name: "Design", state: "done", note: "n" }] })]);
    const [step] = within(courseList(othersPaper())).getAllByRole("listitem");
    expect(text(step!)).toBe("Done Design (n)");
    expect(within(step!).getByText("Done").classList.contains("unseen")).toBe(true);
    expect(step!.querySelector(".shape")!.getAttribute("aria-hidden")).toBe("true");
  });

  it("give a report without a seat a row of its own, marked if it has left", async () => {
    const fake = open("#/desk/r1", [...EVENTS, rooms({ a: "r1", b: "r1", w: "lobby", c: "r1" })]);
    await show(fake, [report("z", { display_name: "Zed" }), report("c"), report("a")]);
    const card = othersPaper();
    expect(within(card).queryByRole("heading", { name: "A", level: 3 })).toBeNull();
    const names = within(card).getAllByRole("heading", { level: 3 }).map(text);
    expect(names).toEqual(["B", "C", "Zed"]);
    expect(within(rowOf(card, "C")).queryByText(en.reports.left)).toBeNull();
    expect(within(rowOf(card, "Zed")).getByText(en.reports.left)).toBeTruthy();
    expect(within(rowOf(card, "Zed")).queryByText(says("Zed"))).toBeNull();
  });

  it("show the paper also if the only row is one without a seat", async () => {
    const fake = open("#/desk/r1", [
      ["snapshot", { agents: { a: wire("a") } }],
      rooms({ a: "r1" }),
      EVENTS[3]!,
    ]);
    await lead(fake, "a");
    expect(heading(en.desk.others)).toBeNull();
    await show(fake, [report("c")]);
    expect(rowOf(othersPaper(), "C")).toBeTruthy();
  });

  it("have each report at one place, whatever the seat of its agent", async () => {
    for (const chosen of ["a", "b"]) {
      const fake = open();
      await show(fake, [report("b")], chosen);
      expect(screen.getAllByText("reached by b")).toHaveLength(1);
      cleanup();
    }
    // Not connected: still a seat.
    const away = open("#/desk/r1", [
      ["snapshot", { agents: { a: wire("a"), b: wire("b", { state: "disconnected" }) } }],
      ...EVENTS.slice(1),
    ]);
    await show(away, [report("b")]);
    expect(within(rowOf(othersPaper(), "B")).getByText("reached by b")).toBeTruthy();
    expect(screen.queryByText(en.reports.left)).toBeNull();
    cleanup();
    for (const events of [
      [...EVENTS, rooms({ a: "r1", b: "r2" })],
      [...EVENTS, ["agent_deleted", { agent_id: "b" }]] as Events,
    ]) {
      const fake = open("#/desk/r1", events);
      await show(fake, [report("b")]);
      expect(within(rowOf(othersPaper(), "B")).getByText(en.reports.left)).toBeTruthy();
      cleanup();
    }
  });

  it("use the name of the seat, and without one the name in the report", async () => {
    const fake = open("#/desk/r1", [...EVENTS, rooms({ a: "r1", b: "r2" })]);
    await show(fake, [
      report("a", { display_name: "Before" }),
      report("b", { display_name: "Then" }),
    ]);
    expect(text(leadPaper())).toContain("A (lead), reported at");
    expect(screen.queryByText("Before")).toBeNull();
    expect(rowOf(othersPaper(), "Then")).toBeTruthy();
  });
});

describe("when there are no rows", () => {
  const lineOf = () =>
    [en.reports.unconfirmed, en.reports.unavailable].filter((words) => screen.queryByText(words));

  it("says that they are not confirmed, or cannot be read, and nothing otherwise", async () => {
    const fake = open();
    await lead(fake, "a");
    expect(lineOf()).toEqual([en.reports.unconfirmed]);
    sheet(fake, []);
    await tick();
    expect(lineOf()).toEqual([]);
    fake.push(["state_sheet_snapshot", { unavailable: true }]);
    await tick();
    expect(lineOf()).toEqual([en.reports.unavailable]);
    expect(leadPaper().firstElementChild!.textContent).toBe(en.reports.unavailable);
  });

  it("says they are not confirmed while the matters are unavailable", () => {
    const fake = open("#/desk/r1", [...EVENTS, ["matters_snapshot", { unavailable: true }]]);
    expect(fake.link.lobby!.sheets.rooms.size).toBe(0);
    expect(lineOf()).toEqual([en.reports.unconfirmed]);
  });

  it("says nothing with rows of others and none of the lead", async () => {
    const fake = open();
    await show(fake, [report("b")]);
    expect(lineOf()).toEqual([]);
  });

  it("says nothing without sheets on this server, and shows no report", async () => {
    const fake = open();
    await show(fake, [report("a"), report("b")]);
    // A viewer, or an older server: the answer to the join has not offered them.
    fake.link = { ...fake.link, capabilities: { matters: "v1" } };
    await tick();
    expect(lineOf()).toEqual([]);
    expect(screen.queryByText("reached by a")).toBeNull();
    expect(screen.queryByText("reached by b")).toBeNull();
    expect(heading(says("A"))).toBeTruthy();
    expect(screen.queryByRole("button", { name: en.reports.last })).toBeNull();
  });
});

describe("the height of the lead's paper while its reports are read again", () => {
  /** The room is asked for again, because it has another matter. */
  async function again(fake: FakeApp, id = "m9"): Promise<void> {
    fake.push(["matters_snapshot", { matters: [matter({ id })] }]);
    const { lobby } = askSheets(fake.link.lobby!, () => `q${++asked}`);
    fake.link = { ...fake.link, lobby };
    await tick();
    expect(screen.getByText(en.reports.unconfirmed)).toBeTruthy();
  }
  const kept = () => leadPaper().style.minHeight;

  beforeEach(() => {
    vi.useFakeTimers();
    // jsdom has no layout: the paper is high with the report only.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      return { height: this.textContent.includes("reached by") ? 420 : 100 } as DOMRect;
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("stays through other events, and goes when the reports arrive", async () => {
    const fake = open();
    await show(fake, [report("a")]);
    expect(kept()).toBe("");
    await again(fake);
    expect(kept()).toBe("420px");
    fake.router.place = { desk: "r1", agent: "b" };
    fake.push(lines({ a: line("IDLE") }), ["envelope", wire("b", { state: "thinking", seq: 9 })]);
    await tick();
    expect(kept()).toBe("420px");
    sheet(fake, [], "r1", "m9");
    await tick();
    expect(kept()).toBe("");
  });

  it("goes after five seconds without an answer, counted anew for each reading", async () => {
    const fake = open();
    await show(fake, [report("a")]);
    await again(fake);
    await vi.advanceTimersByTimeAsync(3000);
    sheet(fake, [report("a")], "r1", "m9");
    await tick();
    await again(fake, "m10");
    await vi.advanceTimersByTimeAsync(4999);
    expect(kept()).toBe("420px");
    await vi.advanceTimersByTimeAsync(1);
    expect(kept()).toBe("");
  });

  it.each(["while they are read", "at the same moment"])("is not taken along: %s", async (when) => {
    const fake = open();
    await show(fake, [report("a")]);
    if (when === "while they are read") {
      await again(fake);
      expect(kept()).toBe("420px");
    }
    fake.router.place = { desk: "r2", agent: null };
    await tick();
    expect(screen.getByRole("heading", { name: "Other", level: 1 })).toBeTruthy();
    const other = screen.getByText(en.reports.unconfirmed).closest("section")!;
    expect(other.style.minHeight).toBe("");
  });

  it.each(["while they are read", "at once"])("needs a request that is made: %s", async (when) => {
    const fake = open();
    await show(fake, [report("a")]);
    if (when === "while they are read") {
      await again(fake);
      expect(kept()).toBe("420px");
    }
    // The room can not be asked for any more, and is still not confirmed.
    fake.push(["matters_snapshot", { unavailable: true }]);
    const { lobby, reads } = askSheets(fake.link.lobby!, () => `q${++asked}`);
    expect(reads).toEqual([]);
    fake.link = { ...fake.link, lobby };
    await tick();
    expect(screen.getByText(en.reports.unconfirmed)).toBeTruthy();
    expect(kept()).toBe("");
  });

  it("stays also for a panel alone; a paper that lost nothing keeps its own height", async () => {
    const fake = open("#/desk/r1", EVENTS, { ...SHEETS, panels: "v1" });
    const panel = {
      agent_id: "a",
      revision: 1,
      reported_at: at(1),
      title: "",
      text: "x",
      surface: {},
    };
    const shown = () => screen.queryAllByText(en.panels.only).length;
    await show(fake, [report("b")]);
    await again(fake);
    expect([kept(), shown()]).toEqual(["100px", 0]);
    sheet(fake, [report("b")], "r1", "m9", [panel]);
    await tick();
    expect([kept(), shown()]).toEqual(["", 1]);
    await again(fake, "m10");
    expect([kept(), shown()]).toEqual(["100px", 0]);
  });
});

describe("the two papers from the loss of the reports until they are back", () => {
  /** The paper with nothing in it holds a place too. */
  const heights = () =>
    [...document.querySelectorAll<HTMLElement>(".work > section.paper:not(.matter)")].map(
      ({ style }) => style.minHeight,
    );
  const still = () => document.querySelector(".work")!.classList.contains("still");
  let high = 420;
  const lose = async (fake: FakeApp) => {
    const lobby = withoutSheets(fake.link.lobby!);
    fake.link = { ...fake.link, phase: "waiting", lobby };
    await tick();
  };
  /** Live again, and the reports are asked for. */
  const back = async (fake: FakeApp) => {
    const { lobby } = askSheets(withoutSheets(fake.link.lobby!), () => `q${++asked}`);
    fake.link = { ...fake.link, phase: "live", lobby };
    await tick();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    high = 420;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      () => ({ height: high }) as DOMRect,
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("keep their heights without a limit while the connection is lost", async () => {
    const fake = open();
    await show(fake, [report("a"), report("b")]);
    expect([heights(), still()]).toEqual([["", ""], false]);
    await lose(fake);
    await vi.advanceTimersByTimeAsync(60_000);
    expect([heights(), still()]).toEqual([["420px", "420px"], true]);
    await back(fake);
    expect([heights(), still()]).toEqual([["420px", "420px"], true]);
    sheet(fake, [report("a"), report("b")]);
    await tick();
    expect([heights(), still()]).toEqual([["", ""], false]);
  });

  it("take one height and one time of five seconds, however often it is lost", async () => {
    const fake = open();
    await show(fake, [report("a"), report("b")]);
    await lose(fake);
    high = 100;
    await back(fake);
    await vi.advanceTimersByTimeAsync(3_000);
    await lose(fake);
    await vi.advanceTimersByTimeAsync(60_000);
    // Other elements for the same papers: the desk is gone for a moment.
    const before = [leadPaper(), othersPaper()];
    fake.push(["rooms_snapshot", { rooms: [], memberships: {} }]);
    await tick();
    expect(heights()).toEqual([]);
    fake.push(rooms());
    await lead(fake, "a");
    expect(leadPaper()).not.toBe(before[0]);
    expect(othersPaper()).not.toBe(before[1]);
    await back(fake);
    await vi.advanceTimersByTimeAsync(1_999);
    expect([heights(), still()]).toEqual([["420px", "420px"], true]);
    await vi.advanceTimersByTimeAsync(1);
    expect([heights(), still()]).toEqual([["", ""], false]);
    // That was it: only reports that are back can be lost again.
    await lose(fake);
    await back(fake);
    expect([heights(), still()]).toEqual([["", ""], false]);
    sheet(fake, [report("a")]);
    await tick();
    await lose(fake);
    expect([heights(), still()]).toEqual([["100px", "100px"], true]);
  });

  it("go at once when it is live again, if the time ran out as it was lost", async () => {
    const fake = open();
    await show(fake, [report("a"), report("b")]);
    await lose(fake);
    await back(fake);
    // Late timers: the time is over, but the loss is handled first.
    const now = performance.now();
    const clock = vi.spyOn(performance, "now").mockReturnValue(now + 5_100);
    await lose(fake);
    clock.mockRestore();
    await vi.advanceTimersByTimeAsync(60_000);
    expect([heights(), still()]).toEqual([["420px", "420px"], true]);
    await back(fake);
    await vi.advanceTimersByTimeAsync(0);
    expect([heights(), still()]).toEqual([["", ""], false]);
    // No new time starts before the reports are back.
    await lose(fake);
    expect([heights(), still()]).toEqual([["", ""], false]);
  });

  it("hold the place of a paper that only the reports of agents without a seat had", async () => {
    const fake = open("#/desk/r1", [...EVENTS, rooms({ a: "r1", b: "r2", w: "lobby" })]);
    await show(fake, [report("a"), report("b")]);
    const others = othersPaper();
    expect(within(others).getByText("reached by b")).toBeTruthy();
    await lose(fake);
    expect(heights()).toEqual(["420px", "420px"]);
    // The same element all the time: a new one would be used for the scroll position at once.
    const last = () => [...document.querySelectorAll(".work > section.paper")].at(-1);
    expect(last()).toBe(others);
    expect(others.childElementCount).toBe(0);
    await back(fake);
    expect(heights()).toEqual(["420px", "420px"]);
    sheet(fake, [report("a"), report("b")]);
    await tick();
    expect(heights()).toEqual(["", ""]);
    expect(othersPaper()).toBe(others);
    expect(within(others).getByText("reached by b")).toBeTruthy();
    await lose(fake);
    await back(fake);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(heights()).toEqual([""]);
    expect(others.isConnected).toBe(false);
  });

  it("have no kept height for the others while the person has their fold closed", async () => {
    const fake = open();
    const fold = () => fireEvent.click(screen.getByRole("button", { name: en.desk.others }));
    await show(fake, [report("a"), report("b")]);
    await lose(fake);
    await fold();
    expect([heights(), still()]).toEqual([["420px", ""], true]);
    await fold();
    expect([heights(), still()]).toEqual([["420px", "420px"], true]);
    await fold();
    await back(fake);
    expect([heights(), still()]).toEqual([["420px", ""], true]);
    sheet(fake, [report("a"), report("b")]);
    await tick();
    expect([heights(), still()]).toEqual([["", ""], false]);
  });

  it("hold the place of a paper with nothing in it also if its fold was closed", async () => {
    const fake = open("#/desk/r1", [...EVENTS, rooms({ a: "r1", b: "r2", w: "lobby" })]);
    await show(fake, [report("a"), report("b")]);
    await fireEvent.click(screen.getByRole("button", { name: en.desk.others }));
    expect(screen.queryByText("reached by b")).toBeNull();
    await lose(fake);
    expect(heights()).toEqual(["420px", "420px"]);
    await back(fake);
    expect(heights()).toEqual(["420px", "420px"]);
  });

  it("keep their heights also after an answer without rows", async () => {
    const fake = open();
    await show(fake, []);
    expect(screen.queryByText(en.reports.unconfirmed)).toBeNull();
    await lose(fake);
    expect([heights(), still()]).toEqual([["420px", "420px"], true]);
    await back(fake);
    expect([heights(), still()]).toEqual([["420px", "420px"], true]);
  });

  it("are over at another desk, and when the desk cannot be asked for", async () => {
    const fake = open();
    await show(fake, [report("a"), report("b")]);
    await lose(fake);
    const timers = vi.getTimerCount();
    fake.router.place = { desk: "r2", agent: null };
    await tick();
    expect(still()).toBe(false);
    fake.router.place = { desk: "r1", agent: null };
    await tick();
    expect([heights(), still()]).toEqual([["", ""], false]);
    await back(fake);
    sheet(fake, [report("a")]);
    await tick();
    await lose(fake);
    fake.push(["matters_snapshot", { unavailable: true }]);
    fake.link = { ...fake.link, phase: "live" };
    await tick();
    expect([heights(), still()]).toEqual([["", ""], false]);
    expect(vi.getTimerCount()).toBe(timers);
  });

  it("have none for a person without reports", async () => {
    const fake = open("#/desk/r1", EVENTS, { matters: "v1" });
    await lead(fake, "a");
    await lose(fake);
    expect([heights(), still()]).toEqual([["", ""], false]);
  });
});

describe("while the page is open", () => {
  it("changes a report, and loses all with the connection", async () => {
    const fake = open();
    await show(fake, [report("a")]);
    fake.push([
      "state_sheet_changed",
      { room_id: "r1", target: "m1", removed: [], row: report("a", { reached: "further" }) },
    ]);
    await tick();
    expect(within(leadPaper()).getByText("further")).toBeTruthy();
    fake.link = { ...fake.link, phase: "waiting" };
    await tick();
    expect(screen.queryByText("further")).toBeNull();
    expect(screen.queryByText(en.reports.unconfirmed)).toBeNull();
    fake.reconnected(EVENTS);
    await tick();
    expect(screen.queryByText("further")).toBeNull();
    expect(screen.getByText(en.reports.unconfirmed)).toBeTruthy();
  });

  it("shows nothing of the old matter after a new one", async () => {
    const fake = open();
    await show(fake, [report("a")]);
    fake.push(["matters_snapshot", { matters: [matter({ id: "m9" })] }]);
    const { lobby } = askSheets(fake.link.lobby!, () => `q${++asked}`);
    fake.link = { ...fake.link, lobby };
    await tick();
    expect(screen.queryByText("reached by a")).toBeNull();
    expect(screen.getByText(en.reports.unconfirmed)).toBeTruthy();
  });

  it("keeps the report beside the status line, also when all of the line is read", async () => {
    const status = line("IDLE", { truncated: true });
    const fake = open("#/desk/r1", [...EVENTS, lines({ a: status })]);
    fake.request.mockResolvedValue({
      kind: "done",
      reply: { entries: [{ seq: 1, updated_at: at(5), text: "the whole of it" }] },
    });
    await show(fake, [report("a", { next: "another step" })]);
    const toggle = screen.getByRole("button", { name: says("A") });
    await fireEvent.click(toggle);
    await fireEvent.click(screen.getByRole("button", { name: en.desk.readAll }));
    await settle();
    expect(screen.getByText("the whole of it")).toBeTruthy();
    await fireEvent.click(toggle);
    await fireEvent.click(toggle);
    expect(screen.queryByText("the whole of it")).toBeNull();
    expect(screen.getByRole("button", { name: en.desk.readAll })).toBeTruthy();
    expect(text(leadPaper())).toContain("Next: another step");
    expect(screen.getByText("reached by a")).toBeTruthy();
  });

  it("changes no row and no number of what waits", async () => {
    const agents = { a: wire("a"), b: permission("b", "p1"), w: wire("w") };
    const fake = open("#/desk/r1", [["snapshot", { agents }], ...EVENTS.slice(1)]);
    const waiting = () => [...document.querySelectorAll(".waits li")].map((row) => text(row));
    const before = waiting();
    expect(before).toHaveLength(1);
    await show(fake, [report("a", { reached: "WAITING: operator, I wait for the operator" })]);
    expect(waiting()).toEqual(before);
  });

  it("shows no report of the waiting room", async () => {
    const fake = open("#/");
    sheet(fake, [report("w")], "lobby", "none:room:lobby");
    await tick();
    expect(screen.queryByText("reached by w")).toBeNull();
  });

  it("shows texts as they were written, with nothing that is a link", async () => {
    const fake = open();
    const written = "<b>bold</b> [link](https://kaoiro.test) | a | b |\n**x** אבג";
    await show(fake, [report("a", { reached: written, next: written, course: course(1) })]);
    const shown = within(leadPaper()).getAllByText(written, {
      exact: false,
      normalizer: (raw) => raw,
    });
    // What was reached and the next step: nothing in either of them became an element.
    expect(shown.map((part) => [...part.children].map((child) => child.tagName))).toEqual([[], []]);
    expect(shown.map((part) => part.textContent!.includes(written))).toEqual([true, true]);
  });
});

describe("the course of the lead", () => {
  const look = () => courseList(leadPaper()).className;

  // A part is the width of the band without the lines, a pixel each, divided by the steps.
  it.each([
    [7, 769, "list"],
    [7, 775, "list"],
    // 109.96 pixels a part: a width that was rounded would make it 110.
    [7, 775.75, "list"],
    [7, 776, "band"],
    [7, 783, "band"],
    [1, 109, "list"],
    [1, 110, "band"],
  ])("with %i steps and a band of %s pixels is a %s", async (count, wide, expected) => {
    width = wide;
    const fake = open();
    await show(fake, [report("a", { course: course(count) })]);
    expect(look()).toContain(expected);
  });

  it("is a band from the start, before its size is told", async () => {
    const measured = vi
      .spyOn(HTMLOListElement.prototype, "getBoundingClientRect")
      .mockImplementation(() => ({ width }) as DOMRect);
    const fake = open();
    await lead(fake, "a");
    sheet(fake, [report("a", { course: course(7) })]);
    await tick();
    expect(look()).toContain("band");
    measured.mockRestore();
  });

  it("is a list on a narrow window, also where the parts are wide enough", async () => {
    changeMedia("max-width: 640px");
    const fake = open();
    await show(fake, [report("a", { course: course(2) })]);
    expect(look()).toContain("list");
  });

  it("changes with its own width", async () => {
    const fake = open();
    await show(fake, [report("a", { course: course(7) })]);
    expect(look()).toContain("band");
    await widen(500);
    expect(look()).toContain("list");
    await widen(900);
    expect(look()).toContain("band");
  });
});

describe("the last reports of a closed matter", () => {
  const closed = (id: string, more: Json = {}): Json =>
    matter({ id, title: `Closed ${id}`, closed_at: at(3), ...more });
  const rows: Json[] = [report("b", { display_name: "Bea" }), report("a", { display_name: "Ann" })];
  const done = (reply: Json): Outcome => ({ kind: "done", reply });
  const answer = (id: string, more: Json = {}): Outcome =>
    done({ target: id, room_id: "r1", rows, ...more });

  /** Lists these closed matters, and holds each reading until the test answers it. */
  function listed(fake: FakeApp, ...matters: Json[]) {
    const pending: { id: string; answer: (outcome: Outcome) => void }[] = [];
    fake.request.mockImplementation(async (event, payload) => {
      if (event === "list_matters") {
        const all = "after" in payload ? [] : matters;
        return done({ matters: all, next: "after" in payload ? null : "more" });
      }
      if (event === "read_closed_sheet") {
        const id = payload.matter_id as string;
        return new Promise<Outcome>((answer) => pending.push({ id, answer }));
      }
      return done({});
    });
    return pending;
  }
  const openList = async (name = en.matters.closedHere) => {
    await fireEvent.click(screen.getByRole("button", { name }));
    await settle();
  };
  const item = (id: string) =>
    screen.getByRole("heading", { name: `Closed ${id}` }).closest<HTMLElement>("li")!;
  const toggle = async (id: string, name = en.reports.last) => {
    await fireEvent.click(within(item(id)).getByRole("button", { name }));
    await tick();
  };
  const reply = async (held: { answer: (outcome: Outcome) => void }, outcome: Outcome) => {
    held.answer(outcome);
    await settle();
  };
  const reads = (fake: FakeApp) =>
    fake.request.mock.calls.filter(([event]) => event === "read_closed_sheet");

  async function desk(...matters: Json[]) {
    const fake = open();
    const pending = listed(fake, ...matters);
    await openList();
    return { fake, pending };
  }

  it("asks nothing before it is opened, and once for each opening", async () => {
    const { fake, pending } = await desk(closed("c1"));
    expect(reads(fake)).toEqual([]);
    await toggle("c1");
    expect(reads(fake)).toEqual([["read_closed_sheet", { matter_id: "c1" }]]);
    expect(within(item("c1")).getByText(en.reports.reading)).toBeTruthy();
    await reply(pending[0]!, answer("c1"));
    const names = within(item("c1")).getAllByRole("heading", { level: 5 }).map(text);
    expect(names).toEqual(["Ann", "Bea"]);
    expect(within(item("c1")).getAllByText(en.reports.unchecked)).toHaveLength(1);
    expect(within(item("c1")).queryByText(en.reports.left)).toBeNull();
  });

  it.each([
    ["there are none", answer("c1", { rows: [] }), en.reports.none],
    ["they cannot be read", { kind: "refused", reason: "forbidden" } as Outcome, en.reports.failed],
  ])("says that %s", async (_, outcome, words) => {
    const { pending } = await desk(closed("c1"));
    await toggle("c1");
    await reply(pending[0]!, outcome);
    expect(within(item("c1")).getByText(words)).toBeTruthy();
    expect(within(item("c1")).queryByText(en.reports.unchecked)).toBeNull();
  });

  it("starts no new connection when it fails", async () => {
    const { fake, pending } = await desk(closed("c1"));
    await toggle("c1");
    await reply(pending[0]!, { kind: "unconfirmed" });
    expect(fake.reconnect).not.toHaveBeenCalled();
  });

  it("takes only the answer of the opening that is on the page", async () => {
    const { pending } = await desk(closed("c1"));
    await toggle("c1");
    await toggle("c1", en.reports.close);
    await toggle("c1");
    await reply(pending[0]!, { kind: "refused", reason: "x" });
    expect(within(item("c1")).getByText(en.reports.reading)).toBeTruthy();
    await reply(pending[1]!, answer("c1"));
    expect(within(item("c1")).getByText("reached by a")).toBeTruthy();
    await toggle("c1", en.reports.close);
    expect(within(item("c1")).queryByText("reached by a")).toBeNull();
    await toggle("c1");
    await reply(pending[0]!, answer("c1"));
    expect(within(item("c1")).getByText(en.reports.reading)).toBeTruthy();
  });

  it("ends a reading with the list, the connection and the offer of sheets", async () => {
    for (const end of [
      // Another matter is closed, so the list starts again.
      async (fake: FakeApp) => fake.push(["matters_snapshot", { matters: [] }]),
      async (fake: FakeApp) => void (fake.link = { ...fake.link, phase: "waiting" }),
      async (fake: FakeApp) => void (fake.link = { ...fake.link, capabilities: { matters: "v1" } }),
    ]) {
      const { fake, pending } = await desk(closed("c1"));
      await toggle("c1");
      await end(fake);
      await tick();
      await reply(pending[0]!, answer("c1"));
      expect(screen.queryByText("reached by a")).toBeNull();
      expect(screen.queryByText(en.reports.reading)).toBeNull();
      cleanup();
    }
  });

  it("keeps an open part when more matters are shown, and can have two", async () => {
    const { fake, pending } = await desk(closed("c1"), closed("c2"));
    await toggle("c1");
    await toggle("c2");
    await fireEvent.click(screen.getByRole("button", { name: en.matters.more }));
    await settle();
    expect(reads(fake)).toHaveLength(2);
    await reply(pending[1]!, answer("c2"));
    expect(within(item("c1")).getByText(en.reports.reading)).toBeTruthy();
    expect(within(item("c2")).getByText("reached by a")).toBeTruthy();
  });

  it("reads a matter of a deleted room in the list of all", async () => {
    const fake = open("#/");
    const pending = listed(fake, closed("c1", { room_id: "gone", room_name: "Gone" }));
    await openList(en.matters.closedAll);
    await toggle("c1");
    await reply(pending[0]!, done({ target: "c1", room_id: "gone", rows }));
    expect(within(item("c1")).getByText("reached by a")).toBeTruthy();
  });

  it("takes all reports away when the connection ends", async () => {
    const { fake, pending } = await desk(closed("c1"), closed("c2"));
    await show(fake, [report("a")]);
    await toggle("c1");
    await reply(pending[0]!, answer("c1", { rows: [report("z")] }));
    await toggle("c2");
    fake.link = { ...fake.link, phase: "waiting" };
    await tick();
    expect(screen.queryByText("reached by a")).toBeNull();
    expect(screen.queryByText("reached by z")).toBeNull();
    expect(screen.queryByText(en.reports.reading)).toBeNull();
  });
});

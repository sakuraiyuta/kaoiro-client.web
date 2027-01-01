import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { ja } from "../src/i18n/ja";
import { askSheets, withoutSheets } from "../src/protocol/sheets";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { at, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";

const t = en.allReports;
beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

const CAPABILITIES = { matters: "v1", state_sheet: "v1", panels: "v1" };
const LEADS: Json = { r1: "b", r2: null, r3: "gone", lobby: null };
const rooms = (more: Json = {}, leads: Json = LEADS, ids = ["r1", "r2", "r3"]) =>
  [
    "rooms_snapshot",
    {
      rooms: [
        { id: "lobby", name: null, representative_agent_id: leads.lobby },
        ...ids.map((id) => ({
          id,
          name: `Desk ${id}`,
          representative_agent_id: leads[id],
        })),
      ],
      memberships: { a: "r1", b: "r1", c: "r2", d: "r3", w: "lobby", ...more },
    },
  ] as [string, unknown];
const matter = (id: string, room: string, title: string): Json => ({
  id,
  room_id: room,
  room_name: "x",
  title,
  goal: null,
  opened_at: at(1),
  closed_at: null,
});
const matters = (...rows: Json[]): [string, unknown] => ["matters_snapshot", { matters: rows }];
const EVENTS: Events = [
  [
    "snapshot",
    { agents: Object.fromEntries(["a", "b", "c", "d", "w"].map((id) => [id, wire(id)])) },
  ],
  ["directory", { entries: {} }],
  rooms(),
  matters(matter("m1", "r1", "Ship it")),
];

const report = (agentId: string, more: Json = {}): Json => ({
  agent_id: agentId,
  display_name: agentId.toUpperCase(),
  reported_at: at(2),
  revision: 1,
  reached: `reached by ${agentId}`,
  course: [],
  ...more,
});
const panel = (agentId: string): Json => ({
  agent_id: agentId,
  reported_at: at(2),
  revision: 1,
  title: "Plan",
  text: `panel of ${agentId}`,
  surface: null,
});

let count = 0;
/** What the connection does by itself: it asks for the sheets that are missing. */
function ask(fake: FakeApp): void {
  const { lobby } = askSheets(fake.link.lobby!, () => `q${(count += 1)}`);
  fake.link = { ...fake.link, lobby };
}
function answer(fake: FakeApp, room: string, rows: Json[], panels: unknown = []): void {
  ask(fake);
  const { requestId, matterId } = fake.link.lobby!.sheets.rooms.get(room)!;
  const target = matterId ?? `none:room:${room}`;
  fake.push([
    "state_sheet_snapshot",
    { room_id: room, request_id: requestId, target, rows, panels },
  ]);
}
const refuse = (fake: FakeApp, room: string) => {
  ask(fake);
  const { requestId } = fake.link.lobby!.sheets.rooms.get(room)!;
  const payload = { room_id: room, request_id: requestId, unavailable: true };
  fake.push(["state_sheet_snapshot", payload]);
};
const ALL = ["r1", "r2", "r3", "lobby"];

const button = () => screen.queryByRole<HTMLButtonElement>("button", { name: t.title });
const dialog = () => screen.getByRole("dialog");
const text = (root: Element = dialog()) => root.textContent!.replace(/\s+/g, " ").trim();
const desks = () =>
  within(dialog())
    .queryAllByRole("heading", { level: 3 })
    .map((heading) => text(heading));
const desk = (name: string) =>
  within(dialog()).getByRole("heading", { name, level: 3 }).closest("section")!;
const people = (name: string) =>
  within(desk(name))
    .queryAllByRole("heading", { level: 4 })
    .map((heading) => text(heading));

async function open(
  prepare: (fake: FakeApp) => void = () => {},
  events = EVENTS,
  capabilities: Record<string, string> = CAPABILITIES,
) {
  const fake = new FakeApp("", events, capabilities);
  ask(fake);
  prepare(fake);
  render(Root, { app: fake.app });
  await fireEvent.click(button()!);
  return fake;
}

describe("the reports of all desks", () => {
  it("are under their desks, the lead first, then by name, and the waiting room last", async () => {
    await open((fake) => {
      answer(fake, "r1", [report("a"), report("b", { next: "more" })]);
      answer(fake, "r2", [report("c")]);
      answer(fake, "r3", []);
      answer(fake, "lobby", [report("w")]);
    });
    expect(desks()).toEqual(["Desk r1", "Desk r2", "Desk r3", en.desks.waitingRoom]);
    expect(people("Desk r1")).toEqual([`B · ${en.desk.lead}`, "A"]);
    expect(people("Desk r2")).toEqual(["C"]);
    expect(text(desk("Desk r1"))).toContain("Ship it");
    expect(text(desk("Desk r1"))).toContain(`${en.desk.next} more`);
    expect(text(desk("Desk r2"))).toContain(t.noMatter);
    expect(text(desk("Desk r3"))).toContain(t.none);
    expect(text(desk(en.desks.waitingRoom))).toContain("reached by w");
    expect(text()).toContain(en.explanation.source);
    expect(within(dialog()).getAllByText(en.explanation.source, { exact: true })).toHaveLength(1);
  });

  it("follow the order of the page", async () => {
    const fake = new FakeApp("", [...EVENTS, rooms({}, LEADS, ["r3", "r1", "r2"])], CAPABILITIES);
    fake.orders.desks = "name";
    ask(fake);
    for (const id of ALL) answer(fake, id, []);
    render(Root, { app: fake.app });
    await fireEvent.click(button()!);
    expect(desks()).toEqual(["Desk r1", "Desk r2", "Desk r3", en.desks.waitingRoom]);
    fake.orders.desks = "waiting";
    await tick();
    expect(desks()).toEqual(["Desk r3", "Desk r1", "Desk r2", en.desks.waitingRoom]);
  });

  it("mark who left, and call nobody the lead who is not there", async () => {
    await open((fake) => {
      for (const id of ["r1", "r2", "lobby"]) answer(fake, id, []);
      answer(fake, "r3", [report("gone"), report("c"), report("d")]);
    });
    expect(people("Desk r3")).toEqual(["C", "D", "GONE"]);
    const marked = [...desk("Desk r3").querySelectorAll("li")].map((row) =>
      text(row).includes(en.reports.left),
    );
    expect(marked).toEqual([true, false, true]);
  });

  it("have a desk with its lead silent, and a panel without a report", async () => {
    await open((fake) => {
      answer(fake, "r1", [report("a")]);
      answer(fake, "r2", [], [panel("c")]);
      for (const id of ["r3", "lobby"]) answer(fake, id, []);
    });
    expect(people("Desk r1")).toEqual(["A"]);
    expect(people("Desk r2")).toEqual(["C"]);
    expect(text(desk("Desk r2"))).toContain("panel of c");
    expect(text(desk("Desk r2"))).not.toContain(t.none);
  });

  it("are there from a server without panels, and nothing is said about panels", async () => {
    const prepare = (fake: FakeApp) => {
      answer(fake, "r1", [report("a")], [panel("a")]);
      answer(fake, "r2", [report("c")], null);
    };
    await open(prepare, EVENTS, { matters: "v1", state_sheet: "v1" });
    expect(text(desk("Desk r1"))).toContain("reached by a");
    expect(text(desk("Desk r2"))).toContain("reached by c");
    expect(text()).not.toContain("panel of a");
    expect(text()).not.toContain(en.panels.failed);
  });

  it("say for each desk what is not there", async () => {
    await open((fake) => {
      answer(fake, "r1", [report("a")], null);
      refuse(fake, "r2");
      answer(fake, "lobby", []);
    });
    expect(text(desk("Desk r1"))).toContain(en.panels.failed);
    expect(text(desk("Desk r1"))).toContain("reached by a");
    expect(text(desk("Desk r2"))).toContain(en.reports.unavailable);
    expect(text(desk("Desk r3"))).toContain(en.reports.unconfirmed);
    for (const name of ["Desk r1", "Desk r2", "Desk r3"]) {
      expect(text(desk(name))).not.toContain(t.none);
    }
    expect(text(desk(en.desks.waitingRoom))).toContain(t.none);
  });

  it("say once what holds for all", async () => {
    const fake = await open();
    expect(desks()).toEqual([]);
    expect(within(dialog()).getByRole("status").textContent).toBe(en.reports.unconfirmed);
    fake.push(["state_sheet_snapshot", { unavailable: true }]);
    await tick();
    expect(desks()).toEqual([]);
    expect(within(dialog()).getByRole("status").textContent).toBe(en.reports.unavailable);
  });

  it("say it at the desk when only the first ones are not there", async () => {
    await open((fake) => answer(fake, "lobby", [report("w")]));
    expect(within(dialog()).getByRole("status").textContent).toBe("");
    expect(text(desk("Desk r1"))).toContain(en.reports.unconfirmed);
    expect(text(desk(en.desks.waitingRoom))).toContain("reached by w");
  });

  it("say that they are not confirmed without a list of desks", async () => {
    const [agents, directory] = EVENTS;
    await open(() => {}, [agents!, directory!]);
    expect(within(dialog()).getByRole("status").textContent).toBe(en.reports.unconfirmed);
  });

  it("do not say that there is no matter when that is not known", async () => {
    const fake = await open((fake) => {
      for (const id of ALL) answer(fake, id, []);
    });
    fake.push(["matters_snapshot", { matters: [matter("m1", "r1", "Ship it"), { id: 7 }] }]);
    answer(fake, "r1", []);
    await tick();
    expect(text(desk("Desk r1"))).toContain("Ship it");
    expect(text(desk("Desk r2"))).not.toContain(t.noMatter);
  });

  it("follow what arrives, and ask for nothing", async () => {
    const fake = await open((fake) => {
      for (const id of ALL) answer(fake, id, id === "r1" ? [report("a"), report("b")] : []);
    });
    const change = (more: Json): [string, unknown] => [
      "state_sheet_changed",
      { room_id: "r1", target: "m1", removed: [], row: report("a", { revision: 2, ...more }) },
    ];
    fake.push(change({ reached: "further", reported_at: at(50) }));
    await tick();
    expect(people("Desk r1")).toEqual([`B · ${en.desk.lead}`, "A"]);
    expect(text()).toContain("further");
    expect(text()).not.toContain("reached by a");
    fake.push(["panel_changed", { room_id: "r1", target: "m1", removed: [], row: panel("a") }]);
    await tick();
    expect(text(desk("Desk r1"))).toContain("panel of a");
    fake.push(matters(matter("m1", "r1", "Another title")));
    await tick();
    expect(text(desk("Desk r1"))).toContain("Another title");
    fake.push(rooms({ c: "lobby" }, LEADS, ["r1", "r3"]));
    await tick();
    expect(desks()).toEqual(["Desk r1", "Desk r3", en.desks.waitingRoom]);
    expect(fake.request).not.toHaveBeenCalled();
  });

  it("go with the connection and come back, while the window stays", async () => {
    const fake = await open((fake) => {
      for (const id of ALL) answer(fake, id, [report("a")]);
    });
    const lobby = withoutSheets(fake.link.lobby!);
    fake.link = { ...fake.link, phase: "waiting", lobby };
    await tick();
    expect(text()).toContain(en.connection.waiting);
    expect(text()).not.toContain("reached by a");
    expect(button()!.disabled).toBe(true);
    fake.link = { ...fake.link, phase: "live" };
    for (const id of ALL) answer(fake, id, [report("a")]);
    await tick();
    expect(text()).not.toContain(en.connection.waiting);
    expect(desks()).toHaveLength(4);
  });

  it("close when the role goes, and with a connection that has no sheets", async () => {
    const role = await open();
    role.operator = false;
    await tick();
    expect(screen.queryByRole("dialog")).toBeNull();
    cleanup();
    const older = await open();
    older.link = { ...older.link, capabilities: { matters: "v1" } };
    await tick();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(button()).toBeNull();
  });

  it("are offered to an operator only, with sheets", () => {
    for (const [operator, capabilities, there] of [
      [true, CAPABILITIES, true],
      [false, CAPABILITIES, false],
      [true, { matters: "v1" }, false],
      [true, { state_sheet: "v1" }, false],
    ] as const) {
      const fake = new FakeApp("", EVENTS, capabilities);
      fake.operator = operator;
      render(Root, { app: fake.app });
      expect(button() !== null).toBe(there);
      cleanup();
    }
  });

  it("show the text as it was written, and only lead to the desks", async () => {
    const reached = "<b>bold</b> **stars** https://example.org";
    await open((fake) => {
      for (const id of ALL) answer(fake, id, [report("a", { reached })]);
    });
    expect(text(desk("Desk r1"))).toContain(reached);
    expect(within(dialog()).queryByText("bold")).toBeNull();
    expect(within(dialog()).queryByText("stars")).toBeNull();
    const links = within(dialog()).getAllByRole("link");
    expect(links.map((link) => [text(link), link.getAttribute("href")])).toEqual([
      ["Desk r1", "#/desk/r1"],
      ["Desk r2", "#/desk/r2"],
      ["Desk r3", "#/desk/r3"],
    ]);
    expect(within(dialog()).queryByRole("button", { name: en.reports.reply })).toBeNull();
  });

  it("are in Japanese too, and close by the button", async () => {
    i18n.locale = "ja";
    const fake = new FakeApp("", EVENTS, CAPABILITIES);
    ask(fake);
    render(Root, { app: fake.app });
    await fireEvent.click(screen.getByRole("button", { name: ja.allReports.title }));
    expect(within(dialog()).getByRole("heading", { level: 2 }).textContent).toBe(
      ja.allReports.title,
    );
    await fireEvent.click(within(dialog()).getByRole("button", { name: ja.agent.close }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

// Where things are on the pages, and what stays with a page; see docs/specs/places.md.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { ja } from "../src/i18n/ja";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { at, permission, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";
import { changeMedia, matching } from "./setup";

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  matching.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

const HOST: Json = {
  host_id: "pc",
  personas: [{ id: "ao", name: "Ao", sprite_set: "ao" }],
  cwd_allowlist: ["/work/a"],
  capabilities: ["claude-code"],
  engines: [{ id: "claude-code", models: [] }],
};
const AGENTS: [string, unknown] = [
  "snapshot",
  { agents: { "pc.a": wire("pc.a"), "pc.w": wire("pc.w") } },
];
const ROOMS: [string, unknown] = [
  "rooms_snapshot",
  {
    rooms: [
      { id: "lobby", name: null },
      { id: "r1", name: "Team" },
      { id: "r2", name: "Other" },
    ],
    memberships: { "pc.a": "r1", "pc.w": "lobby" },
  },
];
const EVENTS: Events = [AGENTS, ROOMS, ["hosts", { hosts: { pc: HOST } }]];

function open(hash: string, events: Events = EVENTS, capabilities: Json = {}) {
  const fake = new FakeApp(hash, events, capabilities);
  render(Root, { app: fake.app });
  return fake;
}

const matters = (...rows: Json[]): [string, unknown] => ["matters_snapshot", { matters: rows }];
const LEFT_OVER: Json = {
  id: "m2",
  room_id: "zz",
  room_name: "Old",
  title: "Left over",
  goal: null,
  opened_at: at(1),
  closed_at: null,
};
const WAITING: [string, unknown] = ["envelope", permission("pc.a", "p1")];
const columns = () => (document.querySelector(".home")!.classList.contains("first") ? 2 : 1);
const row = (name: string) => screen.getByRole("group", { name: en.desks.actionsFor(name) });
const offered = (root: HTMLElement = document.body) =>
  [
    en.roomActions.rename,
    en.roomActions.remove,
    en.launch.open,
    en.copy.open,
    en.deskReset.open,
    en.deskReset.openLobby,
    en.roomActions.create,
  ].filter((name) => within(root).queryByRole("button", { name }) !== null);

const button = (name: string, root: HTMLElement = document.body) =>
  within(root).getByRole<HTMLButtonElement>("button", { name });
const dialog = () => screen.getByRole("dialog");
/** A person gives a button the focus when they press it. */
async function press(name: string) {
  const pressed = button(name);
  pressed.focus();
  await fireEvent.click(pressed);
  return pressed;
}
const focused = () => new Promise((resolve) => setTimeout(resolve)).then(tick);

describe("the dialogs of the controls", () => {
  it("keeps the start of the lobby and what was typed, without the list of desks", async () => {
    const fake = open("#/");
    await press(en.launch.open);
    const name = () => within(dialog()).getByLabelText<HTMLInputElement>(en.launch.name);
    await fireEvent.input(name(), { target: { value: "Half typed" } });
    fake.reconnected([AGENTS]);
    await tick();
    expect(screen.queryByRole("button", { name: en.launch.open })).toBeNull();
    expect(name().value).toBe("Half typed");
    fake.push(ROOMS, EVENTS[2]!);
    await tick();
    expect(name().value).toBe("Half typed");
  });

  it("focuses the button that does the same, after the pressed one was replaced", async () => {
    for (const [hash, label] of [
      ["#/", en.roomActions.create],
      ["#/desk/r1", en.roomActions.rename],
      ["#/desk/r1", en.roomActions.remove],
      ["#/desk/r1", en.launch.open],
      ["#/desk/r1", en.copy.open],
    ] as const) {
      const fake = open(hash);
      const pressed = await press(label);
      fake.reconnected([AGENTS]);
      await tick();
      fake.push(ROOMS, EVENTS[2]!);
      await tick();
      expect(pressed.isConnected, label).toBe(false);
      await fireEvent.click(button(en.matters.cancel, dialog()));
      await focused();
      expect(document.activeElement, label).toBe(button(label));
      cleanup();
    }
  });

  it("goes to the heading when the button is not offered any more", async () => {
    const fake = open("#/desk/r1");
    await press(en.copy.open);
    // Nobody is left at the desk, so there is no team to copy.
    fake.push(["rooms_snapshot", { ...(ROOMS[1] as Json), memberships: { "pc.w": "lobby" } }]);
    await tick();
    expect(screen.queryByRole("button", { name: en.copy.open })).toBeNull();
    await fireEvent.click(button(en.matters.cancel, dialog()));
    await focused();
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: "Team" }));
  });

  it("drops the copy with the role and does not begin it again", async () => {
    const fake = open("#/desk/r1");
    await press(en.copy.open);
    fake.operator = false;
    await tick();
    expect(screen.queryByRole("dialog")).toBeNull();
    fake.operator = true;
    await tick();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("the columns of the list of desks", () => {
  const link = () => screen.getByRole("button", { name: en.matters.closedAll });

  it("are one with nothing that waits and no open matter, and two with either", () => {
    for (const [events, expected] of [
      [[...EVENTS, matters()], 1],
      [[...EVENTS, matters(), WAITING], 2],
      [[...EVENTS, matters(LEFT_OVER)], 2],
    ] as const) {
      open("#/", events, { matters: "v1" });
      expect(columns()).toBe(expected);
      // The link stays, at the end of what the page reads.
      const main = document.querySelector("main")!;
      expect(main.textContent!.trimEnd().endsWith(en.matters.closedAll)).toBe(true);
      expect(link()).toBeTruthy();
      cleanup();
    }
  });

  it("keeps the dialog and the focus when their number changes", async () => {
    const fake = open("#/", [...EVENTS, matters()], { matters: "v1" });
    await press(en.roomActions.create);
    const name = () => within(dialog()).getByLabelText<HTMLInputElement>(en.roomActions.nameLabel);
    await fireEvent.input(name(), { target: { value: "Blue" } });
    name().focus();
    for (const next of [WAITING, ["envelope", wire("pc.a")] as [string, unknown]]) {
      fake.push(next);
      await tick();
      expect(name().value).toBe("Blue");
      expect(document.activeElement).toBe(name());
    }
    expect(columns()).toBe(1);
  });
});

describe("a desk and the lobby in a wide window", () => {
  it("has the empty seat after the last one and the rest in the last row", () => {
    open("#/desk/r1");
    const seats = document.querySelector(".seats")!;
    expect(seats.lastElementChild).toBe(button(en.launch.open));
    expect(offered(row("Team"))).toEqual([en.roomActions.remove, en.copy.open, en.deskReset.open]);
    // What ends something stands apart at the end, behind the copy of the team.
    const names = within(row("Team"))
      .getAllByRole("button")
      .map((b) => b.textContent!.trim());
    expect(names).toEqual([en.copy.open, en.deskReset.open, en.roomActions.remove]);
    expect(document.querySelector(".head")!.textContent).toContain(en.roomActions.rename);
    cleanup();
    open("#/");
    const lobby = en.desks.waitingRoom;
    expect(document.querySelector(".row")!.lastElementChild).toBe(button(en.launch.open));
    expect(offered(row(lobby))).toEqual([en.deskReset.openLobby]);
  });

  it("offers a viewer none of them", () => {
    for (const hash of ["#/desk/r1", "#/"]) {
      const fake = new FakeApp(hash, EVENTS, {});
      fake.operator = false;
      render(Root, { app: fake.app });
      expect(offered()).toEqual([]);
      for (const name of ["Team", en.desks.waitingRoom]) {
        expect(screen.queryByText(en.desks.actionsFor(name)), name).toBeNull();
      }
      cleanup();
    }
  });

  it("has no last row on a desk that no list names", async () => {
    const fake = open("#/desk/r1");
    fake.reconnected([AGENTS]);
    await tick();
    expect(screen.queryByRole("group", { name: en.desks.actionsFor("r1") })).toBeNull();
  });
});

const NARROW = "max-width: 640px";
const wide = async () => {
  changeMedia();
  await tick();
};
const narrow = async () => {
  changeMedia(NARROW);
  await tick();
};
const opener = (name: string) => screen.queryByRole<HTMLButtonElement>("button", { name });
const isShut = (name: string) => opener(name)!.getAttribute("aria-expanded") === "false";
const body = (name: string) =>
  document.getElementById(opener(name)!.getAttribute("aria-controls")!)!;
const unfold = (name: string) => fireEvent.click(opener(name)!);
/** What a fold holds, in the order of the Tab key: the names of its buttons and choices. */
const held = (name: string) =>
  [...body(name).querySelectorAll<HTMLElement>("button, select")].map((control) =>
    control.tagName === "SELECT"
      ? control.closest("label")!.querySelector("span")!.textContent
      : control.textContent!.trim(),
  );
const AWAY: Events = [
  [
    "snapshot",
    {
      agents: {
        "pc.a": wire("pc.a"),
        "pc.w": wire("pc.w"),
        "pc.d": wire("pc.d", { state: "disconnected" }),
      },
    },
  ],
  ["rooms_snapshot", { ...(ROOMS[1] as Json), memberships: { "pc.a": "r1", "pc.d": "r1" } }],
  EVENTS[2]!,
];

describe("the actions under a name plate", () => {
  const restore = en.launch.restoreNamed("PC.D");
  const remove = en.change.removeNamed("PC.D");
  const seat = (id: string) => document.querySelector<HTMLAnchorElement>(`a[title="${id}"]`)!;

  it("puts the pair outside the link only on known offline seats for the operator", async () => {
    for (const [hash, room] of [
      ["#/desk/r1", "r1"],
      ["#/", "lobby"],
    ] as const) {
      const rooms = { ...(ROOMS[1] as Json), memberships: { "pc.d": room, "pc.a": room } };
      const fake = open(hash, [AWAY[0]!, ["rooms_snapshot", rooms], EVENTS[2]!]);
      const plate = seat("pc.d");
      const pair = plate.nextElementSibling!;
      expect([...pair.querySelectorAll("button")]).toEqual([button(restore), button(remove)]);
      expect([button(restore), button(remove)].map((b) => b.textContent!.trim())).toEqual([
        en.launch.restore,
        en.change.remove,
      ]);
      expect(plate.querySelector("button")).toBeNull();
      expect(seat("pc.a").nextElementSibling).toBeNull();
      fake.operator = false;
      await tick();
      expect(plate.nextElementSibling).toBeNull();
      expect(opener(restore)).toBeNull();
      expect(opener(remove)).toBeNull();
      cleanup();
    }
    open("#/", [AWAY[0]!, EVENTS[2]!]);
    expect(seat("pc.d").nextElementSibling).toBeNull();
    expect(opener(restore)).toBeNull();
    expect(opener(remove)).toBeNull();
  });

  it("does not follow the link that moves under a repeated press of Restore", async () => {
    const fake = open("#/desk/r1", AWAY);
    const point = { clientX: 340, clientY: 399, bubbles: true, cancelable: true };
    const click = (detail: number, init: MouseEventInit = {}, at = 100) => {
      const event = new MouseEvent("click", { ...point, detail, ...init });
      Object.defineProperty(event, "timeStamp", { value: at });
      return event;
    };
    const link = seat("pc.d");
    expect(link.getAttribute("href")).toBe("#/desk/r1/agent/pc.d");
    expect(link.dispatchEvent(click(1))).toBe(true);
    expect(link.dispatchEvent(click(2))).toBe(false);
    await fireEvent(button(restore), click(1, {}, 0));
    expect(link.dispatchEvent(click(1))).toBe(false);
    expect(link.dispatchEvent(click(1, {}, 499))).toBe(false);
    expect(link.dispatchEvent(click(0))).toBe(true);
    expect(link.dispatchEvent(click(1, { ctrlKey: true }))).toBe(true);
    expect(link.dispatchEvent(click(1, { clientX: 346 }))).toBe(false);
    expect(link.dispatchEvent(click(1, { clientY: 405 }))).toBe(false);
    expect(seat("pc.a").dispatchEvent(click(1))).toBe(true);
    expect(link.dispatchEvent(click(1, {}, 500))).toBe(true);
    expect(fake.request.mock.calls.filter(([event]) => event === "restore")).toEqual([
      ["restore", { agent_id: "pc.d" }],
    ]);
  });

  it("keeps focus on resize and after Cancel, then falls back when the pair goes", async () => {
    const fake = open("#/desk/r1", AWAY);
    for (const label of [restore, remove]) {
      const control = button(label);
      control.focus();
      for (const resize of [narrow, wide]) {
        await resize();
        await focused();
        expect(document.activeElement).toBe(control);
      }
    }
    await press(remove);
    await fireEvent.click(button(en.matters.cancel, dialog()));
    await focused();
    expect(document.activeElement).toBe(button(remove));
    await press(remove);
    fake.push(["envelope", wire("pc.d")]);
    await focused();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: "Team" }));
  });

  it("moves the focused button with its id when two seats trade places", async () => {
    const fake = open("#/desk/r1", AWAY);
    const other = (display_name: string) => wire("pc.a", { state: "disconnected", display_name });
    fake.push(["envelope", other("A")]);
    await tick();
    const first = () => document.querySelector(".seats a")!.getAttribute("title");
    expect(first()).toBe("pc.a");
    const control = button(restore);
    control.focus();
    await fireEvent.pointerDown(control);
    fake.push(["envelope", other("Z")]);
    await focused();
    expect(first()).toBe("pc.d");
    expect(button(restore)).toBe(control);
    expect(document.activeElement).toBe(control);
    await fireEvent.pointerUp(button(en.launch.restoreNamed("Z")));
    expect(fake.request.mock.calls.filter(([event]) => event === "restore")).toEqual([]);
    expect(screen.queryByRole("dialog")).toBeNull();
    fake.push(["envelope", other("PC.D")]);
    await focused();
    await fireEvent.click(control);
    expect(fake.request).toHaveBeenCalledWith("restore", { agent_id: "pc.d" });
  });
});

describe("the folds of a narrow window", () => {
  beforeEach(() => matching.add(NARROW));

  it("are closed at first and have the controls of their place, for an operator", () => {
    open("#/desk/r1", AWAY);
    expect(isShut(en.desks.deskFold)).toBe(true);
    expect(body(en.desks.deskFold).hidden).toBe(true);
    // Nothing that is folded stands outside.
    expect(document.querySelector(".seats")!.textContent).not.toContain(en.launch.open);
    expect(screen.queryByRole("button", { name: en.roomActions.rename })).toBeNull();
    expect(held(en.desks.deskFold)).toEqual([
      en.roomActions.rename,
      en.launch.open,
      en.copy.open,
      en.orders.agents,
      en.deskReset.open,
      en.roomActions.remove,
    ]);
    expect(body(en.desks.deskFold).querySelector(".ends p")!.textContent).toBe("Team");
    expect(opener(en.desks.absent(1))).toBeNull();
    expect(button(en.launch.restoreNamed("PC.D")).closest(".seats")).toBeTruthy();
    expect(button(en.change.removeNamed("PC.D")).closest(".seats")).toBeTruthy();
    cleanup();
    open("#/");
    expect(held(en.desks.listFold)).toEqual([
      en.roomActions.create,
      en.agentConversations.title,
      en.orders.desks,
      en.orders.agents,
      en.deskReset.openAll,
    ]);
    expect(held(en.desks.lobbyFold)).toEqual([en.launch.open, en.deskReset.openLobby]);
    expect(body(en.desks.lobbyFold).querySelector(".ends p")!.textContent).toBe(
      en.desks.waitingRoom,
    );
  });

  it("show a viewer only the orders, and no button where there is nothing", () => {
    for (const [hash, fold, expected] of [
      ["#/desk/r1", en.desks.deskFold, [en.orders.agents]],
      ["#/", en.desks.listFold, [en.orders.desks, en.orders.agents]],
    ] as const) {
      const fake = new FakeApp(hash, AWAY, {});
      fake.operator = false;
      render(Root, { app: fake.app });
      expect(held(fold)).toEqual(expected);
      expect(opener(en.desks.lobbyFold)).toBeNull();
      expect(opener(en.desks.absent(1))).toBeNull();
      cleanup();
    }
  });

  it("open below their line and are followed by their controls", async () => {
    open("#/desk/r1");
    const button = opener(en.desks.deskFold)!;
    await unfold(en.desks.deskFold);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(body(en.desks.deskFold).hidden).toBe(false);
    expect(button.closest(".line")!.nextElementSibling).toBe(body(en.desks.deskFold));
    await unfold(en.desks.deskFold);
    expect(body(en.desks.deskFold).hidden).toBe(true);
  });

  it("keeps the desk fold and unfinished rename across a conversation", async () => {
    const fake = open("#/desk/r1");
    await unfold(en.desks.deskFold);
    await press(en.roomActions.rename);
    await type(en.roomActions.nameLabel, "Half typed");
    fake.router.place = { desk: "r1", agent: "pc.a" };
    await tick();
    expect(body(en.desks.deskFold).hidden).toBe(false);
    expect(screen.getAllByRole("dialog")).toHaveLength(2);
    fake.router.place = { desk: "r1", agent: null };
    await tick();
    expect(isShut(en.desks.deskFold)).toBe(false);
    expect(field(en.roomActions.nameLabel).value).toBe("Half typed");
  });

  it("keep their state while the page is open, and not on the next desk", async () => {
    const fake = open("#/desk/r1");
    await unfold(en.desks.deskFold);
    fake.push(["envelope", wire("pc.a", { state: "thinking" })]);
    await tick();
    expect(isShut(en.desks.deskFold)).toBe(false);
    fake.reconnected([AGENTS]);
    await tick();
    expect(opener(en.desks.deskFold)).toBeNull();
    fake.push(ROOMS, EVENTS[2]!);
    await tick();
    expect(isShut(en.desks.deskFold)).toBe(false);
    await wide();
    expect(opener(en.desks.deskFold)).toBeNull();
    await narrow();
    expect(isShut(en.desks.deskFold)).toBe(false);
    fake.router = { ...fake.router, place: { desk: "r2", agent: null } };
    await tick();
    expect(isShut(en.desks.deskFold)).toBe(true);
  });
});

describe("the focus when the width changes", () => {
  const order = () => screen.getByRole("combobox", { name: en.orders.agents });

  it("finds every control of a desk on the other side, also in its fold", async () => {
    for (const [name, find, fold] of [
      [en.roomActions.rename, () => button(en.roomActions.rename), en.desks.deskFold],
      [en.orders.agents, order, en.desks.deskFold],
      [en.launch.open, () => button(en.launch.open), en.desks.deskFold],
      [en.copy.open, () => button(en.copy.open), en.desks.deskFold],
      [en.deskReset.open, () => button(en.deskReset.open), en.desks.deskFold],
      [en.roomActions.remove, () => button(en.roomActions.remove), en.desks.deskFold],
    ] as const) {
      matching.clear();
      open("#/desk/r1", AWAY);
      find().focus();
      await narrow();
      await focused();
      expect(document.activeElement, name).toBe(opener(fold));
      await unfold(fold);
      find().focus();
      await wide();
      await focused();
      expect(document.activeElement, name).toBe(find());
      cleanup();
    }
  });

  it("goes to what does the same, or to the button of the fold that has it", async () => {
    open("#/desk/r1");
    button(en.roomActions.rename).focus();
    await narrow();
    await focused();
    expect(document.activeElement).toBe(opener(en.desks.deskFold));
    await unfold(en.desks.deskFold);
    button(en.roomActions.rename).focus();
    await wide();
    await focused();
    expect(document.activeElement).toBe(button(en.roomActions.rename));
    await narrow();
    await focused();
    expect(document.activeElement).toBe(button(en.roomActions.rename));
    expect(isShut(en.desks.deskFold)).toBe(false);
  });
});

const CHOSEN = { model: "opus", model_source: "launch", effort: "high", effort_source: "launch" };
const TEAM: Events = [
  [
    "snapshot",
    {
      agents: Object.fromEntries(
        ["pc.a", "pc.b"].map((id) => [
          id,
          wire(id, {
            persona: { id: "ao", name: "Ao", sprite_set: "ao" },
            ext: { engine: "claude-code", permission_mode: "plan", effective: CHOSEN },
          }),
        ]),
      ),
    },
  ],
  ["rooms_snapshot", { ...(ROOMS[1] as Json), memberships: { "pc.a": "r1", "pc.b": "r1" } }],
  [
    "hosts",
    {
      hosts: {
        pc: {
          ...HOST,
          engines: [
            {
              id: "claude-code",
              models: [{ value: "opus", display_name: "Opus", effort_levels: ["high"] }],
            },
          ],
        },
      },
    },
  ],
];
const REPLIES: Record<string, Json> = {
  get_restore_cwd: { restore_cwd: "/work/a" },
  preview_room_delete: { member_count: 1, closing_count: 0 },
  create_room: { room: { id: "r9", name: "New" } },
  spawn: { agent_id: "pc.new", room_id: "r9" },
};
/** What was asked for that changes something; what a dialog only reads is left out. */
const changes = (fake: FakeApp) =>
  fake.request.mock.calls.filter(
    ([event]) =>
      !event.startsWith("preview_") &&
      event !== "get_restore_cwd" &&
      event !== "refresh_engine_catalog" &&
      event !== "launch_defaults",
  );
/** One start at the desk, with what names the agent and where it goes. */
const started = (name: string, room_id: string) => [
  "spawn",
  expect.objectContaining({
    host_id: "pc",
    persona: "ao",
    cwd: "/work/a",
    engine: "claude-code",
    name,
    room_id,
  }),
];
const field = (label: string) => within(dialog()).getByLabelText<HTMLInputElement>(label);
const type = (label: string, value: string) => fireEvent.input(field(label), { target: { value } });
const pick = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });

describe("the dialogs that were opened from a fold", () => {
  beforeEach(() => matching.add(NARROW));

  const CASES = [
    {
      hash: "#/",
      fold: en.desks.listFold,
      open: en.roomActions.create,
      go: en.roomActions.createGo,
      sends: [["create_room", { name: "Blue" }]],
      fill: () => type(en.roomActions.nameLabel, "Blue"),
      typed: () => field(en.roomActions.nameLabel).value,
      value: "Blue",
    },
    {
      hash: "#/desk/r1",
      fold: en.desks.deskFold,
      open: en.roomActions.rename,
      go: en.matters.save,
      sends: [["rename_room", { room_id: "r1", name: "Red" }]],
      fill: () => type(en.roomActions.nameLabel, "Red"),
      typed: () => field(en.roomActions.nameLabel).value,
      value: "Red",
    },
    {
      hash: "#/desk/r1",
      fold: en.desks.deskFold,
      open: en.launch.open,
      go: en.launch.go,
      sends: [started("Mine", "r1")],
      fill: async () => {
        await pick(en.launch.persona, "ao");
        await pick(en.launch.directory, "/work/a");
        await pick(en.launch.engine, "claude-code");
        await type(en.launch.name, "Mine");
      },
      typed: () => field(en.launch.name).value,
      value: "Mine",
    },
    {
      hash: "#/desk/r1",
      fold: en.desks.deskFold,
      open: en.copy.open,
      go: en.copy.go,
      sends: [["create_room", { name: "Twin" }], started("PC.A", "r9"), started("PC.B", "r9")],
      reads: { get_restore_cwd: 2 },
      fill: () => type(en.copy.deskName, "Twin"),
      typed: () => field(en.copy.deskName).value,
      value: "Twin",
    },
    {
      hash: "#/desk/r1",
      fold: en.desks.deskFold,
      open: en.roomActions.remove,
      go: en.roomActions.deleteGo,
      sends: [["delete_room", { room_id: "r1" }]],
      // The numbers that the person was shown are of the desk that is deleted.
      shown: { preview_room_delete: { room_id: "r1" } },
      fill: () => {},
      typed: () => dialog().querySelector("h2")!.textContent!.trim(),
      value: en.roomActions.deleteHeading("Team"),
    },
  ];

  it("stay through a wider window and a new connection, and end as they do today", async () => {
    for (const spec of CASES) {
      for (const confirm of [false, true]) {
        const label = `${spec.open}, ${confirm ? "confirmed" : "cancelled"}`;
        matching.add(NARROW);
        // Where each agent was started is asked for, so that a copy can start.
        const fake = open(spec.hash, TEAM, { restore_cwd: "v1" });
        fake.request.mockImplementation(async (event) => ({
          kind: "done",
          reply: REPLIES[event] ?? {},
        }));
        await unfold(spec.fold);
        await press(spec.open);
        await spec.fill();
        await wide();
        fake.reconnected(TEAM);
        await tick();
        await focused();
        expect(spec.typed(), label).toBe(spec.value);
        if (confirm) {
          await vi.waitFor(() => expect(button(spec.go, dialog()).disabled, label).toBe(false));
          await fireEvent.click(button(spec.go, dialog()));
          await focused();
          expect(changes(fake), label).toEqual(spec.sends);
          // What a dialog only reads is asked for as often as today, and about the same.
          const asked = (event: string) =>
            fake.request.mock.calls.filter(([name]) => name === event);
          for (const [event, times] of Object.entries(spec.reads ?? {})) {
            expect(asked(event), label).toHaveLength(times);
          }
          for (const [event, payload] of Object.entries(spec.shown ?? {})) {
            expect(new Set(asked(event).map(([, body]) => JSON.stringify(body))), label).toEqual(
              new Set([JSON.stringify(payload)]),
            );
          }
        } else {
          await fireEvent.click(button(en.matters.cancel, dialog()));
          await focused();
          expect(changes(fake), label).toEqual([]);
          // The window is wide: what does the same is where a wide page has it.
          expect(document.activeElement, label).toBe(button(spec.open));
        }
        cleanup();
      }
    }
  });

  it("leave the focus at the button of the fold, after the window got narrow", async () => {
    for (const spec of CASES) {
      matching.clear();
      open(spec.hash, TEAM, { restore_cwd: "v1" });
      await press(spec.open);
      await narrow();
      await fireEvent.click(button(en.matters.cancel, dialog()));
      await focused();
      expect(document.activeElement, spec.open).toBe(opener(spec.fold));
      cleanup();
    }
  });

  it("leave the focus at the heading of a desk that was deleted", async () => {
    for (const listFirst of [true, false]) {
      const fake = open("#/desk/r1", TEAM);
      let answer = () => {};
      fake.request.mockImplementation(async (event) => {
        if (event === "delete_room") await new Promise<void>((resolve) => (answer = resolve));
        return { kind: "done", reply: REPLIES[event] ?? {} };
      });
      await unfold(en.desks.deskFold);
      await press(en.roomActions.remove);
      await vi.waitFor(() =>
        expect(button(en.roomActions.deleteGo, dialog()).disabled).toBe(false),
      );
      // A browser has the focus in the dialog once it is shown; jsdom does not move it.
      const confirm = button(en.roomActions.deleteGo, dialog());
      confirm.focus();
      await fireEvent.click(confirm);
      // The reply and the list without the desk come in either order.
      const gone: [string, unknown] = [
        "rooms_snapshot",
        { rooms: [{ id: "lobby", name: null }], memberships: {} },
      ];
      if (listFirst) fake.push(gone);
      answer();
      await focused();
      if (!listFirst) fake.push(gone);
      await focused();
      expect(screen.queryByRole("dialog"), `${listFirst}`).toBeNull();
      expect(document.activeElement, `${listFirst}`).toBe(
        screen.getByRole("heading", { level: 1, name: en.desk.gone }),
      );
      cleanup();
    }
  });

  it("wait for the list, preferring a returning control over its heading", async () => {
    const fake = open("#/", TEAM);
    await unfold(en.desks.listFold);
    await press(en.roomActions.create);
    // Without a list of desks nothing can be created.
    fake.reconnected([TEAM[0]!]);
    await tick();
    expect(screen.queryByRole("button", { name: en.roomActions.create })).toBeNull();
    await fireEvent.click(button(en.matters.cancel, dialog()));
    await focused();
    expect(document.activeElement).toBe(document.body);
    fake.push(TEAM[1]!);
    await focused();
    expect(document.activeElement).toBe(button(en.roomActions.create));
  });

  it("keep the result of a reset that runs while the fold closes and the width changes", async () => {
    const reset = {
      session_capabilities: { supports_session_reset: true, session_reset_modes: ["clear"] },
    };
    const events: Events = [
      ["snapshot", { agents: { "pc.a": wire("pc.a", { ext: reset }) } }],
      ["rooms_snapshot", { ...(ROOMS[1] as Json), memberships: { "pc.a": "r1" } }],
    ];
    const fake = open("#/desk/r1", events);
    let answer = () => {};
    fake.request.mockImplementation(
      (event) =>
        new Promise((resolve) => {
          const done = () => resolve({ kind: "done", reply: { conversations: [] } });
          if (event === "session_reset") answer = done;
          else done();
        }),
    );
    await unfold(en.desks.deskFold);
    await press(en.deskReset.open);
    await vi.waitFor(() => expect(button(en.deskReset.go, dialog()).disabled).toBe(false));
    await fireEvent.click(button(en.deskReset.go, dialog()));
    await unfold(en.desks.deskFold);
    await wide();
    await narrow();
    expect(dialog()).toBeTruthy();
    answer();
    await focused();
    expect(within(dialog()).getByText(en.deskReset.accepted)).toBeTruthy();
    await wide();
    expect(within(dialog()).getByText(en.deskReset.accepted)).toBeTruthy();
    await fireEvent.click(button(en.deskReset.close, dialog()));
    await focused();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("the focus after a dialog that the browser closed", () => {
  // As a browser does it for Escape: the dialog itself gives the focus back when it closes,
  // before the page takes it away.
  const { prototype } = HTMLDialogElement;
  let kept: PropertyDescriptorMap;
  beforeAll(() => {
    kept = Object.getOwnPropertyDescriptors(prototype);
  });
  // The two that are put in their place go again with this part.
  afterAll(() => {
    Reflect.deleteProperty(prototype, "showModal");
    Reflect.deleteProperty(prototype, "close");
    Object.defineProperties(prototype, kept);
  });
  beforeEach(() => {
    const before = new WeakMap<HTMLDialogElement, HTMLElement>();
    HTMLDialogElement.prototype.showModal = function () {
      before.set(this, document.activeElement as HTMLElement);
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
      before.get(this)!.focus();
      this.dispatchEvent(new Event("close"));
    };
  });
  const escape = async () => {
    button(en.matters.cancel, dialog()).focus();
    (dialog() as HTMLDialogElement).close();
    await focused();
    expect(screen.queryByRole("dialog")).toBeNull();
  };
  // Nobody is left at the desk, so there is no team to copy.
  const emptied: [string, unknown] = [
    "rooms_snapshot",
    { ...(ROOMS[1] as Json), memberships: { "pc.w": "lobby" } },
  ];

  it("goes to the heading when the button that has it goes away", async () => {
    const fake = open("#/desk/r1");
    const pressed = await press(en.copy.open);
    await escape();
    expect(document.activeElement).toBe(pressed);
    fake.push(emptied);
    await focused();
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: "Team" }));
  });

  it("goes to what does the same when the width changes", async () => {
    open("#/desk/r1");
    await press(en.roomActions.rename);
    await escape();
    await narrow();
    await focused();
    expect(document.activeElement).toBe(opener(en.desks.deskFold));
    await unfold(en.desks.deskFold);
    await press(en.roomActions.rename);
    await escape();
    await wide();
    await focused();
    expect(document.activeElement).toBe(button(en.roomActions.rename));
  });

  it("takes nothing for a person who has left the button", async () => {
    const fake = open("#/desk/r1");
    const pressed = await press(en.copy.open);
    await escape();
    // A click beside everything.
    pressed.blur();
    await focused();
    fake.push(emptied);
    await focused();
    expect(pressed.isConnected).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });
});

describe("a desk that the list does not have", () => {
  const start = () => screen.queryByRole("button", { name: en.launch.open });

  it("has the start below the sentence that says so, at every width", async () => {
    for (const width of [[], [NARROW]]) {
      changeMedia(...width);
      open("#/desk/vanished", TEAM);
      const heading = screen.getByRole("heading", { level: 1, name: en.desk.gone });
      const button = start()!;
      expect(
        heading.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(button.classList.contains("btn")).toBe(true);
      expect(button.closest("[data-fold], .seats")).toBeNull();
      cleanup();
    }
  });

  it("offers it to an operator, once the list of desks is there", async () => {
    const fake = open("#/desk/vanished", TEAM);
    fake.operator = false;
    await tick();
    expect(start()).toBeNull();
    fake.operator = true;
    fake.reconnected([TEAM[0]!]);
    await tick();
    expect(start()).toBeNull();
    expect(document.querySelector("main h1")).toBeNull();
  });

  it("keeps the start that was opened from the fold of the desk that went away", async () => {
    matching.add(NARROW);
    const fake = open("#/desk/r1", TEAM);
    await unfold(en.desks.deskFold);
    await press(en.launch.open);
    await pick(en.launch.persona, "ao");
    await type(en.launch.name, "Mine");
    fake.push(["rooms_snapshot", { rooms: [{ id: "lobby", name: null }], memberships: {} }]);
    await tick();
    expect(field(en.launch.name).value).toBe("Mine");
    await fireEvent.click(button(en.matters.cancel, dialog()));
    await focused();
    // What does the same is the start of the page of the desk that is gone.
    expect(document.activeElement).toBe(start());
  });
});

describe("the last row of the waiting room", () => {
  beforeEach(() => (i18n.locale = "ja"));
  const lobbyRow = () => screen.getAllByRole("group").at(-1)!.querySelector("p")!.textContent;
  const desks = (rooms: Json[], memberships: Json = {}): [string, unknown] => [
    "rooms_snapshot",
    { rooms, memberships },
  ];

  it("has no space before の for the word of this client, and only for that one", () => {
    for (const [rooms, expected] of [
      [[{ id: "lobby", name: null }], `${ja.desks.waitingRoom}の操作`],
      [[{ id: "lobby", name: ja.desks.waitingRoom }], `${ja.desks.waitingRoom} の操作`],
    ] as const) {
      open("#/", [AGENTS, desks([...rooms])]);
      expect(lobbyRow()).toBe(expected);
      cleanup();
    }
  });

  it("leaves the space for a desk that somebody named like the waiting room", () => {
    const rooms = [
      { id: "lobby", name: "待機室" },
      { id: "r1", name: ja.desks.waitingRoom },
    ];
    open("#/desk/r1", [AGENTS, desks(rooms, { "pc.a": "r1" })]);
    expect(lobbyRow()).toBe(`${ja.desks.waitingRoom} の操作`);
  });
});

describe("the folds of the list and of the waiting room", () => {
  beforeEach(() => matching.add(NARROW));

  it("keep their state across a new connection while the window is wide", async () => {
    const fake = open("#/", EVENTS);
    await unfold(en.desks.listFold);
    await unfold(en.desks.lobbyFold);
    await wide();
    fake.reconnected([AGENTS]);
    await tick();
    fake.push(ROOMS, EVENTS[2]!);
    await tick();
    await narrow();
    expect(isShut(en.desks.listFold)).toBe(false);
    expect(isShut(en.desks.lobbyFold)).toBe(false);
  });
});

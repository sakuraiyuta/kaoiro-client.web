// Where things are on the pages, and what stays with a page; see docs/specs/places.md.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { at, permission, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";
import { matching } from "./setup";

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
    expect(offered(row(lobby))).toEqual([en.deskReset.open]);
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

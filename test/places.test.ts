// Where things are on the pages, and what stays with a page; see docs/specs/places.md.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { wire } from "./envelope";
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

function open(hash: string, events: Events = EVENTS) {
  const fake = new FakeApp(hash, events, {});
  render(Root, { app: fake.app });
  return fake;
}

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

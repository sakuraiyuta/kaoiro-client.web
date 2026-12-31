/**
 * docs/specs/faces.md: when a face takes the tired picture, which picture it asks for, and
 * that each face of an agent's state of now does so.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { askSheets } from "../src/protocol/sheets";
import type { Envelope } from "../src/protocol/types";
import type { Json } from "../src/protocol/types";
import { isTired, pictureState } from "../src/ui/desks";
import Root from "../src/ui/Root.svelte";
import { example, partOf, rowOf, surfaceOf } from "./assignments";
import { later, permission, wire } from "./envelope";
import { type Events, FakeApp } from "./fake-app.svelte";

const agentWith = (ext: unknown): Envelope => ({ ext }) as Envelope;
const report = (used: unknown, capability: unknown = true, more: Json = {}) =>
  agentWith({
    session_capabilities: { supports_context_usage: capability, ...more },
    context: { used_percentage: used },
  });

describe("tired", () => {
  it.each([
    ["59.9 percent", report(59.9), false],
    ["60 percent", report(60), true],
    ["100 percent", report(100), true],
    ["a text", report("70"), false],
    ["infinity", report(Infinity), false],
    ["no context", agentWith({ session_capabilities: { supports_context_usage: true } }), false],
    ["a capability that is false", report(70, false), false],
    ["no capability", agentWith({ context: { used_percentage: 70 } }), false],
    ["a broken attachment field", report(70, true, { supports_attachments: "yes" }), true],
    ["no agent", undefined, false],
  ])("is decided from %s", (_, agent, tired) => {
    expect(isTired(agent)).toBe(tired);
  });

  it.each(["idle", "waiting_input"])("changes the picture of %s", (state) => {
    expect(pictureState(state, true)).toBe("fatigued");
    expect(pictureState(state, false)).toBe(state);
  });

  it.each([
    "sending",
    "thinking",
    "tool_running",
    "done",
    "error",
    "waiting_permission",
    "disconnected",
    "something_new",
  ])("leaves the picture of %s", (state) => {
    expect(pictureState(state, true)).toBe(state);
  });

  it("asks for the permission picture while an agent waits for an answer", () => {
    expect(pictureState("waiting_question", false)).toBe("waiting_permission");
    expect(pictureState("waiting_question", true)).toBe("waiting_permission");
  });
});

/** What an agent reports from the point on at which it is tired. */
const filling = {
  session_capabilities: { supports_context_usage: true },
  context: { used_percentage: 60 },
};

/** An agent that waits for instructions with a filling context, and asks a question. */
const agent = wire("a", {
  state: "waiting_input",
  ext: {
    session_capabilities: { supports_context_usage: true, supports_user_input_dialog: true },
    context: { used_percentage: 60 },
    pending_question: {
      request_id: "r",
      questions: [{ question: "Which?", options: [{ label: "A" }] }],
    },
  },
});
const EVENTS: Events = [
  ["snapshot", { agents: { a: agent } }],
  [
    "rooms_snapshot",
    {
      rooms: [
        { id: "lobby", name: null },
        { id: "r1", name: "One" },
      ],
      memberships: { a: "r1" },
    },
  ],
  ["operator_questions_snapshot", { questions: [later("q")] }],
  ["history", { agents: {} }],
];
const CAPABILITIES = { action_marker: "v1", matters: "v1", operator_questions: "v1" };

/** Each picture says which set and which state it is of. */
function addresses(fake: FakeApp): void {
  Object.assign(fake.workspace.images, {
    url: (set: string, state: string) => `/${set}/${state}`,
  });
}
async function show(hash: string) {
  const fake = new FakeApp(hash, EVENTS, CAPABILITIES);
  addresses(fake);
  render(Root, { app: fake.app });
  await tick();
  return fake;
}
const pictures = (selector: string) =>
  [...document.querySelectorAll(`${selector} img`)].map((img) => img.getAttribute("src"));
const TIRED = "/mio/fatigued";

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

describe("the faces of an agent's state of now", () => {
  it("is tired on the tile of a desk", async () => {
    await show("#/");
    expect(pictures(".heads")).toEqual([TIRED]);
  });

  it("is tired on the seat", async () => {
    await show("#/desk/r1");
    expect(pictures(".seat")).toEqual([TIRED]);
  });

  it("is tired at the head of the conversation", async () => {
    await show("#/desk/r1/agent/a");
    expect(pictures("header.wall")).toEqual([TIRED]);
  });

  it("is tired in the list of what waits", async () => {
    await show("#/desk/r1");
    expect(pictures(".waits")).toContain(TIRED);
  });

  it("is tired in the window of a question", async () => {
    const fake = await show("#/");
    fake.questions.show("q");
    await tick();
    expect(pictures("dialog header")).toEqual([TIRED]);
  });

  it("is tired in the list of a desk reset", async () => {
    const fake = await show("#/desk/r1");
    fake.request.mockResolvedValue({
      kind: "done",
      reply: { conversations: [], conversations_incomplete: false },
    });
    fake.changes.askToReset("r1");
    await new Promise((resolve) => setTimeout(resolve));
    await tick();
    expect(pictures("dialog .rows")).toEqual([TIRED]);
  });
});

const ROOMS = [
  { id: "lobby", name: null },
  { id: "r1", name: "One" },
];

/** A panel whose row names `a`, on the desk that `a` leads. */
async function panelOfAssignments(): Promise<void> {
  const lead = { id: "r1", name: "One", representative_agent_id: "a" };
  const matter = {
    id: "m",
    room_id: "r1",
    room_name: "One",
    title: "A matter",
    goal: null,
    opened_at: "2026-12-27T00:00:00.000Z",
    closed_at: null,
  };
  const fake = new FakeApp(
    "#/desk/r1",
    [
      ["snapshot", { agents: { a: agent } }],
      ["rooms_snapshot", { rooms: [ROOMS[0], lead], memberships: { a: "r1" } }],
      ["matters_snapshot", { matters: [matter] }],
    ],
    { matters: "v1", state_sheet: "v1", panels: "v1" },
  );
  addresses(fake);
  render(Root, { app: fake.app });
  const { lobby } = askSheets(fake.link.lobby!, () => "sheet");
  fake.link = { ...fake.link, lobby };
  const part = partOf({ rows: [rowOf({ agent_id: "a" })] });
  fake.push([
    "state_sheet_snapshot",
    {
      request_id: lobby.sheets.rooms.get("r1")!.requestId,
      room_id: "r1",
      target: "m",
      rows: [],
      panels: [{ ...example, agent_id: "a", surface: surfaceOf([part]) }],
    },
  ]);
  await tick();
}

/** The window that copies a team, for a team of one agent of a host. */
async function copyOfATeam(): Promise<void> {
  const member = wire("pc.ada", {
    display_name: "ada",
    state: "waiting_input",
    ext: { engine: "claude-code", permission_mode: "plan", ...filling },
  });
  const host = {
    host_id: "pc",
    personas: [{ id: "mio", name: "Mio", sprite_set: "mio" }],
    cwd_allowlist: ["/work/a"],
    capabilities: ["claude-code"],
    engines: [{ id: "claude-code", models: [] }],
  };
  const fake = new FakeApp(
    "#/desk/r1",
    [
      ["snapshot", { agents: { "pc.ada": member } }],
      ["rooms_snapshot", { rooms: ROOMS, memberships: { "pc.ada": "r1" } }],
      ["hosts", { hosts: { pc: host } }],
    ],
    { restore_cwd: "v1" },
  );
  addresses(fake);
  fake.request.mockResolvedValue({ kind: "done", reply: { restore_cwd: "/work/a" } });
  render(Root, { app: fake.app });
  await fireEvent.click(screen.getByRole("button", { name: en.copy.open }));
  await new Promise((resolve) => setTimeout(resolve));
}
async function launchFieldsOfTheCopy(): Promise<void> {
  await copyOfATeam();
  await fireEvent.click(screen.getByRole("button", { name: en.copy.change("ada") }));
}

/** A permission card that stays open after its agent waits for instructions again. */
async function permissionCard(): Promise<void> {
  const asking = permission("a", "p") as { ext: Json };
  const fake = new FakeApp(
    "#/desk/r1",
    [
      ["snapshot", { agents: { a: { ...asking, ext: { ...asking.ext, ...filling } } } }],
      ["rooms_snapshot", { rooms: ROOMS, memberships: { a: "r1" } }],
    ],
    {},
  );
  addresses(fake);
  render(Root, { app: fake.app });
  await fireEvent.click(screen.getByRole("button", { name: en.waiting.look }));
  fake.push(["envelope", wire("a", { seq: 2, state: "waiting_input", ext: filling })]);
  await tick();
  screen.getByText(en.cards.over);
}

describe("the pictures that do not follow the state", () => {
  it.each([
    ["on a panel of assignments", panelOfAssignments, "article .face", "/mio/idle"],
    ["in a row of a copied team", copyOfATeam, "dialog .head", "/mio/idle"],
    ["in the launch fields of that row", launchFieldsOfTheCopy, "dialog .portrait", "/mio/idle"],
    [
      "on a permission card",
      permissionCard,
      "dialog[data-waiting-card] header",
      "/mio/waiting_permission",
    ],
  ])("stays as it is %s", async (_, open, selector, picture) => {
    await open();
    expect(pictures(selector)).toEqual([picture]);
  });
});

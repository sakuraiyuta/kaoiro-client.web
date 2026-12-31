/**
 * docs/specs/faces.md: when a face takes the tired picture, which picture it asks for, and
 * that each face of an agent's state of now does so.
 */
import { cleanup, render } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Envelope } from "../src/protocol/types";
import type { Json } from "../src/protocol/types";
import { isTired, pictureState } from "../src/ui/desks";
import Root from "../src/ui/Root.svelte";
import { later, wire } from "./envelope";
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

async function show(hash: string) {
  const fake = new FakeApp(hash, EVENTS, CAPABILITIES);
  Object.assign(fake.workspace.images, {
    url: (set: string, state: string) => `/${set}/${state}`,
  });
  render(Root, { app: fake.app });
  await tick();
  return fake;
}
const pictures = (selector: string) =>
  [...document.querySelectorAll(`${selector} img`)].map((img) => img.getAttribute("src"));
const TIRED = "/mio/fatigued";

describe("the faces of an agent's state of now", () => {
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
  });
  afterEach(cleanup);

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

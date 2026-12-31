/**
 * docs/specs/faces-after-a-turn.md: which picture goes first, how long the end of a turn is
 * kept, what counts as live, and the faces that show it.
 */
import { cleanup, render } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { askSheets } from "../src/protocol/sheets";
import type { Json, LobbyState } from "../src/protocol/types";
import { pictureOf } from "../src/ui/desks";
import Root from "../src/ui/Root.svelte";
import { example, partOf, rowOf, surfaceOf } from "./assignments";
import { at, later, wire } from "./envelope";
import { type Events, FakeApp, state } from "./fake-app.svelte";

/** A filling context, so that the tired picture would be asked for. */
const filling = {
  session_capabilities: { supports_context_usage: true, supports_user_input_dialog: true },
  context: { used_percentage: 60 },
};
const PERMISSION = {
  pending_permission: { request_id: "p", tool_name: "Bash", input: { command: "ls" } },
};
const QUESTION = {
  pending_question: { request_id: "r", questions: [{ question: "Which?", options: [] }] },
};
const agent = (now: string, ext: Json = {}) =>
  wire("a", { state: now, ext: { ...filling, ...ext } });
const report = (now: string, ext: Json = {}) => ["envelope", agent(now, ext)] as const;
const START: Events = [["snapshot", { agents: { a: agent("thinking") } }]];
const after = (...events: Events) => state([...START, ...events]);
const picture = (lobby: LobbyState) => pictureOf(lobby, lobby.agents.get("a")!);

let time = 0;
beforeEach(() => {
  time = 1_000;
  vi.spyOn(performance, "now").mockImplementation(() => time);
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe.each(["done", "error"])("which picture goes first after %s", (end) => {
  it.each([
    ["a permission", PERMISSION],
    ["a question", QUESTION],
    ["both", { ...PERMISSION, ...QUESTION }],
  ])("is the request, with %s, and the end does not come back", (_, request) => {
    const kept = after(report(end), report("waiting_input"));
    expect(picture(kept)).toBe(end);
    const asking = state([report("waiting_input", request)], kept);
    expect(picture(asking)).toBe("waiting_permission");
    expect(picture(state([report("waiting_input")], asking))).toBe("fatigued");
  });

  it("stays the request while one of two is settled, and yields to a lost connection", () => {
    const both = after(report(end), report("waiting_input", { ...PERMISSION, ...QUESTION }));
    const one = state([report("waiting_input", QUESTION)], both);
    expect(picture(one)).toBe("waiting_permission");
    expect(picture(state([report("disconnected", QUESTION)], one))).toBe("disconnected");
  });

  it("is the end also with a question for later and a setting to be applied again", () => {
    const lobby = after(
      ["operator_questions_snapshot", { questions: [later("q")] }],
      ["action_marker_snapshot", { agents: {}, requests: { a: ["permission_recovery"] } }],
      report(end),
      report("waiting_input"),
    );
    expect(picture(lobby)).toBe(end);
  });
});

describe("keeping the end", () => {
  const later3 = (lobby: LobbyState, seconds: number) => {
    time = 1_000 + seconds * 1_000;
    return picture(lobby);
  };

  it.each([
    ["waiting for input", ["waiting_input", "waiting_input"]],
    ["the same end directly", ["done", "waiting_input"]],
  ])("stays through %s and keeps its time", (_, states) => {
    let lobby = after(report("done"));
    time += 100_000;
    lobby = state(
      states.map((now) => report(now)),
      lobby,
    );
    expect(later3(lobby, 179)).toBe("done");
    expect(later3(lobby, 180)).toBe("fatigued");
  });

  it.each([
    ["the other end", ["error", "waiting_input"], "error"],
    ["an end after waiting", ["waiting_input", "done", "waiting_input"], "done"],
    ["an end after work", ["thinking", "done", "waiting_input"], "done"],
  ])("begins again with %s", (_, states, end) => {
    let lobby = after(report("done"));
    time += 100_000;
    lobby = state(
      states.map((now) => report(now)),
      lobby,
    );
    expect(later3(lobby, 279)).toBe(end);
    expect(later3(lobby, 280)).toBe("fatigued");
  });

  it.each(["thinking", "tool_running", "disconnected", "something_new"])("ends at %s", (now) => {
    const lobby = after(report("done"), report(now), report("waiting_input"));
    expect(picture(lobby)).toBe("fatigued");
  });

  it("ends at a request with the same state", () => {
    const lobby = after(report("done"), report("done", PERMISSION), report("done"));
    expect(lobby.ends.size).toBe(0);
  });

  it("goes by a clock that the computer's time does not move", () => {
    const lobby = after(report("done"), report("waiting_input"));
    for (const shift of [-3_600_000, 3_600_000]) {
      vi.spyOn(Date, "now").mockReturnValue(Date.parse(at(0)) + shift);
      expect(picture(lobby)).toBe("done");
    }
  });
});

describe("what counts as live", () => {
  it.each<[string, Events]>([
    ["the first list", [["snapshot", { agents: { a: agent("done") } }]]],
    ["the history", [["history", { agents: { a: [agent("done")] } }]]],
    [
      "a replay",
      [
        ["history_reset", { agent_id: "a", replay_id: "x" }],
        ["history_replay_envelope", { pane_agent_id: "a", envelope: agent("done") }],
      ],
    ],
    ["a result", [["envelope", wire("a", { type: "result", state: "done" })]]],
  ])("is not %s", (_, events) => {
    const lobby = after(...events, report("waiting_input"));
    expect(picture(lobby)).toBe("fatigued");
  });
});

const ROOMS = [
  { id: "lobby", name: null },
  { id: "r1", name: "One" },
];
const rooms = (memberships: Json) => ["rooms_snapshot", { rooms: ROOMS, memberships }] as const;
const PAGE: Events = [
  ["snapshot", { agents: { a: agent("thinking") } }],
  rooms({ a: "r1" }),
  ["operator_questions_snapshot", { questions: [later("q")] }],
  ["history", { agents: {} }],
];
const CAPABILITIES = { action_marker: "v1", matters: "v1", operator_questions: "v1" };

async function show(hash: string, events = PAGE, capabilities: Json = CAPABILITIES, end = "done") {
  const fake = new FakeApp(hash, events, capabilities);
  Object.assign(fake.workspace.images, { url: (set: string, now: string) => `/${set}/${now}` });
  render(Root, { app: fake.app });
  fake.push(report(end), report("waiting_input"));
  await tick();
  return fake;
}
const pictures = (selector: string) =>
  [...document.querySelectorAll(`${selector} img`)].map((img) => img.getAttribute("src"));

describe("the faces that keep the end", () => {
  it.each([
    ["the tile of a desk", "#/", ".heads"],
    ["a seat", "#/desk/r1", ".seat"],
    ["the head of a conversation", "#/desk/r1/agent/a", "header.wall"],
    ["the list of what waits", "#/desk/r1", ".waits"],
  ])("show it on %s", async (_, hash, selector) => {
    await show(hash);
    expect(pictures(selector)).toContain("/mio/done");
  });

  it("show it on the seat of an agent whose room is not known", async () => {
    await show("#/", [PAGE[0]!, rooms({}), PAGE[3]!]);
    expect(pictures(".seat")).toEqual(["/mio/done"]);
  });

  it("show it in the window of a question and in the list of a reset", async () => {
    const fake = await show("#/");
    fake.questions.show("q");
    await tick();
    expect(pictures("dialog header")).toEqual(["/mio/done"]);
    fake.request.mockResolvedValue({
      kind: "done",
      reply: { conversations: [], conversations_incomplete: false },
    });
    fake.changes.askToReset("r1");
    await new Promise((resolve) => setTimeout(resolve));
    await tick();
    expect(pictures("dialog .rows")).toEqual(["/mio/done"]);
  });

  it("change after three minutes when the page is shown again", async () => {
    await show("#/desk/r1");
    time += 180_000;
    await tick();
    expect(pictures(".seat")).toEqual(["/mio/done"]);
    document.dispatchEvent(new Event("visibilitychange"));
    await tick();
    expect(pictures(".seat")).toEqual(["/mio/fatigued"]);
  });

  it("leave the word, the mark and the grey look to the state", async () => {
    await show("#/desk/r1", PAGE, CAPABILITIES, "error");
    const seat = document.querySelector(".seat")!;
    const word = seat.querySelector(".state")!;
    expect(word.textContent!.trim()).toBe(en.states.waiting_input);
    expect(word.getAttribute("data-level")).toBe("turn");
    expect(seat.querySelector(".face")!.classList.contains("away")).toBe(false);
    cleanup();
    await show("#/", PAGE, CAPABILITIES, "error");
    expect(pictures(".heads")).toEqual(["/mio/error"]);
    expect(document.querySelector(".heads .badge")).toBeNull();
  });

  it("do not change the picture of a persona", async () => {
    const lead = { id: "r1", name: "One", representative_agent_id: "a" };
    const matter = { id: "m", room_id: "r1", room_name: "One", title: "M", goal: null };
    const fake = await show(
      "#/desk/r1",
      [
        PAGE[0]!,
        ["rooms_snapshot", { rooms: [ROOMS[0], lead], memberships: { a: "r1" } }],
        ["matters_snapshot", { matters: [{ ...matter, opened_at: at(1), closed_at: null }] }],
      ],
      { matters: "v1", state_sheet: "v1", panels: "v1" },
    );
    const { lobby } = askSheets(fake.link.lobby!, () => "sheet");
    fake.link = { ...fake.link, lobby };
    const panel = {
      ...example,
      agent_id: "a",
      surface: surfaceOf([partOf({ rows: [rowOf({ agent_id: "a" })] })]),
    };
    const request_id = lobby.sheets.rooms.get("r1")!.requestId;
    fake.push([
      "state_sheet_snapshot",
      { request_id, room_id: "r1", target: "m", rows: [], panels: [panel] },
    ]);
    await tick();
    expect(pictures("article .face")).toEqual(["/mio/idle"]);
  });
});

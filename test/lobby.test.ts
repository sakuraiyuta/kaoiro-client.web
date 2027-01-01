import { describe, expect, it } from "vitest";
import { applyEvent, emptyLobby, MAX_TRANSCRIPT, isResetting } from "../src/protocol/lobby";
import type { Json, LobbyState } from "../src/protocol/types";
import { at, log, message, wire } from "./envelope";

const run = (events: [string, unknown][], from: LobbyState = emptyLobby()) =>
  events.reduce((state, [event, payload]) => applyEvent(state, event, payload), from);

const divider = (second: number, request: string, mode: string) =>
  wire("a", { type: "session_boundary", ts: at(second), payload: { mode, request_id: request } });

const pane = (state: LobbyState, id: string) =>
  (state.transcripts.get(id) ?? []).map((row) => `${row.type}@${row.ts.slice(17, 19)}`);

it("keeps the given name of an agent that went away", () => {
  const entries = (name: string) => ({
    entries: { a: { persona: { id: "mio", name: "Mio" }, display_name: name } },
  });
  const { display_name: _, ...nameless } = wire("a", { state: "disconnected" });
  const name = (...events: [string, unknown][]) => run(events).agents.get("a")?.displayName;
  expect(name(["directory", entries("Ada")], ["envelope", nameless])).toBe("Ada");
  // The directory comes with the connection and after a renaming only.
  const live = wire("a", { display_name: "Eve" });
  expect(name(["envelope", live], ["envelope", nameless])).toBe("Eve");
  expect(name(["envelope", live], ["envelope", wire("a", { display_name: "Eva" })])).toBe("Eva");
  expect(name(["envelope", nameless])).toBe((nameless.persona as Json).name);
  expect(name(["snapshot", { agents: { a: nameless } }], ["directory", entries("Ada")])).toBe(
    "Ada",
  );
  expect(name(["directory", entries("Ada")], ["snapshot", { agents: { a: nameless } }])).toBe(
    "Ada",
  );
  expect(
    name(["directory", entries("Ada")], ["envelope", wire("a")], ["directory", entries("Bea")]),
  ).toBe("Bea");
});

describe("state of agents", () => {
  it("keeps the last state in the order received, whatever its time", () => {
    const state = run([
      ["snapshot", { agents: { a: wire("a") } }],
      ["envelope", wire("a", { state: "thinking", ts: at(9) })],
      ["envelope", wire("a", { state: "done", ts: at(3) })],
    ]);
    expect(state.agents.get("a")?.state).toBe("done");
  });

  it("is not replaced by replies, messages, tasks or results of requests", () => {
    const before = run([["envelope", wire("a", { state: "thinking" })]]);
    for (const type of ["log", "result", "inter_agent_message", "task", "refresh_models_result"]) {
      const after = applyEvent(before, "envelope", wire("a", { type, state: "idle" }));
      expect(after.agents.get("a")?.state, type).toBe("thinking");
    }
  });

  it("drops a malformed row, counts it and keeps the others", () => {
    const state = run([
      ["snapshot", { agents: { a: wire("a"), b: { agent_id: 5 } }, snapshot_incomplete: true }],
      ["envelope", null],
      ["no_such_event", { any: 1 }],
      ["constructor", {}],
    ]);
    expect([...state.agents.keys()]).toEqual(["a"]);
    expect(state.dropped).toBe(2);
    expect(state.agentsIncomplete).toBe(true);
  });

  it("accepts an agent whose name is a property of every object", () => {
    const agents = JSON.parse(`{"__proto__": ${JSON.stringify(wire("__proto__"))}}`);
    const state = run([["snapshot", { agents }]]);
    expect(state.agents.get("__proto__")?.agentId).toBe("__proto__");
  });
});

describe("transcripts", () => {
  /** After an empty history, as every connection starts. */
  const started = run([["history", { agents: {} }]]);
  const talk = (events: [string, unknown][]) => run(events, started);

  it("shows a live message to both agents and a restored one only to the named agent", () => {
    const state = run([
      ["history", { agents: { a: [message("a", "b", 1)] } }],
      ["envelope", message("a", "b", 2)],
      ["history_replay_envelope", { pane_agent_id: "b", envelope: message("a", "b", 3) }],
    ]);
    expect(pane(state, "a")).toEqual(["inter_agent_message@01", "inter_agent_message@02"]);
    expect(pane(state, "b")).toEqual(["inter_agent_message@02", "inter_agent_message@03"]);
  });

  it("starts with the history and ignores what comes before it", () => {
    const early: [string, unknown][] = [
      ["envelope", log("a", 1)],
      ["envelope", message("a", "b", 2)],
      ["history_replay_envelope", { pane_agent_id: "b", envelope: message("a", "b", 3) }],
    ];
    expect(run(early).transcripts.size).toBe(0);
    const state = run([...early, ["history", { agents: { a: [log("a", 4)] } }]]);
    expect(pane(state, "a")).toEqual(["log@04"]);
    expect(pane(state, "b")).toEqual([]);
  });

  it("gives a notice of the server to its receiver only", () => {
    const state = talk([["envelope", message("server", "b", 1)]]);
    expect([...state.transcripts.keys()]).toEqual(["b"]);
  });

  it("keeps the order of time and shows an entry once", () => {
    const state = run([
      ["history", { agents: { a: [log("a", 5), log("a", 1)] }, history_incomplete: true }],
      ["envelope", log("a", 3)],
      ["envelope", log("a", 5)],
      ["envelope", log("a", 7)],
    ]);
    expect(pane(state, "a")).toEqual(["log@01", "log@03", "log@05", "log@07"]);
    expect(state.historyIncomplete).toBe(true);
  });

  it("keeps two rows with the same time that differ in sequence, session or type", () => {
    const state = talk([
      ["envelope", log("a", 1, { seq: 2 })],
      ["envelope", log("a", 1, { seq: 1 })],
      ["envelope", log("a", 1, { seq: 1, session_id: "s2" })],
      ["envelope", wire("a", { type: "result", ts: at(1), seq: 1 })],
    ]);
    expect(state.transcripts.get("a")?.map((row) => row.seq)).toEqual([1, 1, 1, 2]);
  });

  it("tells notices of the server with one timestamp apart", () => {
    const notice = (conversation: string) =>
      message("server", "b", 1, {
        payload: { to: "b", conversation_id: conversation, kind: "inform", body: "" },
      });
    const state = talk([
      ["envelope", notice("c1")],
      ["envelope", notice("c2")],
      ["envelope", notice("c2")],
    ]);
    expect(state.transcripts.get("b")).toHaveLength(2);
  });

  it("empties one agent on a reset and fills it again", () => {
    const state = talk([
      ["envelope", message("a", "b", 1)],
      ["history_reset", { agent_id: "a", preserve_inter_agent: false }],
      ["envelope", log("a", 2)],
    ]);
    expect(pane(state, "a")).toEqual(["log@02"]);
    expect(pane(state, "b")).toEqual(["inter_agent_message@01"]);
  });

  it("keeps the current session after the watermark when the history is cleared", () => {
    const state = talk([
      ["envelope", log("a", 1, { session_id: "old" })],
      ["envelope", message("a", "b", 2)],
      ["envelope", log("a", 3)],
      ["history_cleared", { agent_id: "a", session_id: "s1", clear_watermark: at(2) }],
      ["envelope", message("b", "a", 2, { seq: 9 })],
      ["envelope", message("b", "a", 4)],
      ["envelope", log("a", 1)],
    ]);
    expect(pane(state, "a")).toEqual(["log@01", "log@03", "inter_agent_message@04"]);
    expect(pane(state, "b")).toHaveLength(3);
  });

  it("shows rows of the history and of a replay whatever their time", () => {
    const state = run([
      ["history", { agents: { a: [message("b", "a", 2)] }, clear_watermarks: { a: at(5), b: 7 } }],
      ["history_replay_envelope", { pane_agent_id: "a", envelope: message("b", "a", 3) }],
      ["envelope", message("b", "a", 5)],
      ["envelope", log("a", 4)],
    ]);
    expect(pane(state, "a")).toEqual([
      "inter_agent_message@02",
      "inter_agent_message@03",
      "log@04",
    ]);
    expect(pane(state, "b")).toEqual(["inter_agent_message@05"]);
  });

  it("leaves the divider after a session reset that clears, and everything after one that does not", () => {
    const rows: [string, unknown][] = [
      ["envelope", log("a", 1)],
      ["session_reset_started", { agent_id: "a", mode: "clear", request_id: "r2" }],
      ["envelope", divider(2, "r2", "clear")],
    ];
    expect(isResetting(talk(rows), "a")).toBe(true);
    const done = (mode: string, request: string): [string, unknown] => [
      "session_reset_completed",
      { agent_id: "a", mode, request_id: request },
    ];
    const cleared = talk([...rows, done("clear", "r2")]);
    expect(pane(cleared, "a")).toEqual(["session_boundary@02"]);
    expect(isResetting(cleared, "a")).toBe(false);
    expect(pane(talk([...rows, done("clear", "r3")]), "a")).toEqual([]);
    const older = talk([["envelope", divider(1, "r2", "new")], ...rows, done("clear", "r2")]);
    expect(pane(older, "a")).toEqual(["session_boundary@02"]);
    const fresh = talk([...rows, done("new", "r2")]);
    expect(pane(fresh, "a")).toEqual(["log@01", "session_boundary@02"]);
    const end = { agent_id: "a", mode: "clear", request_id: "r2", reason: "x" };
    expect(isResetting(talk([...rows, ["session_reset_failed", end]]), "a")).toBe(false);
  });

  it.each([["s2"], [null], ["s1"]])(
    "knows no session of an agent after a completed reset that names %s",
    (to) => {
      const report = (session: string): [string, unknown] => [
        "envelope",
        wire("a", { session_id: session }),
      ];
      const done: [string, unknown] = [
        "session_reset_completed",
        { agent_id: "a", mode: "new", request_id: "r1", to_session_id: to },
      ];
      expect(run([report("s1")]).sessions.get("a")).toBe("s1");
      expect(run([report("s1"), done]).sessions.has("a")).toBe(false);
      const line: [string, unknown] = ["envelope", log("a", 2, { session_id: "s3" })];
      expect(run([report("s1"), line, done]).sessions.has("a")).toBe(false);
      expect(run([report("s1"), done, line]).sessions.get("a")).toBe("s3");
    },
  );

  it("tells the resets of an agent apart by their request", () => {
    const reset = (event: string, id: unknown, more: object = {}): [string, unknown] => [
      `session_reset_${event}`,
      { agent_id: "a", mode: "new", request_id: id, ...more },
    ];
    const runs = (...events: [string, unknown][]) => run(events).resetRuns.get("a");
    const started = reset("started", "r1", { origin: "operator" });
    const r1 = { id: "r1", mode: "new", origin: "operator" };
    expect(runs(started)).toEqual([{ ...r1, end: null }]);
    expect(runs(started, reset("failed", "r1", { reason: "timeout" }))).toEqual([
      { ...r1, end: { failure: "timeout" } },
    ]);
    expect(runs(started, reset("failed", "r1"))?.[0]?.end).toEqual({ failure: "unknown_error" });
    // The end of another one does not end this one.
    const other = [started, reset("completed", "r0", { mode: "clear" })];
    expect(runs(...other)).toEqual([
      { id: "r0", mode: "clear", origin: null, end: { failure: null } },
      { ...r1, end: null },
    ]);
    expect(isResetting(run(other), "a")).toBe(true);
    const two = runs(
      reset("failed", "r0", { reason: "timeout" }),
      started,
      reset("completed", "r1"),
    );
    expect(two?.map(({ end }) => end?.failure)).toEqual(["timeout", null]);
    const unseen = runs(reset("failed", "r1"), reset("completed", "r2"));
    expect(unseen?.map(({ id }) => id)).toEqual(["r1", "r2"]);
    // The server runs one at a time, so the start of the next one ends one without an end.
    expect(runs(started, reset("started", "r2"))?.map(({ id }) => id)).toEqual(["r2"]);
    expect(run([started, ["agent_deleted", { agent_id: "a" }]]).resetRuns.has("a")).toBe(false);
    expect(run([reset("started", 7)]).dropped).toBe(1);
    expect(run([reset("completed", undefined)]).dropped).toBe(1);
  });

  it("removes everything of a deleted agent, also what comes later", () => {
    const all: [string, unknown][] = [
      ["snapshot", { agents: { a: wire("a") } }],
      ["directory", { entries: { a: { persona: { id: "mio", name: "Mio" } } } }],
      ["history", { agents: { a: [log("a", 1)] }, clear_watermarks: { a: at(0) } }],
      ["envelope", log("a", 1)],
      ["envelope", wire("a")],
      ["status_line", { agent_id: "a", seq: 1, head: "x", updated_at: at(1) }],
      ["wrapper_build_info", { agent_id: "a", build_version: "1", build_revision: "r" }],
      ["action_marker_changed", { agent_id: "a", markers: [], requests: [] }],
      ["session_reset_started", { agent_id: "a", mode: "new", request_id: "r" }],
      ["spawn_result", { agent_id: "a", ok: true }],
    ];
    const maps = [
      "agents",
      "directory",
      "transcripts",
      "clearWatermarks",
      "statusLines",
      "builds",
      "markers",
      "resetRuns",
      "reports",
    ] as const;
    const before = talk(all);
    const after = talk([...all, ["agent_deleted", { agent_id: "a" }]]);
    const late = talk([["agent_deleted", { agent_id: "a" }], ...all]);
    for (const name of maps) {
      expect([name, before[name]?.size]).toEqual([name, 1]);
      expect([name, after[name]?.size]).toEqual([name, 0]);
      expect([name, late[name]?.size]).toEqual([name, 0]);
    }
  });

  it("leaves what a deleted agent said in the conversation of the other one", () => {
    const state = talk([
      ["envelope", message("a", "b", 1)],
      ["agent_deleted", { agent_id: "a" }],
      ["envelope", message("a", "b", 2)],
    ]);
    expect(state.transcripts.get("b")).toHaveLength(2);
    expect([state.transcripts.has("a"), state.agents.has("a")]).toEqual([false, false]);
  });

  it("keeps the newest entries", () => {
    const rows = Array.from({ length: MAX_TRANSCRIPT + 5 }, (_, i) => log("a", 1, { seq: i + 1 }));
    const state = talk([
      ["history", { agents: { a: rows } }],
      ["envelope", log("a", 2)],
    ]);
    const kept = state.transcripts.get("a")!;
    expect(kept).toHaveLength(MAX_TRANSCRIPT);
    expect(kept[0]?.seq).toBe(7);
  });
});

describe("views that arrive on their own", () => {
  it("are unknown until they arrive", () => {
    const state = run([["snapshot", { agents: {} }]]);
    expect(state.rooms).toBeNull();
    expect(state.matters).toEqual({ kind: "unknown" });
    expect(state.statusLines).toBeNull();
    expect(state.markers).toBeNull();
    expect(state.historyReceived).toBe(false);
  });

  it("replaces the open matters and tells unavailable from none", () => {
    const row = {
      id: "m1",
      room_id: "r1",
      room_name: null,
      title: "T",
      goal: null,
      opened_at: at(1),
      closed_at: null,
    };
    const known = run([["matters_snapshot", { matters: [row, { id: 1 }] }]]);
    const open = [{ id: "m1", roomId: "r1" }];
    expect(known.matters).toMatchObject({ kind: "known", open, incomplete: true });
    expect(known.dropped).toBe(1);
    expect(run([["matters_snapshot", { unavailable: true }]], known).matters.kind).toBe(
      "unavailable",
    );
    expect(run([["matters_snapshot", { matters: [] }]], known).matters).toEqual({
      kind: "known",
      open: [],
      incomplete: false,
    });
  });

  it("applies a status line only if it is newer, also when it was cleared", () => {
    const line = (second: number, seq: number, more: object) => ({
      agent_id: "a",
      seq,
      updated_at: at(second),
      ...more,
    });
    const state = run([
      ["status_line", line(5, 2, { cleared: true })],
      ["status_line", line(4, 9, { head: "older" })],
      ["status_line", line(5, 1, { head: "same time, earlier" })],
      ["status_line_snapshot", { agents: { a: line(3, 1, { head: "old snapshot" }) } }],
    ]);
    expect(state.statusLines?.get("a")).toEqual({
      seq: 2,
      updatedAt: at(5),
      head: null,
      truncated: false,
    });
    const newer = run([["status_line", line(5, 3, { head: "new", truncated: true })]], state);
    expect(newer.statusLines?.get("a")).toMatchObject({ head: "new", truncated: true });
  });

  it("counts malformed memberships and names a persona without a pack by its id", () => {
    const state = run([
      ["rooms_snapshot", { rooms: [{ id: "r1", name: "R" }, 5], memberships: { a: "r1", b: 7 } }],
      ["directory", { entries: { a: { persona: { id: "gone" } } } }],
    ]);
    expect(state.rooms?.memberships).toEqual(new Map([["a", "r1"]]));
    expect(state.dropped).toBe(2);
    expect(state.directory?.get("a")?.displayName).toBe("gone");
  });

  const team = { id: "r1", name: "R" };
  it.each([
    { rooms: [team, { id: "r2", name: 7 }], memberships: { a: "r1" } },
    { rooms: [team], memberships: { a: "r1", b: 7 } },
    { rooms: [team], memberships: { a: "r1", b: "" } },
  ])("takes a list of rooms with one row it cannot read for incomplete: %j", (payload) => {
    const { rooms, dropped } = run([["rooms_snapshot", payload]]);
    expect(rooms?.memberships).toEqual(new Map([["a", "r1"]]));
    expect(rooms?.incomplete).toBe(true);
    expect(dropped).toBe(1);
  });

  it("reads marks and requests and leaves out kinds it does not know", () => {
    const state = run([
      [
        "action_marker_snapshot",
        {
          agents: { a: [{ id: "x", reason: "look", updated_at: at(1) }] },
          requests: { b: [{ kind: "permission" }, { kind: "from the future" }] },
        },
      ],
    ]);
    expect(state.markers?.get("a")?.markers).toHaveLength(1);
    expect(state.markers?.get("b")?.requests).toEqual(["permission"]);
  });
});

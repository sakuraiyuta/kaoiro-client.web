import { describe, expect, it } from "vitest";
import { applyEvent, emptyLobby, MAX_TRANSCRIPT } from "../src/protocol/lobby";
import type { LobbyState } from "../src/protocol/types";
import { at, log, message, wire } from "./envelope";

const run = (events: [string, unknown][], from: LobbyState = emptyLobby()) =>
  events.reduce((state, [event, payload]) => applyEvent(state, event, payload), from);

const divider = (second: number, request: string, mode: string) =>
  wire("a", { type: "session_boundary", ts: at(second), payload: { mode, request_id: request } });

const pane = (state: LobbyState, id: string) =>
  (state.transcripts.get(id) ?? []).map((row) => `${row.type}@${row.ts.slice(17, 19)}`);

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
  it("shows a live message to both agents and a restored one only to the named agent", () => {
    const state = run([
      ["envelope", message("a", "b", 1)],
      ["history_replay_envelope", { pane_agent_id: "b", envelope: message("a", "b", 2) }],
      ["history", { agents: { a: [message("a", "b", 3)] } }],
    ]);
    expect(pane(state, "a")).toEqual(["inter_agent_message@01", "inter_agent_message@03"]);
    expect(pane(state, "b")).toEqual(["inter_agent_message@01", "inter_agent_message@02"]);
  });

  it("gives a notice of the server to its receiver only", () => {
    const state = run([["envelope", message("server", "b", 1)]]);
    expect([...state.transcripts.keys()]).toEqual(["b"]);
  });

  it("merges history with rows that arrived before it, once and in order", () => {
    const state = run([
      ["envelope", log("a", 5)],
      ["envelope", log("a", 7)],
      ["history", { agents: { a: [log("a", 1), log("a", 5)] }, history_incomplete: true }],
      ["envelope", log("a", 3)],
      ["envelope", log("a", 3)],
    ]);
    expect(pane(state, "a")).toEqual(["log@01", "log@03", "log@05", "log@07"]);
    expect(state.historyIncomplete).toBe(true);
  });

  it("keeps two rows with the same time that differ in sequence, session or type", () => {
    const state = run([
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
    const state = run([
      ["envelope", notice("c1")],
      ["envelope", notice("c2")],
      ["envelope", notice("c2")],
    ]);
    expect(state.transcripts.get("b")).toHaveLength(2);
  });

  it("empties one agent on a reset and fills it again", () => {
    const state = run([
      ["envelope", message("a", "b", 1)],
      ["history_reset", { agent_id: "a", preserve_inter_agent: false }],
      ["envelope", log("a", 2)],
    ]);
    expect(pane(state, "a")).toEqual(["log@02"]);
    expect(pane(state, "b")).toEqual(["inter_agent_message@01"]);
  });

  it("keeps the current session after the watermark when the history is cleared", () => {
    const state = run([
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
      ["envelope", log("a", 1)],
      ["history", { agents: { a: [message("b", "a", 2)] }, clear_watermarks: { a: at(5), b: 7 } }],
      ["history_replay_envelope", { pane_agent_id: "a", envelope: message("b", "a", 3) }],
      ["envelope", message("b", "a", 5)],
      ["envelope", log("a", 4)],
    ]);
    expect(pane(state, "a")).toEqual([
      "log@01",
      "inter_agent_message@02",
      "inter_agent_message@03",
      "log@04",
    ]);
    expect(pane(state, "b")).toEqual(["inter_agent_message@05"]);
  });

  it("applies the watermarks of the history to live rows that came before it", () => {
    const state = run([
      ["envelope", message("b", "a", 2)],
      ["envelope", message("b", "a", 6)],
      ["history", { agents: { a: [message("b", "a", 1)] }, clear_watermarks: { a: at(5) } }],
    ]);
    expect(pane(state, "a")).toEqual(["inter_agent_message@01", "inter_agent_message@06"]);
    expect(pane(state, "b")).toEqual(["inter_agent_message@02", "inter_agent_message@06"]);
  });

  it("does not bring back a row that was cleared before the history arrived", () => {
    const state = run([
      ["envelope", message("b", "a", 1)],
      ["history_cleared", { agent_id: "a", session_id: "s1", clear_watermark: at(2) }],
      ["history", { agents: { a: [log("a", 3)] } }],
    ]);
    expect(pane(state, "a")).toEqual(["log@03"]);
  });

  it("leaves the divider after a session reset that clears, and everything after one that does not", () => {
    const rows: [string, unknown][] = [
      ["envelope", log("a", 1)],
      ["session_reset_started", { agent_id: "a", mode: "clear" }],
      ["envelope", divider(2, "r2", "clear")],
    ];
    expect(run(rows).resets.has("a")).toBe(true);
    const done = (mode: string, request: string): [string, unknown] => [
      "session_reset_completed",
      { agent_id: "a", mode, request_id: request },
    ];
    const cleared = run([...rows, done("clear", "r2")]);
    expect(pane(cleared, "a")).toEqual(["session_boundary@02"]);
    expect(cleared.resets.size).toBe(0);
    expect(pane(run([...rows, done("clear", "r3")]), "a")).toEqual([]);
    const older = run([["envelope", divider(1, "r2", "new")], ...rows, done("clear", "r2")]);
    expect(pane(older, "a")).toEqual(["session_boundary@02"]);
    const fresh = run([...rows, done("new", "r2")]);
    expect(pane(fresh, "a")).toEqual(["log@01", "session_boundary@02"]);
    const failed = run([...rows, ["session_reset_failed", { agent_id: "a", reason: "x" }]]);
    expect(failed.resets.size).toBe(0);
  });

  it("keeps how the last reset ended, until the next one starts", () => {
    const ends = (event: string, more: object = {}): [string, unknown] => [
      `session_reset_${event}`,
      { agent_id: "a", mode: "new", ...more },
    ];
    expect(run([ends("failed", { reason: "timeout" })]).resetResults.get("a")).toEqual({
      failure: "timeout",
    });
    expect(run([ends("failed")]).resetResults.get("a")).toEqual({ failure: "unknown_error" });
    expect(run([ends("completed")]).resetResults.get("a")).toEqual({ failure: null });
    expect(run([ends("completed"), ends("started")]).resetResults.has("a")).toBe(false);
    const deleted = run([ends("completed"), ["agent_deleted", { agent_id: "a" }]]);
    expect(deleted.resetResults.has("a")).toBe(false);
    expect(run([ends("started", { agent_id: 1 })]).dropped).toBe(1);
  });

  it("removes everything of a deleted agent", () => {
    const state = run([
      ["snapshot", { agents: { a: wire("a") } }],
      ["directory", { entries: { a: { persona: { id: "mio", name: "Mio" } } } }],
      ["envelope", log("a", 1)],
      ["status_line", { agent_id: "a", seq: 1, head: "x", updated_at: at(1) }],
      ["action_marker_changed", { agent_id: "a", markers: [], requests: [] }],
      ["agent_deleted", { agent_id: "a" }],
    ]);
    for (const map of [
      state.agents,
      state.directory,
      state.transcripts,
      state.statusLines,
      state.markers,
    ]) {
      expect(map?.size).toBe(0);
    }
  });

  it("keeps the newest entries", () => {
    const rows = Array.from({ length: MAX_TRANSCRIPT + 5 }, (_, i) => log("a", 1, { seq: i + 1 }));
    const state = run([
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
    expect(known.matters).toMatchObject({ kind: "known", open: [{ id: "m1", roomId: "r1" }] });
    expect(known.dropped).toBe(1);
    expect(run([["matters_snapshot", { unavailable: true }]], known).matters.kind).toBe(
      "unavailable",
    );
    expect(run([["matters_snapshot", { matters: [] }]], known).matters).toEqual({
      kind: "known",
      open: [],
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

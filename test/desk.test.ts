import { describe, expect, it } from "vitest";
import { applyEvent, emptyLobby } from "../src/protocol/lobby";
import type { Envelope, LobbyState } from "../src/protocol/types";
import { contextUse, deskOf, nameOf, teamsOf } from "../src/ui/desks";
import { parsePlace, placeLink } from "../src/ui/router.svelte";
import { itemReader, visible } from "../src/ui/transcript";
import { at, log, message, wire } from "./envelope";

const run = (events: [string, unknown][], from: LobbyState = emptyLobby()) =>
  events.reduce((state, [event, payload]) => applyEvent(state, event, payload), from);
const ids = (agents: readonly { agentId: string }[]) => agents.map((agent) => agent.agentId);

describe("teams", () => {
  const rooms = {
    rooms: [
      { id: "lobby", name: null },
      { id: "r1", name: "One" },
      { id: "r2", name: "Two" },
    ],
    memberships: { b: "r1", a: "r1", gone: "r1", off: "r1", w: "lobby", lost: "r9" },
  };
  const state = run([
    [
      "snapshot",
      {
        agents: Object.fromEntries(
          ["b", "a", "w", "lost", "new"]
            .map((id) => [id, wire(id)])
            .concat([["off", wire("off", { state: "disconnected" })]]),
        ),
      },
    ],
    [
      "directory",
      { entries: { gone: { persona: { id: "mio", name: "Mio" }, display_name: "G" } } },
    ],
    ["rooms_snapshot", rooms],
  ]);

  it("puts agents into the room the server names, and one that it left out into the lobby", () => {
    const teams = teamsOf(state);
    expect(teams.desks.map(({ room }) => room.id)).toEqual(["r1", "r2"]);
    expect(ids(teams.desks[0]!.seats)).toEqual(["a", "b", "off"]);
    expect(teams.desks[0]!.absent).toEqual(["gone"]);
    expect(ids(teams.lobby!.seats)).toEqual(["new", "w"]);
    expect(ids(teams.unplaced)).toEqual(["lost"]);
  });

  it("does not guess the desk of an agent that a list leaves out", () => {
    const at = (...events: [string, unknown][]) => deskOf(run(events, state), "new");
    expect(at()).toBe("lobby");
    const named = { ...rooms.memberships, new: "r1" };
    expect(at(["rooms_snapshot", { ...rooms, memberships: named }])).toBe("r1");
    const cut = { ...rooms, snapshot_incomplete: true };
    expect(at(["rooms_snapshot", cut])).toBeNull();
    expect(at(["rooms_snapshot", { ...cut, memberships: named }])).toBe("r1");
    // Its own row may be the one that cannot be read.
    expect(at(["rooms_snapshot", { ...rooms, memberships: { new: 7 } }])).toBeNull();
    expect(at(["agent_deleted", { agent_id: "new" }])).toBeNull();
    expect(deskOf(state, "nobody")).toBeNull();
    // It is named before it connects.
    const entries = { early: { persona: { id: "mio", name: "Mio" }, display_name: "E" } };
    expect(teamsOf(run([["directory", { entries }]], state)).lobby!.absent).toEqual(["early"]);
    // Without the directory, as for a viewer, whose list leaves out more.
    const viewer = run([
      ["snapshot", { agents: { new: wire("new"), w: wire("w") } }],
      ["rooms_snapshot", rooms],
    ]);
    expect(["new", "w"].map((id) => deskOf(viewer, id))).toEqual([null, "lobby"]);
    expect(ids(teamsOf(viewer).unplaced)).toEqual(["new"]);
  });

  it("keeps every seat in its place when a state changes or a connection is lost", () => {
    for (const change of ["thinking", "disconnected", "idle"]) {
      const later = run([["envelope", wire("a", { state: change, ts: at(9) })]], state);
      expect(ids(teamsOf(later).desks[0]!.seats)).toEqual(["a", "b", "off"]);
    }
  });

  it("says when the server cut a list", () => {
    expect(teamsOf(state).incomplete).toBe(false);
    const cut = run([["rooms_snapshot", { ...rooms, snapshot_incomplete: true }]], state);
    expect(teamsOf(cut).incomplete).toBe(true);
    const some = run([["snapshot", { agents: {}, snapshot_incomplete: true }]], state);
    expect(teamsOf(some).incomplete).toBe(true);
    const names = run([["directory", { entries: {}, directory_incomplete: true }]], state);
    expect(teamsOf(names).incomplete).toBe(true);
  });

  it("places nobody while the rooms are not known", () => {
    const teams = teamsOf(run([["snapshot", { agents: { a: wire("a") } }]]));
    expect(teams).toMatchObject({ desks: [], lobby: null });
    expect(ids(teams.unplaced)).toEqual(["a"]);
  });

  it("names agents that are only in the directory, and else by id", () => {
    expect(nameOf(state, "gone")).toBe("G");
    expect(nameOf(state, "nobody")).toBe("nobody");
  });

  it("reads the use of the context only if it is a number", () => {
    const agent = (context: unknown) =>
      run([["envelope", wire("a", { ext: { context } })]]).agents.get("a")!;
    expect(contextUse(agent({ used_percentage: 42.4 }))).toBe(42);
    expect(contextUse(agent({ used_percentage: "42" }))).toBeNull();
    expect(contextUse(agent(null))).toBeNull();
  });
});

describe("the conversation with an agent", () => {
  const itemsOf = (rows: readonly Envelope[], agentId: string) => itemReader(agentId)(rows);
  const entries = (events: unknown[]) =>
    run([["history", { agents: { a: events } }]]).transcripts.get("a")!;
  const all = { messages: true, tools: true };

  it("joins a tool call with its result", () => {
    const items = itemsOf(
      entries([
        log("a", 1, {
          payload: { kind: "tool_use", tool_name: "Bash", tool_use_id: "t", input: { c: 1 } },
        }),
        log("a", 2),
        log("a", 3, {
          payload: { kind: "tool_result", tool_use_id: "t", output: "out", truncated: true },
        }),
        log("a", 4, { payload: { kind: "tool_result", tool_use_id: "u", output: "alone" } }),
      ]),
      "a",
    );
    expect(items.map((item) => item.kind)).toEqual(["tool", "agent", "tool"]);
    expect(items[0]).toMatchObject({ name: "Bash", output: "out", cut: true });
    expect(items[2]).toMatchObject({ output: "alone" });
  });

  it("gives the same object for an entry when others arrive", () => {
    const read = itemReader("a");
    const rows = entries([
      log("a", 1),
      message("a", "b", 2),
      log("a", 3, { payload: { kind: "tool_use", tool_use_id: "t", tool_name: "x" } }),
    ]);
    const before = read(rows);
    const answer = log("a", 4, { payload: { kind: "tool_result", tool_use_id: "t", output: "o" } });
    const after = read([...rows, ...entries([answer])]);
    expect(after[0]).toBe(before[0]);
    expect(after[1]).toBe(before[1]);
    expect(before[2]).toMatchObject({ output: null });
    expect(after[2]).toMatchObject({ name: "x", output: "o" });
    expect(after).toHaveLength(3);
  });

  it("shows a result only if the turn failed", () => {
    const result = (second: number, payload: object) =>
      wire("a", { type: "result", ts: at(second), payload });
    const items = itemsOf(
      entries([
        result(1, { text: "again" }),
        result(2, { is_error: true, error_subtype: "error_max_turns", error_detail: "d" }),
      ]),
      "a",
    );
    expect(items).toMatchObject([{ kind: "error", code: "error_max_turns", text: "d" }]);
  });

  it("names the other side of a message", () => {
    const items = itemsOf(entries([message("a", "b", 1), message("c", "a", 2)]), "a");
    expect(items).toMatchObject([
      { kind: "message", outgoing: true, peer: "b" },
      { kind: "message", outgoing: false, peer: "c" },
    ]);
  });

  it("leaves out messages between agents and tools unless they are wanted", () => {
    const items = itemsOf(
      entries([
        log("a", 1, { payload: { kind: "user", text: "hi" } }),
        message("a", "b", 2),
        log("a", 3, { payload: { kind: "tool_use", tool_name: "x" } }),
        log("a", 4, { payload: { kind: "system", text: "s" } }),
        log("a", 5, { payload: { kind: "from the future", text: "?" } }),
      ]),
      "a",
    );
    const kinds = (filter: typeof all) => visible(items, filter).map((item) => item.kind);
    expect(kinds({ messages: false, tools: false })).toEqual(["operator"]);
    expect(kinds({ messages: true, tools: false })).toEqual(["operator", "message"]);
    expect(kinds(all)).toEqual(["operator", "message", "tool", "system"]);
  });
});

describe("the address of a place", () => {
  it.each([
    { desk: null, agent: null },
    { desk: "r1", agent: null },
    { desk: null, agent: "host.a" },
    { desk: "a/b #?%", agent: "x y" },
  ])("comes back as it was: %j", (place) => {
    expect(parsePlace(placeLink(place))).toEqual(place);
  });

  it.each(["", "#", "#/nowhere/x", "#/desk", "#/desk/", "#/desk/%"])("ignores %j", (hash) => {
    expect(parsePlace(hash)).toEqual({ desk: null, agent: null });
  });
});

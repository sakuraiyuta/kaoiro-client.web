import { describe, expect, it } from "vitest";
import type { Outcome } from "../src/protocol/connection";
import type { Json, LobbyState, Matter, SheetRow } from "../src/protocol/types";
import { placeReports, readingOf } from "../src/ui/reports";
import { at, wire } from "./envelope";
import { state, type Events } from "./fake-app.svelte";

const row = (agentId: string, name = agentId.toUpperCase()): SheetRow => ({
  agentId,
  displayName: name,
  reportedAt: at(1),
  revision: 1,
  reached: `reached ${agentId}`,
  next: null,
  course: [],
});

const entry = (id: string) => ({ persona: wire(id).persona, display_name: id.toUpperCase() });
const snapshot = (ids: string[], more: Json = {}): [string, unknown] => [
  "snapshot",
  { agents: Object.fromEntries(ids.map((id) => [id, wire(id)])), ...more },
];
const directory = (ids: string[], more: Json = {}): [string, unknown] => [
  "directory",
  { entries: Object.fromEntries(ids.map((id) => [id, entry(id)])), ...more },
];
const rooms = (memberships: Json): [string, unknown] => [
  "rooms_snapshot",
  { rooms: ["r1", "r2"].map((id) => ({ id, name: id })), memberships },
];
const deleted = (id: string): [string, unknown] => ["agent_deleted", { agent_id: id }];

describe("where a report stands", () => {
  const lobby = state([snapshot(["a", "b"]), rooms({ a: "r1", b: "r1" })]);
  const seated = [{ agentId: "a" }, { agentId: "b" }];
  const places = (leadId: string | null, ...rows: SheetRow[]) =>
    placeReports(lobby, "r1", rows, seated, leadId);

  it("is the paper of the lead, then the row of its seat, then a row of its own", () => {
    const placed = places("a", row("a"), row("b"), row("c"));
    expect(placed.lead?.agentId).toBe("a");
    expect([...placed.seats.keys()]).toEqual(["b"]);
    expect(placed.apart.map(({ row }) => row.agentId)).toEqual(["c"]);
  });

  it("is not the paper of a lead that has no seat", () => {
    const placed = places("c", row("a"), row("c"));
    expect(placed.lead).toBeUndefined();
    expect(placed.apart.map(({ row }) => row.agentId)).toEqual(["c"]);
    expect([...placed.seats.keys()]).toEqual(["a"]);
  });

  it("orders the rows of their own by the name in the report, then by id", () => {
    const rows = [row("z", "Ann"), row("y", "Bea"), row("x", "Ann")];
    expect(places(null, ...rows).apart.map(({ row }) => row.agentId)).toEqual(["x", "z", "y"]);
  });
});

describe("whether an agent without a seat has left the desk", () => {
  const left = (events: Events) => {
    const lobby: LobbyState = state(events);
    return placeReports(lobby, "r1", [row("c")], [], null).apart[0]!.left;
  };
  const complete = (ids: string[] = []): Events => [snapshot(ids), directory(ids)];

  it("has if it is in another room, also with a list incomplete", () => {
    expect(left([...complete(["c"]), rooms({ c: "r2" })])).toBe(true);
    expect(left([snapshot([], { snapshot_incomplete: true }), rooms({ c: "r2" })])).toBe(true);
  });

  it("has if it was deleted, also while the list of rooms still has it here", () => {
    expect(left([...complete(["c"]), rooms({ c: "r1" }), deleted("c")])).toBe(true);
    expect(left([snapshot([], { snapshot_incomplete: true }), deleted("c")])).toBe(true);
  });

  it("has if its room is not known and two complete lists do not have it", () => {
    expect(left([...complete(["d"]), rooms({})])).toBe(true);
  });

  it("has not while its room is here and only its state is missing", () => {
    expect(left([...complete(), rooms({ c: "r1" })])).toBe(false);
  });

  it("has not while its room is not known and a list has it, is cut or is missing", () => {
    expect(left([snapshot(["c"]), directory([]), rooms({})])).toBe(false);
    expect(left([snapshot([]), directory(["c"]), rooms({})])).toBe(false);
    expect(left([snapshot([]), rooms({})])).toBe(false);
    expect(left([snapshot([], { snapshot_incomplete: true }), directory([]), rooms({})])).toBe(
      false,
    );
    expect(left([snapshot([]), directory([], { directory_incomplete: true }), rooms({})])).toBe(
      false,
    );
  });
});

describe("what a reading of a closed matter brought", () => {
  const matter: Matter = {
    id: "m1",
    roomId: "r1",
    roomName: null,
    title: "T",
    goal: null,
    openedAt: at(1),
    closedAt: at(2),
  };
  const reported = (agentId: string, name = agentId.toUpperCase()): Json => ({
    agent_id: agentId,
    display_name: name,
    reported_at: at(1),
    revision: 1,
    reached: `reached ${agentId}`,
    course: [],
  });
  const done = (reply: Json): Outcome => ({ kind: "done", reply });
  const answer = (more: Json = {}): Outcome =>
    done({ target: "m1", room_id: "r1", rows: [reported("a")], ...more });
  const kind = (outcome: Outcome) => readingOf(outcome, matter).kind;

  it("is the good rows by name, once for each agent", () => {
    const rows = [
      reported("b", "Bea"),
      { agent_id: "x" },
      reported("a", "Ann"),
      reported("a", "Zed"),
    ];
    const reading = readingOf(answer({ rows }), matter);
    expect(reading.kind === "rows" && reading.rows.map(({ displayName }) => displayName)).toEqual([
      "Ann",
      "Bea",
    ]);
  });

  it("is none for an answer for this matter with no rows", () => {
    expect(kind(answer({ rows: [] }))).toBe("none");
  });

  it.each([
    ["no good row", answer({ rows: [{ agent_id: "a" }] })],
    ["no list", answer({ rows: undefined })],
    ["another target", answer({ target: "m2" })],
    ["another room", answer({ room_id: "r2" })],
    ["a refusal", { kind: "refused", reason: "forbidden" } satisfies Outcome],
    ["no answer in time", { kind: "unconfirmed" } satisfies Outcome],
  ])("cannot be read with %s", (_, outcome) => {
    expect(kind(outcome)).toBe("failed");
  });
});

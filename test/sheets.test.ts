import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Connection, type PushReply, type TransportHandlers } from "../src/protocol/connection";
import { emptyLobby } from "../src/protocol/lobby";
import { sheetOf } from "../src/protocol/sheets";
import type { Json, LobbyState } from "../src/protocol/types";
import { at, wire } from "./envelope";

interface Push {
  event: string;
  payload: Json;
  answer: (reply: PushReply) => void;
}

class FakeTransport {
  pushes: Push[] = [];
  constructor(readonly on: TransportHandlers) {}
  push(event: string, payload: Json): Promise<PushReply> {
    return new Promise((answer) => this.pushes.push({ event, payload, answer }));
  }
  offer(): "sent" {
    return "sent";
  }
  close(): void {}
}

const SHEETS = { action_marker: "v1", state_sheet: "v1", matters: "v1" };

let transports: FakeTransport[];
let connection: Connection;
let ticketFails: boolean;

beforeEach(() => {
  vi.useFakeTimers();
  transports = [];
  ticketFails = false;
  connection = new Connection({
    open: (_ticket, handlers) => {
      const transport = new FakeTransport(handlers);
      transports.push(transport);
      return transport;
    },
    fetchTicket: () =>
      Promise.resolve(ticketFails ? { kind: "failed" } : { kind: "ticket", ticket: "t" }),
    onChange: () => {},
    onUnauthorized: () => {},
    random: () => 0,
  });
});
afterEach(() => {
  connection.stop();
  vi.useRealTimers();
});

const flush = () => vi.advanceTimersByTimeAsync(0);
const last = () => transports.at(-1)!;
const emit = (name: string, payload: object) => last().on.event(name, payload as Json);
const lobby = (): LobbyState => connection.view.lobby!;

const matter = (roomId: string, id: string, more: Json = {}) => ({
  id,
  room_id: roomId,
  room_name: null,
  title: "T",
  goal: null,
  opened_at: at(1),
  closed_at: null,
  ...more,
});
/** The open matters, by the id of their room. A broken row makes the list incomplete. */
const matters = (open: Record<string, string> = {}, broken = false) =>
  emit("matters_snapshot", {
    matters: [
      ...Object.entries(open).map(([room, id]) => matter(room, id)),
      ...(broken ? [{}] : []),
    ],
  });
const noMatters = () => emit("matters_snapshot", { unavailable: true });
const rooms = (...ids: string[]) =>
  emit("rooms_snapshot", { rooms: ids.map((id) => ({ id, name: id })), memberships: {} });

const reads = (transport = last()) =>
  transport.pushes.filter(({ event }) => event === "read_state_sheet");
const askedFor = () => reads().map(({ payload }) => payload.room_id);
const readOf = (room: string) =>
  reads()
    .filter(({ payload }) => payload.room_id === room)
    .at(-1)!;
const idOf = (room: string) => readOf(room).payload.request_id as string;

const row = (agentId: string, more: Json = {}) => ({
  agent_id: agentId,
  display_name: agentId.toUpperCase(),
  reported_at: at(1),
  revision: 1,
  reached: `${agentId} reached`,
  course: [],
  ...more,
});
const give = (room: string, target: string, list: unknown[] = [row("a")], id = idOf(room)) =>
  emit("state_sheet_snapshot", { room_id: room, request_id: id, target, rows: list });
const gone = (more: object) => emit("state_sheet_snapshot", { unavailable: true, ...more });
const change = (room: string, target: string, author: string, removed: unknown = []) =>
  emit("state_sheet_changed", {
    room_id: room,
    target,
    removed,
    row: row(author, { revision: 2 }),
  });
const reset = () => emit("state_sheet_reset", {});

/** The agents of the rows of a room, or the state it is in without rows. */
function shown(room: string): string[] | string {
  const sheet = sheetOf(lobby(), room);
  return sheet.kind === "ready" ? sheet.rows.map(({ agentId }) => agentId) : sheet.kind;
}

const refuse = async (push: Push) => {
  push.answer({ kind: "error", reply: { reason: "forbidden" } });
  await flush();
};
const miss = async (push: Push) => {
  push.answer({ kind: "timeout" });
  await flush();
};
const take = async (push: Push) => {
  push.answer({ kind: "ok", reply: {} });
  await flush();
};

function join(capabilities: Json = SHEETS): void {
  last().on.joined(capabilities);
  emit("snapshot", { agents: { a: wire("a") } });
  vi.advanceTimersByTime(1_000);
}

/** A live connection with the room r1 and a matter m1 in it, if not said otherwise. */
async function live(open: Record<string, string> = { r1: "m1" }): Promise<void> {
  connection.start();
  await flush();
  join();
  rooms("r1");
  matters(open);
}

/** The next connection, up to the moment before its join. */
async function again(): Promise<void> {
  connection.replace();
  await flush();
}

function orders<T>(items: T[]): T[][] {
  if (items.length < 2) return [items];
  return items.flatMap((first, at) =>
    orders(items.filter((_, other) => other !== at)).map((rest) => [first, ...rest]),
  );
}

describe("what is asked for", () => {
  it.each([
    ["state_sheet", { matters: "v1" }],
    ["matters", { state_sheet: "v1" }],
    ["both", {}],
    [
      "the reply of the production server at fc71b06c",
      {
        action_marker: "v1",
        action_marker_clear: "v1",
        client_list: "v1",
        delivery_policy_control: "v1",
        matters: "v1",
        operator_questions: "v1",
        restore_cwd: "v1",
      },
    ],
  ])("is nothing without %s", async (_name, capabilities) => {
    connection.start();
    await flush();
    join(capabilities);
    rooms("r1");
    matters({ r1: "m1" });
    reset();
    expect(connection.view.phase).toBe("live");
    expect(last().pushes).toEqual([]);
    expect(lobby().sheets.rooms.size).toBe(0);
  });

  const START = () => emit("history", { agents: {} });
  const steps = {
    join: () => last().on.joined(SHEETS),
    snapshot: () => emit("snapshot", { agents: {} }),
    matters: () => matters({ r1: "m1" }),
    rooms: () => rooms("r1"),
  };

  it.each(orders(Object.keys(steps) as (keyof typeof steps)[]))(
    "asks once for each room: %s, %s, %s, %s",
    async (...order) => {
      connection.start();
      await flush();
      START();
      const done = new Set<string>();
      for (const step of order) {
        steps[step]();
        done.add(step);
        expect(askedFor()).toEqual(done.size === order.length ? ["lobby", "r1"] : []);
      }
      const ids = reads().map(({ payload }) => payload.request_id as string);
      expect(new Set(ids).size).toBe(2);
      for (const [at, { payload }] of reads().entries()) {
        expect(payload).toEqual({ room_id: askedFor()[at], request_id: ids[at], version: "0" });
        expect(ids[at]).toMatch(
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
        );
      }
    },
  );

  // As above, but the start stays incomplete for longer than it is waited for.
  it.each(orders(["matters", "rooms"] as const))(
    "asks for what can be asked for, when the rest comes late: %s, %s",
    async (...order) => {
      connection.start();
      await flush();
      join();
      expect(connection.view.phase).toBe("live");
      expect(askedFor()).toEqual([]);
      steps[order[0]!]();
      expect(askedFor()).toEqual(order[0] === "matters" ? ["lobby"] : []);
      steps[order[1]!]();
      expect(askedFor()).toEqual(["lobby", "r1"]);
    },
  );

  it("asks for a room when it comes into the list", async () => {
    await live();
    rooms("r1", "r2");
    expect(askedFor()).toEqual(["lobby", "r1", "r2"]);
    rooms("r1", "r2");
    matters({ r1: "m1" });
    expect(askedFor()).toEqual(["lobby", "r1", "r2"]);
  });

  it("asks for no room before it is known whether it has a matter", async () => {
    connection.start();
    await flush();
    join();
    rooms("r1");
    expect(askedFor()).toEqual([]);
    noMatters();
    expect(askedFor()).toEqual([]);
    expect(shown("r1")).toBe("unconfirmed");
    matters();
    expect(askedFor()).toEqual(["lobby", "r1"]);
  });

  it("does not know the matter of a room that a broken list does not name", async () => {
    await live({ r1: "m1" });
    rooms("r1", "r2");
    give("r2", "none:room:r2");
    const before = readOf("r2");
    matters({ r1: "m1" }, true);
    expect([shown("r1"), shown("r2"), shown("lobby")]).toEqual([
      "unconfirmed",
      "unconfirmed",
      "unconfirmed",
    ]);
    give("r1", "m1");
    expect(shown("r1")).toEqual(["a"]);
    give("r2", "none:room:r2", [row("a")], before.payload.request_id as string);
    expect(shown("r2")).toBe("unconfirmed");
    expect(askedFor()).toEqual(["lobby", "r1", "r2"]);
    matters({ r1: "m1" });
    expect(askedFor()).toEqual(["lobby", "r1", "r2", "lobby", "r2"]);
    expect(shown("r1")).toEqual(["a"]);
  });

  it("asks again for another matter, none, or the first, and not for a new title", async () => {
    await live({});
    const count = () => reads().filter(({ payload }) => payload.room_id === "r1").length;
    expect(count()).toBe(1);
    matters({ r1: "m1" });
    expect(count()).toBe(2);
    emit("matters_snapshot", { matters: [matter("r1", "m1", { title: "New", goal: "g" })] });
    expect(count()).toBe(2);
    matters({ r1: "m2" });
    expect(count()).toBe(3);
    matters();
    expect(count()).toBe(4);
    expect(askedFor().filter((room) => room === "lobby")).toHaveLength(1);
  });

  it("asks again after a reset, once for each room that can be asked for", async () => {
    await live();
    give("r1", "m1");
    gone({});
    matters({ r1: "m2" });
    rooms("r1", "r2");
    expect([shown("r1"), shown("r2"), shown("lobby")]).toEqual([
      "unavailable",
      "unavailable",
      "unavailable",
    ]);
    expect(askedFor()).toEqual(["lobby", "r1"]);
    reset();
    expect(askedFor()).toEqual(["lobby", "r1", "lobby", "r1", "r2"]);
    expect(shown("r1")).toBe("unconfirmed");
    reset();
    expect(askedFor()).toHaveLength(8);
  });

  it("asks after a reset only when the matters are known", async () => {
    await live();
    noMatters();
    reset();
    expect(askedFor()).toEqual(["lobby", "r1"]);
    matters();
    expect(askedFor()).toEqual(["lobby", "r1", "lobby", "r1"]);
    matters({ r1: "m1" }, true);
    reset();
    expect(askedFor().slice(4)).toEqual(["r1", "r1"]);
  });

  it("asks nothing again by time or after a failure, and makes no new connection", async () => {
    await live();
    await refuse(readOf("lobby"));
    await miss(readOf("r1"));
    await vi.advanceTimersByTimeAsync(3_600_000);
    rooms("r1");
    matters({ r1: "m1" });
    emit("status_line_snapshot", { agents: {} });
    expect(reads()).toHaveLength(2);
    expect(transports).toHaveLength(1);
    expect(connection.view.phase).toBe("live");
  });
});

describe("the reply to a request", () => {
  it("says nothing by being taken, and the rows are waited for without a limit", async () => {
    await live();
    await take(readOf("r1"));
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(shown("r1")).toBe("unconfirmed");
    give("r1", "m1");
    expect(shown("r1")).toEqual(["a"]);
  });

  it("makes the room not available if it is a refusal, and ends the request", async () => {
    await live();
    await refuse(readOf("r1"));
    expect(shown("r1")).toBe("unavailable");
    give("r1", "m1");
    expect(shown("r1")).toBe("unavailable");
  });

  it("keeps the request open if none came in time", async () => {
    await live();
    await miss(readOf("r1"));
    expect(shown("r1")).toBe("unavailable");
    give("r1", "m1");
    expect(shown("r1")).toEqual(["a"]);
  });
});

describe("rows", () => {
  it.each([
    ["the open matter", { r1: "m1" }, "m1", true],
    ["another matter", { r1: "m1" }, "m2", false],
    ["none while one is open", { r1: "m1" }, "none:room:r1", false],
    ["a closed matter while one is open", { r1: "m1" }, "none:closed:m0", false],
    ["a room without a closed matter", {}, "none:room:r1", true],
    ["another room", {}, "none:room:r2", false],
    ["after a closed matter", {}, "none:closed:m0", true],
    ["a closed matter without an id", {}, "none:closed:", false],
    ["a matter while none is open", {}, "m1", false],
  ])("fit or do not: %s", async (_name, open, target, fits) => {
    await live(open);
    give("r1", target);
    expect(shown("r1")).toEqual(fits ? ["a"] : "unconfirmed");
  });

  it("can be none", async () => {
    await live();
    give("r1", "m1", []);
    expect(shown("r1")).toEqual([]);
  });

  it("of a new matter count once the list has it", async () => {
    await live();
    const old = idOf("r1");
    give("r1", "m2");
    expect(shown("r1")).toBe("unconfirmed");
    matters({ r1: "m2" });
    expect(idOf("r1")).not.toBe(old);
    give("r1", "m2", [row("a")], old);
    expect(shown("r1")).toBe("unconfirmed");
    give("r1", "m2");
    expect(shown("r1")).toEqual(["a"]);
  });

  it("are kept with what each says, and without the rest", async () => {
    await live();
    const step = { name: "one", state: "done", note: "n", extra: 1 };
    const full = row("a", { next: "then", course: [step], text: "rendering", extra: 1 });
    give("r1", "m1", [full, row("b", { course: [{ name: "two", state: "planned" }] })]);
    const sheet = sheetOf(lobby(), "r1");
    expect(sheet).toEqual({
      kind: "ready",
      target: "m1",
      rows: [
        {
          agentId: "a",
          displayName: "A",
          reportedAt: at(1),
          revision: 1,
          reached: "a reached",
          next: "then",
          course: [{ name: "one", state: "done", note: "n" }],
        },
        {
          agentId: "b",
          displayName: "B",
          reportedAt: at(1),
          revision: 1,
          reached: "b reached",
          next: null,
          course: [{ name: "two", state: "planned", note: null }],
        },
      ],
    });
    expect(lobby().dropped).toBe(0);
  });

  const step = { name: "one", state: "active" };
  it.each([
    ["no object", "x"],
    ["no id of an agent", row("b", { agent_id: "" })],
    ["no name", row("b", { display_name: undefined })],
    ["no time", row("b", { reported_at: 1 })],
    ["nothing reached", row("b", { reached: null })],
    ["revision 0", row("b", { revision: 0 })],
    ["a broken revision", row("b", { revision: 1.5 })],
    ["a revision as text", row("b", { revision: "1" })],
    ["next as null", row("b", { next: null })],
    ["no course", row("b", { course: undefined })],
    ["a step without a name", row("b", { course: [{ state: "done" }] })],
    ["a wrong state of a step", row("b", { course: [step, { name: "x", state: "open" }] })],
    ["a note as null", row("b", { course: [{ ...step, note: null }] })],
    ["a second row of one agent", row("a", { reached: "again" })],
  ])("leave out a row with %s", async (_name, bad) => {
    await live();
    give("r1", "m1", [row("a"), bad, row("c")]);
    expect(shown("r1")).toEqual(["a", "c"]);
    expect(lobby().dropped).toBe(1);
    const sheet = sheetOf(lobby(), "r1");
    expect(sheet.kind === "ready" && sheet.rows[0]!.reached).toBe("a reached");
  });

  it.each([
    ["no room", { room_id: undefined }],
    ["no request", { request_id: undefined }],
    ["no target", { target: 1 }],
    ["no rows", { rows: null }],
  ])("are not a list with %s", async (_name, wrong) => {
    await live();
    const full = { room_id: "r1", request_id: idOf("r1"), target: "m1", rows: [row("a")] };
    emit("state_sheet_snapshot", { ...full, ...wrong });
    expect(shown("r1")).toBe("unconfirmed");
    expect(lobby().dropped).toBe(1);
    emit("state_sheet_snapshot", full);
    expect(shown("r1")).toEqual(["a"]);
  });

  it("stay with an agent that disconnects, moves or is deleted", async () => {
    await live();
    give("r1", "m1", [row("a"), row("__proto__", { display_name: "__proto__" })]);
    emit("envelope", wire("a", { state: "disconnected" }));
    emit("rooms_snapshot", { rooms: [{ id: "r1", name: "r1" }], memberships: { a: "lobby" } });
    emit("agent_deleted", { agent_id: "a" });
    expect(shown("r1")).toEqual(["a", "__proto__"]);
  });
});

describe("what says that a sheet is not available", () => {
  it("does so for the open request", async () => {
    await live();
    gone({ room_id: "r1", request_id: "other" });
    expect(shown("r1")).toBe("unconfirmed");
    gone({ room_id: "r1", request_id: idOf("r1") });
    expect([shown("r1"), shown("lobby")]).toEqual(["unavailable", "unconfirmed"]);
    give("r1", "m1");
    expect(shown("r1")).toBe("unavailable");
  });

  it("does so for the target that is kept", async () => {
    await live();
    gone({ room_id: "r1", target: "m1" });
    expect(shown("r1")).toBe("unconfirmed");
    give("r1", "m1");
    gone({ room_id: "r1", target: "m2" });
    gone({ room_id: "r2", target: "m1" });
    expect(shown("r1")).toEqual(["a"]);
    gone({ room_id: "r1", target: "m1" });
    expect(shown("r1")).toBe("unavailable");
  });

  it("does so for all rooms, also those to come, until a reset", async () => {
    connection.start();
    await flush();
    gone({});
    join();
    rooms("r1");
    matters();
    expect(askedFor()).toEqual([]);
    reset();
    expect(askedFor()).toEqual(["lobby", "r1"]);
    const old = idOf("r1");
    give("lobby", "none:room:lobby");
    gone({});
    expect([shown("r1"), shown("lobby")]).toEqual(["unavailable", "unavailable"]);
    give("r1", "none:room:r1", [row("a")], old);
    noMatters();
    matters();
    rooms("r1", "r2");
    expect(askedFor()).toEqual(["lobby", "r1"]);
    expect(shown("r2")).toBe("unavailable");
    reset();
    expect(askedFor().slice(2)).toEqual(["lobby", "r1", "r2"]);
    give("r1", "none:room:r1", [row("a")], old);
    expect(shown("r1")).toBe("unconfirmed");
  });

  it.each([
    ["state_sheet alone", { state_sheet: "v1" }],
    ["matters alone", { matters: "v1" }],
    ["neither", {}],
  ])("is not kept from before a join with %s, nor after it", async (_name, capabilities) => {
    connection.start();
    await flush();
    gone({});
    join(capabilities);
    expect(lobby().sheets).toEqual(emptyLobby().sheets);
    gone({});
    expect(lobby().sheets).toEqual(emptyLobby().sheets);
  });

  it.each([
    ["a room alone", { room_id: "r1" }],
    ["a request alone", { request_id: "x" }],
    ["a target alone", { target: "m1" }],
    ["a request and a target", { request_id: "x", target: "m1" }],
    ["all three", { room_id: "r1", request_id: "x", target: "m1" }],
    ["a room that is no text", { room_id: 1, request_id: "x" }],
    ["a request that is null", { room_id: "r1", request_id: null }],
    ["a target that is no text", { room_id: "r1", target: {} }],
  ])("is malformed with %s, and changes nothing", async (_name, named) => {
    await live();
    give("r1", "m1");
    const before = lobby().sheets;
    gone(named);
    expect(lobby().sheets).toBe(before);
    expect(lobby().dropped).toBe(1);
  });
});

describe("a change", () => {
  it("is nothing before the rows are there", async () => {
    await live();
    change("r1", "m1", "b");
    change("r2", "m1", "b");
    change("r1", "m2", "b");
    expect(shown("r1")).toBe("unconfirmed");
    expect(reads()).toHaveLength(2);
  });

  it("takes out the removed and the author, and puts in the new row", async () => {
    await live();
    give("r1", "m1", [row("a"), row("b"), row("c")]);
    change("r1", "m1", "a");
    expect(shown("r1")).toEqual(["b", "c", "a"]);
    change("r1", "m1", "d", ["b"]);
    expect(shown("r1")).toEqual(["c", "a", "d"]);
    change("r1", "m1", "c", ["c", "d"]);
    expect(shown("r1")).toEqual(["a", "c"]);
  });

  it("for another target asks for the room again", async () => {
    await live();
    give("r1", "m1");
    const old = idOf("r1");
    change("r1", "m2", "b");
    expect(shown("r1")).toBe("unconfirmed");
    expect(askedFor()).toEqual(["lobby", "r1", "r1"]);
    expect(idOf("r1")).not.toBe(old);
    give("r1", "m1");
    expect(shown("r1")).toEqual(["a"]);
  });

  it.each([
    ["a list removed with no text", { removed: ["a", 1] }],
    ["no list removed", { removed: "a" }],
    ["a broken row", { row: row("b", { revision: 0 }) }],
    ["no target", { target: null }],
    ["no room", { room_id: undefined }],
  ])("is left out as a whole with %s", async (_name, wrong) => {
    await live();
    give("r1", "m1");
    const before = lobby().sheets;
    const full = { room_id: "r1", target: "m1", removed: ["a"], row: row("b") };
    emit("state_sheet_changed", { ...full, ...wrong });
    expect(lobby().sheets).toBe(before);
    expect(lobby().dropped).toBe(1);
  });
});

describe("a request that has ended", () => {
  /** Ends the open request of r1, whose push is given. */
  const ends: [string, (first: Push) => void | Promise<void>][] = [
    ["its rows were kept", () => give("r1", "m1", [row("z")])],
    ["it was refused", refuse],
    [
      "it was said to be not available",
      ({ payload }) => gone({ room_id: "r1", request_id: payload.request_id }),
    ],
    ["all were said to be not available", () => gone({})],
    ["a reset came", () => reset()],
    ["another matter opened", () => matters({ r1: "m2" })],
    [
      "the room left the list and came back",
      () => {
        rooms();
        rooms("r1");
      },
    ],
    [
      "the matters were not available for a time",
      () => {
        noMatters();
        matters({ r1: "m1" });
      },
    ],
    [
      "a broken list left its matter out",
      () => {
        matters({}, true);
        matters({ r1: "m1" });
      },
    ],
  ];

  it.each(ends)("changes nothing: %s", async (name, end) => {
    await live();
    const first = readOf("r1");
    const id = first.payload.request_id as string;
    await end(first);
    const after = lobby().sheets;
    give("r1", "m1", [row("late")], id);
    gone({ room_id: "r1", request_id: id });
    expect(lobby().sheets).toBe(after);
    // The answer to a push comes once.
    if (name !== "it was refused") await miss(first);
    expect(lobby().sheets).toBe(after);
  });

  // These ends make a newer request, which a late reply to the old one must not touch.
  it.each(ends.slice(4))("is not refused or missed any more: %s", async (name, end) => {
    const target = name === "another matter opened" ? "m2" : "m1";
    for (const late of [refuse, miss]) {
      await live();
      const first = readOf("r1");
      await end(first);
      expect(readOf("r1")).not.toBe(first);
      await late(first);
      expect(shown("r1")).toBe("unconfirmed");
      give("r1", target);
      expect(shown("r1")).toEqual(["a"]);
      connection.stop();
    }
  });

  it("is not taken for a later time without a matter", async () => {
    await live({});
    const first = readOf("r1");
    matters({ r1: "m1" });
    matters();
    give("r1", "none:room:r1", [row("late")], first.payload.request_id as string);
    await miss(first);
    expect(shown("r1")).toBe("unconfirmed");
    give("r1", "none:closed:m1");
    expect(shown("r1")).toEqual(["a"]);
  });
});

describe("the end of the connection", () => {
  it("takes the sheets at once and leaves the other lists", async () => {
    await live();
    rooms("r1", "r2");
    give("r1", "m1");
    const open = readOf("r2");
    const old = last();
    ticketFails = true;
    old.on.ended();
    expect(connection.view.phase).toBe("waiting");
    expect(lobby().sheets).toEqual(emptyLobby().sheets);
    expect(lobby().rooms?.rooms).toHaveLength(2);
    expect(lobby().agents.size).toBe(1);
    expect(connection.view.staleSince).not.toBeNull();
    await vi.advanceTimersByTimeAsync(60_000);
    old.on.event("state_sheet_snapshot", {
      room_id: "r2",
      request_id: open.payload.request_id,
      target: "none:room:r2",
      rows: [row("a")],
    });
    await refuse(open);
    expect(lobby().sheets).toEqual(emptyLobby().sheets);
  });

  it("also takes the word that no sheet is available", async () => {
    await live();
    gone({});
    last().on.ended();
    expect(lobby().sheets).toEqual(emptyLobby().sheets);
  });

  it.each([
    ["a replaced connection", () => connection.replace()],
    [
      "a logout and another login",
      () => {
        connection.stop();
        connection.start();
      },
    ],
  ])("starts without sheets and asks, after %s", async (_name, restart) => {
    await live();
    give("r1", "m1");
    const open = readOf("lobby");
    const id = open.payload.request_id as string;
    restart();
    await flush();
    join();
    rooms("r1");
    matters({ r1: "m1" });
    expect(askedFor()).toEqual(["lobby", "r1"]);
    give("lobby", "none:room:lobby", [row("late")], id);
    gone({ room_id: "lobby", request_id: id });
    await refuse(open);
    expect([shown("r1"), shown("lobby")]).toEqual(["unconfirmed", "unconfirmed"]);
  });

  it("leaves nothing to a viewer", async () => {
    await live();
    give("r1", "m1");
    await again();
    expect(lobby().sheets).toEqual(emptyLobby().sheets);
    join({});
    rooms("r1");
    matters({ r1: "m1" });
    expect(reads()).toEqual([]);
    expect(lobby().sheets).toEqual(emptyLobby().sheets);
  });
});

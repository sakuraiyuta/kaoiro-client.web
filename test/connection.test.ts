import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Connection,
  REQUEST_TIMEOUT_MS,
  type PushReply,
  type TicketResult,
  type TransportHandlers,
} from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import { child, wire } from "./envelope";

class FakeTransport {
  closed = false;
  pushes: { event: string; payload: Json; answer: (reply: PushReply) => void }[] = [];
  constructor(
    readonly ticket: string,
    readonly on: TransportHandlers,
  ) {}
  push(event: string, payload: Json): Promise<PushReply> {
    return new Promise((answer) => this.pushes.push({ event, payload, answer }));
  }
  offer(): "sent" {
    return "sent";
  }
  close(): void {
    this.closed = true;
  }
  goLive(agent = "a"): void {
    this.on.joined({ action_marker: "v1" });
    this.on.event("snapshot", { agents: { [agent]: wire(agent) } });
    vi.advanceTimersByTime(1_000);
  }
}

let transports: FakeTransport[];
let ticket: () => Promise<TicketResult>;
const onUnauthorized = vi.fn();
const flush = () => vi.advanceTimersByTimeAsync(0);
const last = () => transports.at(-1)!;

function create(): Connection {
  return new Connection({
    open: (value, handlers) => {
      const transport = new FakeTransport(value, handlers);
      transports.push(transport);
      return transport;
    },
    fetchTicket: () => ticket(),
    onChange: () => {},
    onUnauthorized,
    random: () => 0,
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  onUnauthorized.mockReset();
  transports = [];
  let count = 0;
  ticket = () => Promise.resolve({ kind: "ticket", ticket: `t${++count}` });
});
afterEach(() => vi.useRealTimers());

async function live(): Promise<Connection> {
  const connection = create();
  connection.start();
  await flush();
  last().goLive();
  return connection;
}

it("keeps the end of a turn while the link is lost, and forgets it on a new one", async () => {
  const connection = await live();
  const report = (state: string) => last().on.event("envelope", wire("a", { state }));
  report("done");
  report("waiting_input");
  last().on.ended();
  expect(connection.view.lobby!.ends.has("a")).toBe(true);
  await vi.advanceTimersByTimeAsync(2_000);
  last().on.joined({ action_marker: "v1" });
  last().on.event("snapshot", { agents: { a: wire("a", { state: "waiting_input" }) } });
  vi.advanceTimersByTime(1_000);
  expect(connection.view.phase).toBe("live");
  expect(connection.view.lobby!.ends.size).toBe(0);
});

describe("becoming live", () => {
  it("goes live and asks for a state sheet without native randomUUID", async () => {
    vi.stubGlobal("crypto", {
      getRandomValues: crypto.getRandomValues.bind(crypto),
    });
    const connection = create();
    try {
      connection.start();
      await flush();
      last().on.joined({ matters: "v1", state_sheet: "v1" });
      last().on.event("snapshot", { agents: {} });
      last().on.event("rooms_snapshot", { rooms: [], memberships: {} });
      last().on.event("matters_snapshot", { matters: [] });
      expect(connection.view.phase).toBe("live");
      expect(last().pushes).toMatchObject([
        {
          event: "read_state_sheet",
          payload: {
            request_id: expect.stringMatching(
              /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
            ),
          },
        },
      ]);
    } finally {
      connection.stop();
      vi.unstubAllGlobals();
    }
  });

  it("needs the join and a well-formed snapshot, in either order", async () => {
    const connection = create();
    connection.start();
    await flush();
    last().on.event("snapshot", { agents: "broken" });
    last().on.joined({ matters: "v1" });
    last().on.event("rooms_snapshot", { rooms: [], memberships: {} });
    last().on.event("matters_snapshot", { matters: [] });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(connection.view.phase).toBe("connecting");
    last().on.event("snapshot", { agents: {} });
    expect(connection.view.phase).toBe("live");
    expect(connection.view.capabilities).toEqual({ matters: "v1" });
    expect(connection.view.lobby?.rooms).not.toBeNull();

    connection.replace();
    await flush();
    last().on.event("snapshot", { agents: {} });
    last().on.event("rooms_snapshot", { rooms: [], memberships: {} });
    expect(connection.view.phase).toBe("connecting");
    last().on.joined({});
    expect(connection.view.phase).toBe("live");
  });

  const ALL = { action_marker: "v1", matters: "v1", operator_questions: "v1" };
  const PARTS: Record<string, [Json, Json]> = {
    rooms_snapshot: [{ rooms: [], memberships: {} }, { rooms: "broken" }],
    history: [{ agents: {} }, { agents: "broken" }],
    matters_snapshot: [{ matters: [] }, { matters: "broken" }],
    operator_questions_snapshot: [{ questions: [] }, { questions: "broken" }],
  };
  it.each(Object.keys(PARTS))(
    "keeps the old state until %s is there, for a second",
    async (late) => {
      const connection = await live();
      connection.replace();
      await flush();
      last().on.joined(ALL);
      last().on.event("snapshot", { agents: { b: wire("b") } });
      for (const name of Object.keys(PARTS))
        if (name !== late) last().on.event(name, PARTS[name]![0]);
      await vi.advanceTimersByTimeAsync(600);
      last().on.event("envelope", wire("c"));
      expect(connection.view.phase).toBe("connecting");
      expect([...connection.view.lobby!.agents.keys()]).toEqual(["a"]);
      const early = vi.getTimerCount();
      await vi.advanceTimersByTimeAsync(399);
      expect(connection.view.phase).toBe("connecting");
      await vi.advanceTimersByTimeAsync(1);
      expect(connection.view.phase).toBe("live");
      expect([...connection.view.lobby!.agents.keys()]).toEqual(["b", "c"]);
      expect(early).toBe(1);

      connection.replace();
      await flush();
      last().on.joined(ALL);
      last().on.event("snapshot", { agents: { b: wire("b") } });
      for (const name of Object.keys(PARTS))
        if (name !== late) last().on.event(name, PARTS[name]![0]);
      expect(connection.view.phase).toBe("connecting");
      last().on.event(late, PARTS[late]![0]);
      expect(connection.view.phase).toBe("live");
      // Nothing is left of the second: the page does not get the same state again.
      expect(vi.getTimerCount()).toBe(0);
      const { view } = connection;
      await vi.advanceTimersByTimeAsync(1_000);
      expect(connection.view).toBe(view);
    },
  );

  it("goes on with the same attempt and the same second when asked to try again", async () => {
    const connection = await live();
    connection.replace();
    await flush();
    last().on.joined(ALL);
    last().on.event("snapshot", { agents: { b: wire("b") } });
    await vi.advanceTimersByTimeAsync(500);
    connection.retryNow();
    await vi.advanceTimersByTimeAsync(499);
    expect(connection.view.phase).toBe("connecting");
    expect(transports).toHaveLength(2);
    expect(last().closed).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(connection.view.phase).toBe("live");
    expect([...connection.view.lobby!.agents.keys()]).toEqual(["b"]);
    expect(transports).toHaveLength(2);
  });

  it.each(Object.keys(PARTS))("does not take a broken %s for the start", async (late) => {
    const connection = create();
    connection.start();
    await flush();
    last().on.joined(ALL);
    last().on.event("snapshot", { agents: {} });
    for (const name of Object.keys(PARTS))
      last().on.event(name, PARTS[name]![name === late ? 1 : 0]);
    expect(connection.view.phase).toBe("connecting");
    last().on.event(late, PARTS[late]![0]);
    expect(connection.view.phase).toBe("live");
  });

  it("takes for an answer that the matters and the questions are unavailable", async () => {
    const connection = create();
    connection.start();
    await flush();
    last().on.joined(ALL);
    last().on.event("snapshot", { agents: {} });
    for (const name of ["rooms_snapshot", "history"]) last().on.event(name, PARTS[name]![0]);
    last().on.event("matters_snapshot", { unavailable: true });
    expect(connection.view.phase).toBe("connecting");
    last().on.event("operator_questions_snapshot", { unavailable: true });
    expect(connection.view.phase).toBe("live");
  });

  it.each([
    [{}, ["rooms_snapshot"]],
    [{ matters: "v1" }, ["rooms_snapshot", "matters_snapshot"]],
    [{ action_marker: "v1" }, ["rooms_snapshot", "history"]],
  ])("waits only for what the join promised: %j", async (capabilities, names) => {
    const connection = create();
    connection.start();
    await flush();
    last().on.joined(capabilities);
    last().on.event("snapshot", { agents: {} });
    for (const name of names) {
      expect(connection.view.phase).toBe("connecting");
      last().on.event(name, PARTS[name]![0]);
    }
    expect(connection.view.phase).toBe("live");
  });

  it("counts the second from when the join and the snapshot are both there, also at the end", async () => {
    const connection = create();
    connection.start();
    await flush();
    last().on.joined(ALL);
    await vi.advanceTimersByTimeAsync(19_900);
    last().on.event("snapshot", { agents: {} });
    await vi.advanceTimersByTimeAsync(999);
    expect(connection.view.phase).toBe("connecting");
    await vi.advanceTimersByTimeAsync(1);
    expect(connection.view.phase).toBe("live");
  });

  it.each([
    ["ended", "waiting", ["a"]],
    ["replace", "connecting", ["a"]],
    ["revoke", "connecting", undefined],
    ["stop", "stopped", undefined],
  ] as const)("is over for the old attempt while it waits: %s", async (how, phase, agents) => {
    const connection = await live();
    last().on.ended();
    const { staleSince } = connection.view;
    await vi.advanceTimersByTimeAsync(1_000);
    last().on.joined(ALL);
    last().on.event("snapshot", { agents: { b: wire("b") } });
    await vi.advanceTimersByTimeAsync(500);
    ticket = () => new Promise(() => {});
    if (how === "ended") last().on.ended();
    else connection[how]();
    for (const name of Object.keys(PARTS)) last().on.event(name, PARTS[name]![0]);
    await vi.advanceTimersByTimeAsync(1_900);
    expect(connection.view.phase).toBe(phase);
    expect(connection.view.lobby && [...connection.view.lobby.agents.keys()]).toEqual(
      agents ?? null,
    );
    expect(connection.view.staleSince).toBe(agents ? staleSince : null);
  });

  it("gives up an attempt that does not become live", async () => {
    const connection = create();
    connection.start();
    await flush();
    last().on.joined({});
    await vi.advanceTimersByTimeAsync(20_000);
    expect(connection.view.phase).toBe("waiting");
    expect(last().closed).toBe(true);
  });
});

describe("the channel of an upload", () => {
  it("stays with the connection that it was opened on", async () => {
    const connection = await live();
    const channel = connection.channel()!;
    const [first] = transports;
    void channel.request("attach_open", { agent_id: "a" });
    expect(first!.pushes).toHaveLength(1);
    expect(first!.pushes[0]!.payload).toEqual({ agent_id: "a", version: "0" });
    expect(channel.offer("attach_chunk", new Uint8Array(1), 1024)).toBe("sent");
    connection.replace();
    expect(connection.channel()).toBeNull();
    await flush();
    last().goLive();
    expect(channel.current()).toBe(false);
    expect(channel.offer("attach_chunk", new Uint8Array(1), 1024)).toBe("gone");
    expect(await channel.request("attach_close", {})).toEqual({
      kind: "refused",
      reason: "not_connected",
    });
    expect(last().pushes).toHaveLength(0);
    expect(connection.channel()!.current()).toBe(true);
  });
});

describe("losing the connection", () => {
  it("keeps the last state, marked with its time, until the next one is live", async () => {
    const connection = await live();
    await vi.advanceTimersByTimeAsync(5_000);
    const lostAt = Date.now();
    last().on.ended();
    expect(connection.view).toMatchObject({ phase: "waiting", staleSince: lostAt });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(transports).toHaveLength(2);
    expect(last().ticket).toBe("t2");
    expect(connection.view.lobby?.agents.has("a")).toBe(true);
    last().goLive("b");
    expect([...connection.view.lobby!.agents.keys()]).toEqual(["b"]);
    expect(connection.view.staleSince).toBeNull();
  });

  it("waits longer after each failure and starts again after a stable connection", async () => {
    const connection = create();
    connection.start();
    await flush();
    for (const delay of [1_000, 2_000, 5_000, 10_000, 30_000, 30_000]) {
      const before = transports.length;
      last().on.ended();
      await vi.advanceTimersByTimeAsync(delay - 1);
      expect(transports).toHaveLength(before);
      await vi.advanceTimersByTimeAsync(1);
      expect(transports).toHaveLength(before + 1);
    }
    last().goLive();
    await vi.advanceTimersByTimeAsync(30_000);
    last().on.ended();
    const before = transports.length;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(transports).toHaveLength(before + 1);
  });

  it("does not start again with the first delay after a short connection", async () => {
    await live();
    last().on.ended();
    await vi.advanceTimersByTimeAsync(1_000);
    last().goLive();
    last().on.ended();
    await vi.advanceTimersByTimeAsync(1_999);
    expect(transports).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(transports).toHaveLength(3);
  });

  it("ignores events of an attempt that was given up", async () => {
    const connection = await live();
    const old = last();
    connection.replace();
    connection.replace();
    await flush();
    expect(old.closed).toBe(true);
    expect(transports).toHaveLength(2);
    last().goLive("b");
    old.on.event("snapshot", { agents: { x: wire("x") } });
    old.on.ended();
    expect(connection.view.phase).toBe("live");
    expect([...connection.view.lobby!.agents.keys()]).toEqual(["b"]);
  });

  it("tries again at once when asked, and only while waiting", async () => {
    const connection = await live();
    connection.retryNow();
    await flush();
    expect(transports).toHaveLength(1);
    last().on.ended();
    connection.retryNow();
    await flush();
    expect(transports).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(transports).toHaveLength(2);
  });

  it("treats a failed ticket like a lost connection", async () => {
    ticket = () => Promise.reject(new Error("network"));
    const connection = create();
    connection.start();
    await flush();
    expect(connection.view.phase).toBe("waiting");
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});

describe("a change of the role", () => {
  it("drops the state of the old role as soon as the join shows it", async () => {
    const connection = await live();
    last().on.ended();
    expect(connection.view.lobby).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(connection.view.lobby).not.toBeNull();
    last().on.joined({ something_else: "v1" });
    expect(connection.view).toMatchObject({ phase: "connecting", lobby: null, staleSince: null });
    expect(connection.view.capabilities).toEqual({});
    last().on.ended();
    expect(connection.view.lobby).toBeNull();
  });

  it("keeps the last state while the capabilities are the same or more", async () => {
    const connection = await live();
    last().on.ended();
    await vi.advanceTimersByTimeAsync(1_000);
    last().on.joined({ action_marker: "v1", matters: "v1" });
    expect(connection.view.lobby?.agents.has("a")).toBe(true);
  });
});

it("treats a transport that cannot be opened like a lost connection", async () => {
  const connection = new Connection({
    open: () => {
      throw new DOMException("no", "SecurityError");
    },
    fetchTicket: () => ticket(),
    onChange: () => {},
    onUnauthorized,
  });
  connection.start();
  await flush();
  expect(connection.view.phase).toBe("waiting");
});

describe("the end of the login", () => {
  it("stops and forgets the state when the server refuses the token", async () => {
    const connection = await live();
    ticket = () => Promise.resolve({ kind: "unauthorized" });
    connection.replace();
    await flush();
    expect(connection.view).toMatchObject({ phase: "stopped", lobby: null, staleSince: null });
    expect(onUnauthorized).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(transports).toHaveLength(1);
  });

  it("ignores a ticket that arrives after the stop", async () => {
    let give = (_: TicketResult) => {};
    ticket = () => new Promise((resolve) => (give = resolve));
    const connection = create();
    connection.start();
    connection.stop();
    give({ kind: "ticket", ticket: "late" });
    await flush();
    expect(transports).toHaveLength(0);
    give({ kind: "unauthorized" });
    await flush();
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});

describe("requests", () => {
  it("are refused and not sent while not live", async () => {
    const connection = await live();
    last().on.ended();
    expect(await connection.request("interrupt", {})).toEqual({
      kind: "refused",
      reason: "not_connected",
    });
    expect(last().pushes).toHaveLength(0);
  });

  it("carry the protocol version and tell done, refused and unconfirmed apart", async () => {
    const connection = await live();
    const answers: [string, PushReply, unknown][] = [
      ["x", { kind: "ok", reply: { matter: 1 } }, { kind: "done", reply: { matter: 1 } }],
      ["x", { kind: "ok", reply: null }, { kind: "done", reply: {} }],
      [
        "x",
        { kind: "error", reply: { reason: "forbidden" } },
        { kind: "refused", reason: "forbidden" },
      ],
      ["x", { kind: "error", reply: null }, { kind: "refused", reason: "unknown_error" }],
      ["x", { kind: "timeout" }, { kind: "unconfirmed" }],
      [
        "delete_room",
        { kind: "error", reply: { reason: "unknown_room" } },
        { kind: "refused", reason: "unknown_room" },
      ],
      [
        "x",
        { kind: "error", reply: { reason: "matter_change_unconfirmed" } },
        { kind: "unconfirmed" },
      ],
      [
        "x",
        { kind: "error", reply: { reason: "room_change_unconfirmed" } },
        { kind: "unconfirmed" },
      ],
      [
        "spawn",
        { kind: "error", reply: { reason: "room_change_unconfirmed" } },
        { kind: "refused", reason: "room_change_unconfirmed" },
      ],
      [
        "clear_action_marker",
        { kind: "error", reply: { reason: "action_marker_unavailable" } },
        { kind: "unconfirmed" },
      ],
      ...[
        "forbidden",
        "invalid_agent_id",
        "missing_agent_id",
        "unknown_agent",
        "not_disconnected",
      ].map(
        (reason) =>
          ["delete_agent", { kind: "error", reply: { reason } }, { kind: "refused", reason }] as [
            string,
            PushReply,
            unknown,
          ],
      ),
      ["delete_agent", { kind: "error", reply: { reason: "timeout" } }, { kind: "unconfirmed" }],
      ["delete_agent", { kind: "error", reply: null }, { kind: "unconfirmed" }],
      [
        "set_permission",
        { kind: "error", reply: { reason: "persistence_failed" } },
        { kind: "unconfirmed" },
      ],
      [
        "set_model",
        { kind: "error", reply: { reason: "persistence_failed" } },
        { kind: "refused", reason: "persistence_failed" },
      ],
      ...(["clear_status_line", "set_status_line_retention", "status_line_history"] as const).map(
        (event): [string, PushReply, unknown] => {
          const reason = "status_line_unavailable";
          const isRead = event === "status_line_history";
          const outcome = isRead ? { kind: "refused", reason } : { kind: "unconfirmed" };
          return [event, { kind: "error", reply: { reason } }, outcome];
        },
      ),
    ];
    for (const [event, reply, outcome] of answers) {
      const result = connection.request(event, { agent_id: "a" });
      const push = last().pushes.at(-1)!;
      expect(push.payload).toEqual({ agent_id: "a", version: "0" });
      push.answer(reply);
      expect(await result).toEqual(outcome);
    }
  });

  it.each(["create_room", "rename_room", "delete_room", "move_agent", "set_room_representative"])(
    "reads again without retrying %s on rooms_unavailable",
    async (event) => {
      const connection = await live();
      const first = last();
      const pending = connection.change(event, {});
      first.pushes[0]!.answer({ kind: "error", reply: { reason: "rooms_unavailable" } });
      expect(await pending).toEqual({ kind: "unconfirmed" });
      await flush();
      expect(transports).toHaveLength(2);
      last().goLive();
      expect(first.pushes).toHaveLength(1);
      expect(last().pushes).toEqual([]);
    },
  );

  it.each(["preview_room_move", "preview_room_delete", "spawn", "open_matter"])(
    "keeps rooms_unavailable as a refusal for %s",
    async (event) => {
      const connection = await live();
      const pending = connection.request(event, {});
      last().pushes[0]!.answer({ kind: "error", reply: { reason: "rooms_unavailable" } });
      expect(await pending).toEqual({ kind: "refused", reason: "rooms_unavailable" });
    },
  );

  it("take a deletion in from its reply, and nothing brings the agent back", async () => {
    const connection = await live();
    for (const reply of [
      { kind: "error", reply: { reason: "not_disconnected" } },
      { kind: "ok", reply: null },
    ] satisfies PushReply[]) {
      const result = connection.request("delete_agent", { agent_id: "a" });
      last().pushes.at(-1)!.answer(reply);
      await result;
      last().on.event("envelope", wire("a"));
      expect(connection.view.lobby!.agents.has("a")).toBe(reply.kind === "error");
    }
  });

  it("end as unconfirmed when the connection ends, and are not sent again", async () => {
    const connection = await live();
    const result = connection.request("open_matter", {});
    connection.replace();
    expect(await result).toEqual({ kind: "unconfirmed" });
    await flush();
    last().goLive();
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    expect(last().pushes).toHaveLength(0);
  });
});

describe("a change whose outcome is not known", () => {
  const change = (connection: Connection) => connection.change("set_model", { agent_id: "a" });

  it("reads everything again on one new connection, once for all changes", async () => {
    const connection = await live();
    const both = [change(connection), change(connection)];
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    last().pushes[0]?.answer({ kind: "timeout" });
    transports[0]!.pushes[1]!.answer({ kind: "timeout" });
    await Promise.all(both);
    await flush();
    expect(transports).toHaveLength(2);
    expect(transports[0]!.closed).toBe(true);
    expect(transports[0]!.pushes).toHaveLength(2);
    expect(last().pushes).toHaveLength(0);
  });

  it("adds nothing to the connection that is made after a loss anyway", async () => {
    const connection = await live();
    const both = [change(connection), change(connection)];
    last().on.ended();
    expect(await Promise.all(both)).toEqual([{ kind: "unconfirmed" }, { kind: "unconfirmed" }]);
    expect(connection.view.phase).toBe("waiting");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(transports).toHaveLength(2);
  });

  it("leaves a newer connection alone", async () => {
    const connection = await live();
    const late = change(connection);
    connection.replace();
    await flush();
    last().goLive();
    await late;
    await flush();
    expect(connection.view.phase).toBe("live");
    expect(transports).toHaveLength(2);
  });

  it.each([
    { kind: "ok", reply: {} },
    { kind: "error", reply: { reason: "agent_busy" } },
  ] as PushReply[])("keeps the connection after %j", async (reply) => {
    const connection = await live();
    const sending = change(connection);
    last().pushes[0]!.answer(reply);
    await sending;
    await flush();
    expect(transports).toHaveLength(1);
  });
});

describe("saving a lead", () => {
  const event = "set_room_representative";
  const send = (connection: Connection, id: string | null = "a") =>
    connection.change(event, { room_id: "r1", agent_id: id });

  it.each(["a", null])("requires an exact answer for %s, and no new connection", async (id) => {
    const connection = await live();
    const pending = send(connection, id);
    const push = last().pushes[0]!;
    expect(push.event).toBe(event);
    expect(push.payload).toEqual({ version: "0", room_id: "r1", agent_id: id });
    push.answer({ kind: "ok", reply: { room_id: "r1", representative_agent_id: id } });
    expect((await pending).kind).toBe("done");
    expect(connection.view.phase).toBe("live");
  });

  it.each<PushReply>([
    { kind: "ok", reply: { room_id: "r2", representative_agent_id: "a" } },
    { kind: "ok", reply: { room_id: "r1", representative_agent_id: "b" } },
    { kind: "ok", reply: null },
    { kind: "error", reply: { reason: "room_change_unconfirmed" } },
    { kind: "timeout" },
  ])("reads once without repeating after %j", async (answer) => {
    const connection = await live();
    const pending = send(connection);
    const first = last();
    first.pushes[0]!.answer(answer);
    expect((await pending).kind).toBe("unconfirmed");
    await flush();
    expect(transports).toHaveLength(2);
    last().goLive();
    expect(last().pushes).toEqual([]);
    expect(first.pushes).toHaveLength(1);
  });

  it("does not read an omitted agent as confirmation of a clear", async () => {
    const connection = await live();
    const pending = send(connection, null);
    last().pushes[0]!.answer({ kind: "ok", reply: { room_id: "r1" } });
    expect((await pending).kind).toBe("unconfirmed");
  });

  it("drops the old role on forbidden, even before the new connection", async () => {
    const connection = await live();
    const pending = send(connection);
    last().pushes[0]!.answer({ kind: "error", reply: { reason: "forbidden" } });
    await pending;
    expect(connection.view.lobby).toBeNull();
    expect(connection.view.capabilities).toEqual({});
    await flush();
    expect(transports).toHaveLength(2);
  });

  it("an answer overtaken by a replacement cannot revoke the next role", async () => {
    const connection = await live();
    const pending = send(connection);
    last().pushes[0]!.answer({ kind: "error", reply: { reason: "forbidden" } });
    connection.replace();
    expect((await pending).kind).toBe("unconfirmed");
    expect(connection.view.lobby).not.toBeNull();
    await flush();
    expect(transports).toHaveLength(2);
  });
});

describe("running work on the channel", () => {
  it("drops work on disconnect and ignores old events on a new connection", async () => {
    const connection = await live();
    const old = last();
    old.on.event("task_snapshot", { tasks: { a: { old: child("a", "old") } } });
    expect(connection.view.lobby?.tasks?.get("a")?.has("old")).toBe(true);

    old.on.ended();
    expect(connection.view.lobby?.tasks).toBeNull();
    await vi.advanceTimersByTimeAsync(1_000);
    const current = last();
    current.goLive();
    old.on.event("task_snapshot", { tasks: { a: { stale: child("a", "stale") } } });
    expect(connection.view.lobby?.tasks).toBeNull();
    current.on.event("envelope", child("a", "before-snapshot"));
    expect(connection.view.lobby?.tasks).toBeNull();
    current.on.event("task_snapshot", { tasks: {} });
    current.on.event("envelope", child("a", "fresh"));
    expect([...connection.view.lobby!.tasks!.get("a")!.keys()]).toEqual(["fresh"]);
    connection.stop();
  });

  it("does not retain work before or after a viewer join", async () => {
    const connection = create();
    connection.start();
    await flush();
    last().on.event("task_snapshot", { tasks: { a: { hidden: child("a", "hidden") } } });
    last().on.joined({});
    last().on.event("snapshot", { agents: { a: wire("a") } });
    last().on.event("rooms_snapshot", { rooms: [], memberships: {} });
    expect(connection.view.phase).toBe("live");
    expect(connection.view.lobby?.tasks).toBeNull();

    last().on.event("task_snapshot", { tasks: { a: { hidden: child("a", "hidden") } } });
    last().on.event("envelope", child("a", "also hidden"));
    expect(connection.view.lobby?.tasks).toBeNull();
    connection.stop();
  });
});

describe("private session lists", () => {
  const report = {
    host_id: "pc",
    cwd: "/work",
    engine: "codex",
    sessions: [{ session_id: "past", summary: "Private" }],
  };

  it("drops the operator's list on disconnect and ignores reports on the old connection", async () => {
    const connection = await live();
    const from = last();
    from.on.event("runner_sessions", report);
    expect(connection.view.lobby?.sessionList?.rows).toMatchObject([{ id: "past" }]);
    from.on.ended();
    expect(connection.view.lobby?.sessionList).toBeNull();
    from.on.event("runner_sessions", report);
    expect(connection.view.lobby?.sessionList).toBeNull();
    connection.stop();
  });

  it("keeps no reports a viewer received before or after joining", async () => {
    const connection = create();
    connection.start();
    await flush();
    const viewer = last();
    viewer.on.event("runner_sessions", report);
    viewer.on.joined({});
    viewer.on.event("snapshot", { agents: {} });
    vi.advanceTimersByTime(1_000);
    expect(connection.view.phase).toBe("live");
    expect(connection.view.lobby?.sessionList).toBeNull();
    viewer.on.event("runner_sessions", report);
    expect(connection.view.lobby?.sessionList).toBeNull();
    connection.stop();
  });
});

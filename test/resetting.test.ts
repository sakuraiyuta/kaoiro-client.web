import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { ja } from "../src/i18n/ja";
import {
  Connection,
  type Outcome,
  type PushReply,
  type TransportHandlers,
} from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import { DeskReset } from "../src/resetting.svelte";
import Root from "../src/ui/Root.svelte";
import { at, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";
import { watch } from "./watch.svelte";

const t = en.deskReset;
const stops: (() => void)[] = [];
beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(() => {
  cleanup();
  for (const stop of stops.splice(0)) stop();
});

const done = (reply: Json = {}): Outcome => ({ kind: "done", reply });
const no = (reason: string): Outcome => ({ kind: "refused", reason });
const LOST: Outcome = { kind: "unconfirmed" };
const settle = () => new Promise((resolve) => setTimeout(resolve));

const talk = (id: string, ...participants: string[]) => ({
  conversation_id: id,
  participants,
  status: "open",
});
/** k1 and k2 are among agents of the desk; k3 reaches another one; k4 is closed. */
const TALKS = [
  talk("k1", "a", "b"),
  talk("k2", "c", "a"),
  talk("k3", "a", "x"),
  { ...talk("k4", "b", "c"), status: "closed" },
];
const listed = (rows: unknown = TALKS, more: Json = {}) => done({ conversations: rows, ...more });

/** a, b and c are connected at the desk, d is not; x is at another desk. */
const STATES = { a: "idle", b: "thinking", c: "waiting_input", d: "disconnected", x: "idle" };
const agents = (states: Json = STATES, more: Json = {}): [string, unknown] => [
  "snapshot",
  {
    agents: Object.fromEntries(
      Object.entries(states).map(([id, state]) => [id, wire(id, { state })]),
    ),
    ...more,
  },
];
const AT = { a: "r1", b: "r1", c: "r1", d: "r1", x: "r2" };
const ROOMS = [
  { id: "lobby", name: null },
  { id: "r1", name: "Team" },
  { id: "r2", name: "Other" },
];
const rooms = (memberships: Json = AT, more: Json = {}): [string, unknown] => [
  "rooms_snapshot",
  { rooms: ROOMS, memberships, ...more },
];
const EVENTS: Events = [agents(), rooms()];
/** y was started in the waiting room, after which the server sends no list of the desks. */
const STARTED = agents({ ...STATES, y: "idle" });
const CUT_AGENTS = agents(STATES, { snapshot_incomplete: true });
const CUT_DESKS = rooms(AT, { snapshot_incomplete: true });

/** The directory, as the server sends it after a rename. */
const named = (names: Json = {}): [string, unknown] => [
  "directory",
  {
    entries: Object.fromEntries(
      Object.keys({ ...STATES, ...names }).map((id) => [
        id,
        { display_name: names[id] ?? id.toUpperCase(), persona: { id: "mio", name: "Mio" } },
      ]),
    ),
  },
];

interface Call {
  answer: (outcome: Outcome) => void;
}

/** A server that answers when the test says so. */
function stage(events: Events = EVENTS, hash = "#/desk/r1") {
  const fake = new FakeApp(hash, events, { matters: "v1" });
  const calls: Call[] = [];
  fake.request.mockImplementation(() => new Promise<Outcome>((answer) => calls.push({ answer })));
  const answer = async (outcome: Outcome = done()) => {
    calls.shift()!.answer(outcome);
    await settle();
  };
  return { fake, calls, answer };
}

/** What was sent, one short text for each request. */
const sent = (fake: FakeApp) =>
  fake.request.mock.calls.map(([event, body]) => {
    if (event === "list_conversations") return `list ${String(body.scope)}`;
    if (event === "close_conversation") return `close ${String(body.conversation_id)}`;
    return `${event} ${String(body.mode)} ${String(body.agent_id)}`;
  });
const changes = (fake: FakeApp) => sent(fake).filter((line) => !line.startsWith("list"));

function open(fake: FakeApp, desk = "r1") {
  const reset = new DeskReset(desk, {
    link: () => fake.link,
    channel: () => fake.channel(),
    operator: () => fake.operator,
    seats: () => ["c", "a", "b"],
  });
  stops.push(watch(() => reset.observe()));
  void reset.load();
  return reset;
}

async function ready(events: Events = EVENTS, desk = "r1", reply = listed()) {
  const server = stage(events);
  const reset = open(server.fake, desk);
  await server.answer(reply);
  return { ...server, reset };
}

/** After "Reset" and the second look at the targets, the first change waits. */
async function confirmed() {
  const server = await ready();
  void server.reset.run();
  await server.answer(listed());
  return server;
}

/** Answers until nothing waits any more. */
async function finish(server: Awaited<ReturnType<typeof ready>>) {
  while (server.calls.length > 0) await server.answer();
}

const row = (reset: DeskReset, id: string) => reset.rows.find(({ agentId }) => agentId === id)!;

describe("the targets", () => {
  it("are the conversations among the agents of the desk and its connected agents", async () => {
    const { reset, fake } = await ready();
    expect(reset.phase).toBe("ready");
    expect(reset.targets).toEqual({
      members: ["a", "b", "c", "d"],
      conversations: ["k1", "k2"],
      agents: ["a", "b", "c"],
    });
    // In the order of the seats, all taken.
    expect(reset.rows.map(({ agentId, taken }) => [agentId, taken])).toEqual([
      ["c", true],
      ["a", true],
      ["b", true],
    ]);
    expect(sent(fake)).toEqual(["list room_cleanup"]);
  });

  interface Unsure {
    name: string;
    events?: Events;
    reply?: Outcome;
  }
  const UNSURE: Unsure[] = [
    { name: "a refused request", reply: no("forbidden") },
    { name: "no answer", reply: LOST },
    { name: "a cut reply", reply: listed(TALKS, { conversations_incomplete: true }) },
    { name: "a reply without a list", reply: done() },
    { name: "a cut list of desks", events: [CUT_DESKS] },
    { name: "a cut list of agents", events: [CUT_AGENTS] },
    {
      name: "a list without the desk",
      events: [
        [
          "rooms_snapshot",
          {
            rooms: [ROOMS[0], ROOMS[2]],
            memberships: { a: "r2", b: "r2", c: "r2", d: "r2", x: "r2" },
          },
        ],
      ],
    },
    { name: "a start and a cut list of desks", events: [STARTED, CUT_DESKS] },
    { name: "a start and a desk that cannot be read", events: [STARTED, rooms({ ...AT, y: 7 })] },
    {
      name: "an agent at an unlisted desk",
      events: [agents({ ...STATES, y: "idle" }), rooms({ ...AT, y: "zz" })],
    },
    { name: "an unknown participant", reply: listed([...TALKS, talk("k5", "a", "ghost")]) },
    { name: "no participant", reply: listed([...TALKS, talk("k5")]) },
    {
      name: "participants that are no list",
      reply: listed([...TALKS, { ...talk("k5"), participants: "a" }]),
    },
    {
      name: "a participant that is no id",
      reply: listed([...TALKS, { ...talk("k5"), participants: ["a", 7] }]),
    },
    {
      name: "an open conversation without an id",
      reply: listed([...TALKS, { participants: ["a"], status: "open" }]),
    },
  ];

  it.each(UNSURE)("are none with $name when it opens", async ({ events = [], reply }) => {
    const server = stage([...EVENTS, ...events]);
    const reset = open(server.fake);
    await server.answer(reply ?? listed());
    expect(reset.phase).toBe("none");
    expect(sent(server.fake)).toEqual(["list room_cleanup"]);
  });

  it.each(UNSURE)("are none with $name at the second look", async ({ events = [], reply }) => {
    const server = await ready();
    void server.reset.run();
    server.fake.push(...events);
    await server.answer(reply ?? listed());
    expect(server.reset.phase).toBe("none");
    expect(changes(server.fake)).toEqual([]);
  });

  it("are none while the list of the desks has not arrived", async () => {
    const server = stage([agents()]);
    const reset = open(server.fake);
    await server.answer(listed());
    expect(reset.phase).toBe("none");
  });

  const DIFFERENT: Unsure[] = [
    { name: "another member", events: [rooms({ ...AT, e: "r1" })] },
    { name: "one more conversation", reply: listed([...TALKS, talk("k5", "b", "c")]) },
    { name: "one conversation less", reply: listed(TALKS.slice(1)) },
    { name: "one more connected agent", events: [agents({ ...STATES, d: "idle" })] },
    { name: "one connected agent less", events: [agents({ ...STATES, c: "disconnected" })] },
  ];

  it.each(DIFFERENT)("stop the run with $name", async ({ events = [], reply }) => {
    const server = await ready();
    // What is left out counts all the same.
    row(server.reset, "c").taken = false;
    void server.reset.run();
    server.fake.push(...events);
    await server.answer(reply ?? listed());
    expect(server.reset.phase).toBe("none");
    expect(changes(server.fake)).toEqual([]);
  });

  it("have an agent that was started since in the waiting room only", async () => {
    const reply = listed([...TALKS, talk("k5", "a", "y"), talk("k6", "y")]);
    const desk = await ready([...EVENTS, STARTED], "r1", reply);
    expect(desk.reset.targets).toEqual({
      members: ["a", "b", "c", "d"],
      conversations: ["k1", "k2"],
      agents: ["a", "b", "c"],
    });
    const lobby = await ready([...EVENTS, STARTED], "lobby", reply);
    const targets = { members: ["y"], conversations: ["k6"], agents: ["y"] };
    expect(lobby.reset.targets).toEqual(targets);
    void lobby.reset.run();
    await lobby.answer(reply);
    await finish(lobby);
    expect(changes(lobby.fake)).toEqual(["close k6", "session_reset clear y"]);
  });

  it("do not have a started agent that was deleted again", async () => {
    const gone: [string, unknown] = ["agent_deleted", { agent_id: "y" }];
    const { reset } = await ready([...EVENTS, STARTED, gone], "lobby");
    expect([reset.phase, reset.targets]).toEqual([
      "ready",
      { members: [], conversations: [], agents: [] },
    ]);
  });

  it("stay the same at a desk when an agent starts in the waiting room meanwhile", async () => {
    const server = await ready();
    void server.reset.run();
    server.fake.push(STARTED);
    await server.answer(listed());
    expect(changes(server.fake)).toEqual(["close k1"]);
  });

  it.each([
    ["the waiting room, which it leaves", "lobby"],
    ["the desk to which it comes", "r1"],
  ])("differ for %s when a started agent is moved after the dialog opened", async (_, desk) => {
    const server = await ready([...EVENTS, STARTED], desk);
    expect(server.reset.phase).toBe("ready");
    void server.reset.run();
    server.fake.push(rooms({ ...AT, y: "r1" }));
    await server.answer(listed());
    expect(server.reset.phase).toBe("none");
    expect(changes(server.fake)).toEqual([]);
  });

  // The server sends no list of the desks after a deletion. d is away and talks to nobody.
  const DELETION: [string, unknown] = ["agent_deleted", { agent_id: "d" }];

  it("do not count a deleted agent that the list of the desks still has", async () => {
    const { reset } = await ready([...EVENTS, DELETION]);
    expect(reset.targets!.members).toEqual(["a", "b", "c"]);
  });

  it("are none when a member is deleted while the dialog asks first", async () => {
    const server = stage();
    const reset = open(server.fake);
    server.fake.push(DELETION);
    await server.answer(listed());
    expect(reset.phase).toBe("none");
    await reset.run();
    expect(changes(server.fake)).toEqual([]);
  });

  it("differ when a member is deleted after the dialog opened", async () => {
    const server = await ready();
    server.fake.push(DELETION);
    void server.reset.run();
    await server.answer(listed());
    expect(server.reset.phase).toBe("none");
    expect(changes(server.fake)).toEqual([]);
  });

  it("stay the same when an agent works or another desk changes", async () => {
    const server = await ready();
    void server.reset.run();
    server.fake.push(agents({ ...STATES, a: "tool_running" }), [
      "rooms_snapshot",
      { rooms: [...ROOMS].reverse(), memberships: { ...AT, x: "lobby" } },
    ]);
    await server.answer(listed([TALKS[1], TALKS[0], TALKS[2]]));
    expect(changes(server.fake)).toEqual(["close k1"]);
  });

  it("need the desks of everybody to stay while the dialog asks first", async () => {
    const moved = stage();
    const first = open(moved.fake);
    moved.fake.push(rooms({ ...AT, x: "lobby" }));
    await moved.answer(listed());
    expect(first.phase).toBe("none");

    const named = stage();
    const second = open(named.fake);
    const other = [ROOMS[2], { id: "r1", name: "New name" }, ROOMS[0]];
    named.fake.push(["rooms_snapshot", { rooms: other, memberships: AT }]);
    await named.answer(listed());
    expect(second.phase).toBe("ready");
  });
});

describe("the run", () => {
  it("closes the conversations, then resets the taken agents, one by one, by id", async () => {
    const server = await confirmed();
    const order = [
      "close k1",
      "close k2",
      "session_reset clear a",
      "session_reset clear b",
      "session_reset clear c",
    ];
    for (const [at, line] of order.entries()) {
      expect(changes(server.fake)).toEqual(order.slice(0, at + 1));
      expect(server.calls, line).toHaveLength(1);
      await server.answer();
    }
    expect(server.reset.phase).toBe("over");
    expect([server.reset.closed, server.reset.unconfirmed, server.reset.stopped]).toEqual([
      2,
      0,
      null,
    ]);
    await server.reset.run();
    expect(changes(server.fake)).toEqual(order);
  });

  it("asks nothing for a row that is left out, and closes the conversations", async () => {
    const server = await ready();
    row(server.reset, "b").taken = false;
    void server.reset.run();
    await server.answer(listed());
    await finish(server);
    expect(changes(server.fake)).toEqual([
      "close k1",
      "close k2",
      "session_reset clear a",
      "session_reset clear c",
    ]);
    expect(row(server.reset, "b").answer).toBeNull();
  });

  it("can start with nothing but a conversation, and not with nothing", async () => {
    const server = await ready();
    for (const each of server.reset.rows) each.taken = false;
    expect(server.reset.canReset).toBe(true);
    const bare = stage();
    const reset = open(bare.fake);
    await bare.answer(listed([]));
    for (const each of reset.rows) each.taken = false;
    expect(reset.canReset).toBe(false);
    await reset.run();
    expect(sent(bare.fake)).toEqual(["list room_cleanup"]);
  });

  describe.each([
    ["the first conversation", 0],
    ["the last conversation", 1],
  ])("after %s", (_, turn) => {
    it.each([
      ["ok", done(), 2, 0],
      ["a refusal", no("conversation_closed"), 1, 1],
      ["no answer", LOST, 1, 1],
    ])("goes on, with %s", async (_name, outcome, closed, unconfirmed) => {
      const server = await confirmed();
      if (turn === 1) await server.answer();
      await server.answer(outcome as Outcome);
      await finish(server);
      expect([server.reset.closed, server.reset.unconfirmed]).toEqual([closed, unconfirmed]);
      expect(changes(server.fake)).toHaveLength(5);
    });
  });

  const REASONS = [
    "agent_busy",
    "unsupported_session_reset",
    "invalid_mode",
    "unknown_agent",
    "missing_agent_id",
    "invalid_agent_id",
    "payload_too_large",
    "invalid_payload",
  ];
  const ANSWERS: [string, Outcome, Json][] = [
    ["ok", done(), { kind: "ok" }],
    ...REASONS.map((reason): [string, Outcome, Json] => [
      reason,
      no(reason),
      { kind: "refused", reason },
    ]),
    ["no answer", LOST, { kind: "unknown" }],
    ["session_reset_pending", no("session_reset_pending"), { kind: "unknown" }],
    ["a reason of its own", no("something_new"), { kind: "unknown" }],
  ];

  describe.each([
    ["the first agent", "a", 2],
    ["the last agent", "c", 4],
  ])("after %s", (_, id, turns) => {
    it.each(ANSWERS)("goes on, with %s", async (_name, outcome, answer) => {
      const server = await confirmed();
      for (let at = 0; at < turns; at += 1) await server.answer();
      await server.answer(outcome);
      await finish(server);
      expect(row(server.reset, id).answer).toEqual(answer);
      expect(changes(server.fake)).toHaveLength(5);
      expect(server.reset.stopped).toBeNull();
    });

    it("says that one that is not connected was not asked", async () => {
      const server = await confirmed();
      for (let at = 0; at < turns - 1; at += 1) await server.answer();
      server.fake.push(agents({ ...STATES, [id]: "disconnected" }));
      await finish(server);
      expect(row(server.reset, id).answer).toEqual({ kind: "away" });
      expect(changes(server.fake)).not.toContain(`session_reset clear ${id}`);
      expect(changes(server.fake)).toHaveLength(4);
      expect(server.reset.phase).toBe("over");
    });
  });

  it("asks for no agent after forbidden for the last conversation", async () => {
    const server = await confirmed();
    await server.answer();
    await server.answer(no("forbidden"));
    expect(changes(server.fake)).toEqual(["close k1", "close k2"]);
    expect([server.reset.phase, server.reset.stopped]).toEqual(["over", "role"]);
  });

  it("stops at forbidden, for a conversation and for an agent", async () => {
    const talking = await confirmed();
    await talking.answer(no("forbidden"));
    expect(changes(talking.fake)).toEqual(["close k1"]);
    expect([talking.reset.phase, talking.reset.stopped]).toEqual(["over", "role"]);
    expect(talking.reset.unconfirmed).toBe(1);

    const resetting = await confirmed();
    await resetting.answer();
    await resetting.answer();
    await resetting.answer(no("forbidden"));
    expect(changes(resetting.fake)).toHaveLength(3);
    expect(row(resetting.reset, "a").answer).toEqual({ kind: "refused", reason: "forbidden" });
    expect(resetting.reset.stopped).toBe("role");
  });

  const LOSSES: [string, (fake: FakeApp) => void, string][] = [
    ["the connection ends", (f) => (f.link = { ...f.link, phase: "connecting" }), "connection"],
    ["the connection is another one", (f) => f.reconnected(EVENTS), "connection"],
    ["the role is gone", (f) => (f.operator = false), "role"],
    [
      "the list of the desks is gone",
      (f) => (f.link = { ...f.link, lobby: { ...f.link.lobby!, rooms: null } }),
      "desks",
    ],
    ["the list of the desks is cut", (f) => f.push(CUT_DESKS), "desks"],
    ["the list of the agents is cut", (f) => f.push(CUT_AGENTS), "agents"],
  ];

  it.each(LOSSES)("does not begin once %s", async (_name, lose, why) => {
    const { reset, fake } = await ready();
    lose(fake);
    expect([reset.stop(), reset.canReset]).toEqual([why, false]);
    await reset.run();
    expect(sent(fake)).toEqual(["list room_cleanup"]);
  });

  it.each(LOSSES)("counts the answer, then stops, when %s", async (_name, lose, why) => {
    const server = await confirmed();
    lose(server.fake);
    await server.answer();
    expect([server.reset.closed, server.reset.stopped]).toEqual([1, why]);
    expect([server.reset.phase, changes(server.fake)]).toEqual(["over", ["close k1"]]);
  });

  it.each(LOSSES)("says why, also after the last answer, when %s", async (_name, lose, why) => {
    const server = await confirmed();
    for (let at = 0; at < 4; at += 1) await server.answer();
    // The reset of "c" is the last request. A connection that ends leaves it unanswered.
    const isCut = why === "connection";
    lose(server.fake);
    await server.answer(isCut ? LOST : done());
    expect(row(server.reset, "c").answer).toEqual({ kind: isCut ? "unknown" : "ok" });
    expect([server.reset.phase, server.reset.stopped]).toEqual(["over", why]);
    expect(changes(server.fake)).toHaveLength(5);
  });

  it("sends no change when the role goes while it looks a second time", async () => {
    const server = await ready();
    void server.reset.run();
    server.fake.operator = false;
    await server.answer(listed());
    expect([server.reset.stopped, changes(server.fake)]).toEqual(["role", []]);
  });

  it("goes on past lists that are cut and whole again", async () => {
    const server = await confirmed();
    server.fake.push(CUT_DESKS, CUT_AGENTS);
    server.fake.push(rooms(), agents());
    await finish(server);
    expect([server.reset.stopped, changes(server.fake).length]).toEqual([null, 5]);
  });

  it("sends nothing more once the dialog is gone", async () => {
    const looking = await ready();
    void looking.reset.run();
    looking.reset.end();
    await looking.answer(listed());
    expect(changes(looking.fake)).toEqual([]);

    const running = await confirmed();
    running.reset.end();
    await running.answer();
    expect(changes(running.fake)).toEqual(["close k1"]);
  });

  it("drops the reply that comes after the dialog was closed", async () => {
    const server = stage();
    const first = open(server.fake);
    first.end();
    await server.answer(listed());
    expect([first.phase, first.targets]).toEqual(["asking", null]);
  });

  it("takes no reply of an earlier connection and sends nothing on a later one", async () => {
    const transports: { on: TransportHandlers; pushed: ((reply: PushReply) => void)[] }[] = [];
    const connection = new Connection({
      open: (_ticket, on) => {
        const pushed: ((reply: PushReply) => void)[] = [];
        transports.push({ on, pushed });
        const push = () => new Promise<PushReply>((answer) => pushed.push(answer));
        return { push, offer: () => "sent", close: () => {} };
      },
      fetchTicket: async () => ({ kind: "ticket", ticket: "t" }),
      onChange: () => {},
      onUnauthorized: () => {},
    });
    const goLive = async () => {
      await settle();
      const { on } = transports.at(-1)!;
      on.joined({ action_marker: "v1" });
      for (const [name, body] of EVENTS) on.event(name, body);
      on.event("history", { agents: {} });
    };
    const dialogOf = () => {
      const reset = new DeskReset("r1", {
        link: () => connection.view,
        channel: () => connection.channel(),
        operator: () => true,
        seats: () => [],
      });
      void reset.load();
      return reset;
    };
    const listing: PushReply = { kind: "ok", reply: { conversations: TALKS } };
    connection.start();
    await goLive();

    const preparing = dialogOf();
    connection.replace();
    await goLive();
    transports[0]!.pushed[0]!(listing);
    await settle();
    expect([preparing.phase, preparing.targets]).toEqual(["none", null]);

    const open = dialogOf();
    transports[1]!.pushed[0]!(listing);
    await settle();
    expect(open.phase).toBe("ready");
    connection.replace();
    await goLive();
    void open.run();
    await settle();
    expect(transports.map(({ pushed }) => pushed.length)).toEqual([1, 1, 0]);
    connection.stop();
  });

  it("asks for a new connection only for a request that had no answer", async () => {
    for (const [outcome, due] of [
      [LOST, true],
      [no("session_reset_pending"), false],
    ] as const) {
      const server = await confirmed();
      await server.answer();
      await server.answer();
      await server.answer(outcome);
      expect(server.reset.reconnectDue()).toBe(false);
      await finish(server);
      expect(server.reset.reconnectDue()).toBe(due);
      server.fake.reconnected(EVENTS);
      expect(server.reset.reconnectDue()).toBe(false);
    }
    const closing = await confirmed();
    await closing.answer(LOST);
    await finish(closing);
    expect(closing.reset.reconnectDue()).toBe(true);
  });
});

describe("a new name", () => {
  it.each([
    ["of a taken row", [{ b: "Bea" }]],
    ["of a row that is left out", [{ a: "Ann" }]],
    ["exchanged with another", [{ b: "C", c: "B" }]],
    ["that is taken back", [{ b: "Bea" }, {}]],
  ])("ends the confirmation before the run and at the second look: %s", async (_, names) => {
    for (const isRunning of [false, true]) {
      const at = isRunning ? "at the second look" : "before the run";
      const { reset, fake, answer } = await ready([...EVENTS, named()]);
      row(reset, "a").taken = false;
      if (isRunning) void reset.run();
      for (const one of names) {
        await settle();
        fake.push(named(one));
      }
      if (isRunning) await answer(listed());
      expect([reset.phase, reset.canReset], at).toEqual(["ready", false]);
      await reset.run();
      expect(changes(fake), at).toEqual([]);
    }
  });

  it("is seen at the second look also when the effect has not run yet", async () => {
    const { reset, fake, answer } = await ready([...EVENTS, named()]);
    stops.pop()!();
    void reset.run();
    fake.push(named({ b: "Bea" }));
    await answer(listed());
    expect([reset.phase, reset.renamed]).toEqual(["ready", true]);
    expect(changes(fake)).toEqual([]);
  });

  it("matters for the rows only, and does not stop a run", async () => {
    const server = await ready();
    server.fake.push(named({ x: "Xi", d: "Dee" }));
    await settle();
    void server.reset.run();
    await server.answer(listed());
    server.fake.push(named({ a: "C", c: "A" }));
    await finish(server);
    const resets = ["a", "b", "c"].map((id) => `session_reset clear ${id}`);
    expect(changes(server.fake)).toEqual(["close k1", "close k2", ...resets]);
  });
});

describe("an accepted reset", () => {
  const event = (name: string, id: string, more: Json = {}): [string, unknown] => [
    name,
    { agent_id: "a", request_id: id, mode: "clear", ...more },
  ];
  const started = (id: string, more: Json = {}) => event("session_reset_started", id, more);
  const completed = (id: string, more: Json = {}) => event("session_reset_completed", id, more);
  const failed = (id: string) => event("session_reset_failed", id, { reason: "spawn_failed" });

  /** The reset of "a" waits for its reply. */
  async function asked(before: Events = []) {
    const server = await ready([...EVENTS, ...before]);
    void server.reset.run();
    await server.answer(listed());
    await server.answer();
    await server.answer();
    return server;
  }
  const run = async (server: Awaited<ReturnType<typeof ready>>) => {
    await settle();
    const { run } = row(server.reset, "a");
    return run === null ? null : [run.id, run.end];
  };

  it("shows the reset that is seen since the request, and how it ends", async () => {
    const server = await asked([started("old"), completed("old")]);
    await server.answer();
    expect(await run(server)).toBeNull();
    server.fake.push(started("new", { mode: "new" }), completed("new", { mode: "new" }));
    expect(await run(server)).toBeNull();
    server.fake.push(started("one"));
    expect(await run(server)).toEqual(["one", null]);
    server.fake.push(completed("one"));
    expect(await run(server)).toEqual(["one", { failure: null }]);
    server.fake.push(started("two"), failed("two"));
    expect(await run(server)).toEqual(["two", { failure: "spawn_failed" }]);
  });

  it("counts one that was heard before the reply, and one of which only the end was", async () => {
    const early = await asked();
    early.fake.push(started("one"), completed("one"));
    await early.answer();
    expect(await run(early)).toEqual(["one", { failure: null }]);

    const only = await asked();
    await only.answer();
    only.fake.push(failed("one"));
    expect(await run(only)).toEqual(["one", { failure: "spawn_failed" }]);
  });

  it("goes on showing the one that runs when an older one ends late", async () => {
    const server = await asked();
    await server.answer();
    server.fake.push(started("one"));
    server.fake.push(completed("unheard"));
    expect(await run(server)).toEqual(["one", null]);
  });

  it("stays as it was when the connection ended", async () => {
    const server = await asked();
    await server.answer();
    server.fake.push(started("one"));
    await settle();
    server.fake.reconnected([...EVENTS, started("two"), completed("two")]);
    expect(await run(server)).toEqual(["one", null]);
  });
});

const button = (name: string | RegExp, root: HTMLElement = document.body) =>
  within(root).getByRole<HTMLButtonElement>("button", { name });
const dialog = () => screen.getAllByRole("dialog").at(-1)!;
const boxes = () =>
  within(dialog())
    .getAllByRole<HTMLInputElement>("checkbox")
    .map((box) => box.closest("label")!.querySelector(".who")!.textContent!)
    .map((words) => words.replace(/\s+/g, " ").trim());
const text = () => dialog().textContent!.replace(/\s+/g, " ");

function page(hash = "#/desk/r1", events: Events = EVENTS) {
  const server = stage(events, hash);
  server.fake.lead("c");
  render(Root, { app: server.fake.app });
  return server;
}

/** The server answers, and the page follows. */
async function reply(server: ReturnType<typeof stage>, outcome: Outcome = done()) {
  await server.answer(outcome);
  await tick();
}

async function openFromDesk(server: ReturnType<typeof stage>) {
  await fireEvent.click(button(t.open));
  await reply(server, listed());
}

describe("the dialog", () => {
  it("says what will happen and shows each connected agent", async () => {
    const server = page();
    await fireEvent.click(button(t.open));
    expect(text()).toContain(t.asking);
    await reply(server, listed());
    expect(within(dialog()).getByRole("heading").textContent).toBe(t.title("Team"));
    expect(text()).toContain(t.conversations(2));
    expect(boxes()).toEqual(["C · Lead Ready", "A Idle", "B Thinking"]);
    for (const note of [t.forgets, t.atWork, t.noWayBack, t.checkedOnce]) {
      expect(text()).toContain(note);
    }
    expect(button(t.go, dialog()).disabled).toBe(false);
    server.fake.push(agents({ ...STATES, a: "tool_running" }));
    await tick();
    expect(boxes()[1]).toBe(`A ${en.states.tool_running}`);
    const checks = () => within(dialog()).getAllByRole<HTMLInputElement>("checkbox");
    await fireEvent.click(checks()[0]!);
    server.fake.lead("a");
    await tick();
    expect(boxes()).toEqual(["C Ready", `A · Lead ${en.states.tool_running}`, "B Thinking"]);
    expect(checks().map((box) => box.checked)).toEqual([false, true, true]);
  });

  it("retires a finished switch notice when a desk reset reaches its agent", async () => {
    const server = page("#/desk/r1", [agents({ ...STATES, a: "disconnected" }), rooms()]);
    const { fake } = server;
    const switching = fake.launches.switchSession("a", "pc", "past");
    await reply(server);
    await switching;
    fake.push(["envelope", wire("a", { seq: 2, session_id: "past" })]);
    await tick();
    expect(fake.launches.notes.map(({ agentId, arrived }) => [agentId, arrived])).toEqual([
      ["a", true],
    ]);

    await fireEvent.click(button(t.open));
    await reply(server, listed([]));
    for (const name of [/^B/, /^C/])
      await fireEvent.click(within(dialog()).getByRole("checkbox", { name }));
    await fireEvent.click(button(t.go, dialog()));
    await reply(server, listed([]));
    expect(changes(fake)).toEqual(["resume_session undefined a", "session_reset clear a"]);
    await reply(server);
    expect(text()).toContain(t.accepted);
    expect(fake.launches.notes).toEqual([]);
  });

  it("cannot be closed or changed while it runs, and then says what became of it", async () => {
    const server = page();
    await openFromDesk(server);
    await fireEvent.click(within(dialog()).getByRole("checkbox", { name: /^B/ }));
    await fireEvent.click(button(t.go, dialog()));
    await reply(server, listed());
    expect(button(en.matters.cancel, dialog()).disabled).toBe(true);
    const all = within(dialog()).getAllByRole<HTMLInputElement>("checkbox");
    expect(all.every((box) => box.disabled)).toBe(true);
    expect(within(dialog()).queryByRole("button", { name: t.go })).toBeNull();
    const escape = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    document.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    await reply(server);
    await reply(server, no("conversation_closed"));
    await reply(server, no("agent_busy"));
    await reply(server);
    expect(text()).toContain(t.closed(1));
    expect(text()).toContain(t.unconfirmed(1));
    expect(text()).toContain(t.refused(en.reasons.agent_busy!));
    expect(text()).toContain(t.accepted);
    expect(text()).not.toContain(t.notAsked);
    await fireEvent.click(button(t.close, dialog()));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(server.fake.reconnect).not.toHaveBeenCalled();
  });

  it("shows a new name and has to be opened again", async () => {
    const server = page();
    await openFromDesk(server);
    server.fake.push(named({ a: "B", b: "A" }));
    await tick();
    expect(boxes()).toEqual(["C · Lead Ready", "B Idle", "A Thinking"]);
    expect(within(dialog()).getByRole("alert").textContent).toBe(t.renamed);
    const all = within(dialog()).getAllByRole<HTMLInputElement>("checkbox");
    expect([button(t.go, dialog()), ...all].every(({ disabled }) => disabled)).toBe(true);
    await fireEvent.click(button(en.matters.cancel, dialog()));
    await openFromDesk(server);
    for (const box of within(dialog()).getAllByRole("checkbox", { name: /^[BC]/ }))
      await fireEvent.click(box);
    await fireEvent.click(button(t.go, dialog()));
    await reply(server, listed());
    while (server.calls.length > 0) await reply(server);
    expect(changes(server.fake)).toEqual(["close k1", "close k2", "session_reset clear b"]);
  });

  it("tells equal names and a deleted agent apart by the id", async () => {
    const server = page("#/desk/r1", [...EVENTS, named({ a: "Twin", b: "Twin" })]);
    await openFromDesk(server);
    expect(boxes()).toEqual(["C · Lead Ready", "Twin (a) Idle", "Twin (b) Thinking"]);
    await fireEvent.click(button(t.go, dialog()));
    await reply(server, listed());
    server.fake.push(named({ a: "a", b: "a" }));
    await tick();
    expect(boxes()).toEqual(["C · Lead Ready", "a (a) Idle", "a (b) Thinking"]);
    server.fake.push(named({ a: "C" }));
    await tick();
    expect(boxes()).toEqual(["C (c) · Lead Ready", "C (a) Idle", "B Thinking"]);
    const gone: [string, unknown] = ["agent_deleted", { agent_id: "b" }];
    server.fake.push(named({ b: "Bea", a: "Twin" }), gone, CUT_AGENTS);
    await reply(server);
    expect(text()).toContain(t.unasked(1, "C, Twin (a), Twin (b)"));
  });

  it("says why the run stopped and what was not asked for", async () => {
    const server = page();
    await openFromDesk(server);
    await fireEvent.click(button(t.go, dialog()));
    await reply(server, listed());
    server.fake.push(CUT_AGENTS);
    await reply(server);
    expect(text()).toContain(t.stops.agents);
    expect(text()).toContain(t.unasked(1, "C, A, B"));
    expect(text()).toContain(t.notAsked);
  });

  /** The lines below the row of an agent. */
  const said = (name: string) => {
    const box = within(dialog()).getByRole("checkbox", { name: new RegExp(`^${name} `) });
    return [...box.closest("li")!.querySelectorAll("p")].map((line) => line.textContent);
  };

  it.each([
    ["en", en],
    ["ja", ja],
  ] as const)("says acceptance and seen resets apart, in %s", async (locale, words) => {
    i18n.locale = locale;
    const w = words.deskReset;
    const server = page();
    await fireEvent.click(button(w.open));
    await reply(server, listed());
    await fireEvent.click(button(w.go, dialog()));
    await reply(server, listed());
    for (let at = 0; at < 5; at += 1) await reply(server);
    const of = (agent_id: string, request_id: string) => ({ agent_id, request_id, mode: "clear" });
    server.fake.push(
      ["session_reset_started", of("a", "1")],
      ["session_reset_completed", of("a", "1")],
      ["session_reset_started", of("b", "2")],
    );
    await tick();
    expect(said("A")).toEqual([w.accepted, w.seen(w.complete)]);
    expect(said("B")).toEqual([w.accepted, w.seen(w.running)]);
    server.fake.push(["session_reset_failed", { ...of("c", "3"), reason: "spawn_failed" }]);
    await tick();
    expect(said("C")).toEqual([w.accepted, w.seen(w.failed(words.reasons.spawn_failed!))]);
    server.fake.link = { ...server.fake.link, phase: "connecting" };
    await tick();
    expect(said("B")).toEqual([w.accepted, w.seen(w.running), w.endUnknown]);
    // The one that completed stays so, and is not said to be the one that was asked for.
    const complete =
      locale === "en"
        ? "Heard of a reset of this agent: complete. It is not known whose request it was."
        : "このエージェントのリセットの報告: 完了。どの依頼によるものかは分かりません。";
    expect(said("A")[1]).toBe(complete);
  });

  it("asks for one new connection when the result is closed, and not before", async () => {
    const server = page();
    await openFromDesk(server);
    await fireEvent.click(button(t.go, dialog()));
    await reply(server, listed());
    await reply(server, LOST);
    await reply(server);
    await reply(server, LOST);
    await reply(server);
    await reply(server);
    expect(text()).toContain(t.unknown);
    expect(server.fake.reconnect).not.toHaveBeenCalled();
    expect(screen.queryByText(en.roomActions.uncertain)).toBeNull();
    await fireEvent.click(button(t.close, dialog()));
    expect(server.fake.reconnect).toHaveBeenCalledTimes(1);
    expect(server.fake.changes.notes).toEqual([]);
  });

  it("closes at once when the role goes, without a new connection", async () => {
    const server = page();
    await openFromDesk(server);
    await fireEvent.click(button(t.go, dialog()));
    await reply(server, listed());
    await reply(server, LOST);
    server.fake.operator = false;
    await tick();
    expect(screen.queryByRole("dialog")).toBeNull();
    await reply(server);
    expect(changes(server.fake)).toEqual(["close k1", "close k2"]);
    expect(server.fake.reconnect).not.toHaveBeenCalled();
  });

  it("says to open it again when nothing can be reset or the footing is gone", async () => {
    const none = page();
    await fireEvent.click(button(t.open));
    await reply(none, listed(TALKS, { conversations_incomplete: true }));
    expect(text()).toContain(t.noTargets);
    expect(within(dialog()).queryByRole("button", { name: t.go })).toBeNull();
    await fireEvent.click(button(t.close, dialog()));
    cleanup();

    const lost = page();
    await openFromDesk(lost);
    lost.fake.link = { ...lost.fake.link, phase: "connecting" };
    await tick();
    expect(text()).toContain(t.reopen);
    expect(button(t.go, dialog()).disabled).toBe(true);
    lost.fake.reconnected(EVENTS);
    await tick();
    expect(button(t.go, dialog()).disabled).toBe(true);
  });

  it("is one at a time, and a late reply leaves the next one alone", async () => {
    const server = page();
    await fireEvent.click(button(t.open));
    const first = server.fake.changes.deskReset;
    server.fake.changes.askToReset("r2");
    expect(server.fake.changes.deskReset).toBe(first);
    await fireEvent.click(button(en.matters.cancel, dialog()));
    await fireEvent.click(button(t.open));
    // The reply to the first one.
    await reply(server, listed());
    expect(text()).toContain(t.asking);
    await reply(server, listed([]));
    expect(text()).toContain(t.conversations(0));
  });

  it("cannot be opened without a connection", async () => {
    const server = page();
    expect(button(t.open).disabled).toBe(false);
    server.fake.link = { ...server.fake.link, phase: "connecting" };
    await tick();
    expect(button(t.open).disabled).toBe(true);
  });

  it("is at the end of a desk and in the waiting room, for operators", async () => {
    const lobby = page("", [agents(), rooms({ ...AT, x: "lobby" })]);
    expect(screen.queryByRole("button", { name: t.open })).toBeNull();
    await fireEvent.click(button(t.openLobby));
    await reply(lobby, listed());
    expect(within(dialog()).getByRole("heading").textContent).toBe(t.title(en.desks.waitingRoom));
    expect(boxes()).toEqual(["X Idle"]);
    cleanup();
    for (const hash of ["", "#/desk/r1"]) {
      const viewer = stage(EVENTS, hash);
      viewer.fake.operator = false;
      render(Root, { app: viewer.fake.app });
      expect(screen.queryByRole("button", { name: /^Reset/ })).toBeNull();
      cleanup();
    }
  });

  it("has a row for each of forty agents", async () => {
    const ids = Array.from({ length: 40 }, (_, at) => `n${String(at).padStart(2, "0")}`);
    const server = page("#/desk/r1", [
      agents(Object.fromEntries(ids.map((id) => [id, "idle"]))),
      rooms(Object.fromEntries(ids.map((id) => [id, "r1"]))),
    ]);
    await fireEvent.click(button(t.open));
    await reply(server, listed([]));
    expect(boxes()).toHaveLength(40);
  });
});

describe("all desks", () => {
  /** a to d at r1, x at r2, y in the waiting room since the list, z at a desk that is gone. */
  const MORE = { ...STATES, y: "idle", z: "idle" };
  const FULL: Events = [agents(MORE), rooms({ ...AT, z: "zz" })];
  const STAY = [talk("k6", "a", "z"), talk("k7", "ghost", "a"), talk("k8")];
  const ALL = [...TALKS, talk("k5", "x", "y"), ...STAY];
  const CONVERSATIONS = ["k1", "k2", "k3", "k5"];

  function start(events: Events = FULL) {
    const server = stage(events, "");
    const reset = new DeskReset(null, {
      link: () => server.fake.link,
      channel: () => server.fake.channel(),
      operator: () => server.fake.operator,
      seats: () => ["x", "c", "a", "b", "y"],
    });
    stops.push(watch(() => reset.observe()));
    void reset.load();
    return { ...server, reset };
  }
  async function opened(events: Events = FULL, rows: unknown = ALL) {
    const server = start(events);
    await server.answer(listed(rows));
    return server;
  }
  async function second(change: Events, rows: unknown = ALL) {
    const server = await opened();
    void server.reset.run();
    server.fake.push(...change);
    await server.answer(listed(rows));
    await finish(server);
    return server;
  }

  it("are every known agent and the conversations among them, also between desks", async () => {
    const { reset } = await opened();
    expect(reset.phase).toBe("ready");
    expect(reset.targets).toEqual({
      members: ["a", "b", "c", "d", "x", "y"],
      conversations: CONVERSATIONS,
      agents: ["a", "b", "c", "x", "y"],
      leftOut: ["z"],
      stay: ["k6", "k7", "k8"],
    });
    expect(reset.rows.map(({ agentId, roomId }) => [agentId, roomId])).toEqual([
      ["x", "r2"],
      ["c", "r1"],
      ["a", "r1"],
      ["b", "r1"],
      ["y", "lobby"],
    ]);
  });

  it("is one run over all desks: the conversations, then the agents, by id", async () => {
    const server = await second([]);
    expect(changes(server.fake)).toEqual([
      ...CONVERSATIONS.map((id) => `close ${id}`),
      ...["a", "b", "c", "x", "y"].map((id) => `session_reset clear ${id}`),
    ]);
    expect(sent(server.fake).filter((line) => line.startsWith("list"))).toHaveLength(2);
    expect(server.reset.since).toEqual({ conversations: 0, agents: [] });
  });

  it("leaves a deleted agent and its conversations alone, and does not name it", async () => {
    const gone: [string, unknown] = ["agent_deleted", { agent_id: "x" }];
    const { reset } = await opened([...FULL, gone]);
    expect(reset.targets!.agents).toEqual(["a", "b", "c", "y"]);
    expect(reset.targets!.conversations).toEqual(["k1", "k2"]);
    expect(reset.targets!.leftOut).toEqual(["z"]);
    expect(reset.targets!.stay).toEqual(["k3", "k5", "k6", "k7", "k8"]);
  });

  const UNSURE: [string, Events, Outcome][] = [
    ["a refused request", [], no("forbidden")],
    ["no answer", [], LOST],
    ["a cut reply", [], listed(ALL, { conversations_incomplete: true })],
    ["a cut list of desks", [CUT_DESKS], listed(ALL)],
    ["a cut list of agents", [CUT_AGENTS], listed(ALL)],
    ["a conversation without an id", [], listed([...ALL, { participants: ["a"], status: "open" }])],
  ];

  it.each(UNSURE)("has no targets with %s, at either look", async (_, events, outcome) => {
    const first = start([...FULL, ...events]);
    await first.answer(outcome);
    expect(first.reset.phase).toBe("none");
    const later = await opened();
    void later.reset.run();
    later.fake.push(...events);
    await later.answer(outcome);
    expect([later.reset.phase, changes(later.fake)]).toEqual(["none", []]);
  });

  it("has none while the list of the desks has not arrived", async () => {
    const { reset } = await opened([agents(MORE)]);
    expect(reset.phase).toBe("none");
  });

  it("asks only for what both looks have, and says what came up since", async () => {
    const server = await second(
      [agents({ ...MORE, d: "idle", c: "disconnected" }), rooms({ ...AT, a: "r2", z: "zz" })],
      [...ALL.slice(1), talk("k9", "a", "b"), talk("k10", "d", "a")],
    );
    expect(changes(server.fake)).toEqual([
      ...["k2", "k3", "k5"].map((id) => `close ${id}`),
      ...["a", "b", "x", "y"].map((id) => `session_reset clear ${id}`),
    ]);
    expect(server.reset.since).toEqual({ conversations: 2, agents: ["d"] });
    expect(row(server.reset, "c").answer).toEqual({ kind: "away" });
    expect(server.reset.targets!.conversations).toEqual(["k2", "k3", "k5"]);
  });

  it("says what came up also if its desk is not known", async () => {
    const server = await second(
      [agents({ ...MORE, v: "idle" }), rooms({ ...AT, z: "zz", v: "zz" })],
      [...ALL, talk("k9", "a", "v"), talk("k10", "a", "ghost")],
    );
    expect(server.reset.since).toEqual({ conversations: 2, agents: ["v"] });
    expect(changes(server.fake)).toHaveLength(9);
  });

  it("does not call new what was left out before and is known now", async () => {
    const server = await second([rooms({ ...AT, z: "r2" })]);
    expect(server.reset.since).toEqual({ conversations: 0, agents: [] });
    expect(changes(server.fake)).not.toContain("close k6");
    expect(changes(server.fake)).not.toContain("session_reset clear z");
  });

  it("closes nothing more once the list of the desks is cut", async () => {
    const server = await opened();
    void server.reset.run();
    await server.answer(listed(ALL));
    server.fake.push(CUT_DESKS);
    await server.answer();
    expect(changes(server.fake)).toEqual(["close k1"]);
    expect([server.reset.phase, server.reset.stopped]).toEqual(["over", "desks"]);
  });

  it("does not ask an agent that is back after the second look missed it", async () => {
    const server = await opened();
    void server.reset.run();
    server.fake.push(agents({ ...MORE, c: "disconnected" }));
    await server.answer(listed(ALL));
    server.fake.push(agents(MORE));
    await finish(server);
    expect(changes(server.fake)).not.toContain("session_reset clear c");
    expect(row(server.reset, "c").answer).toEqual({ kind: "away" });
  });

  it("does not ask an agent whose desk went away between the looks", async () => {
    const server = await second([rooms({ ...AT, x: "yy", z: "zz" })]);
    expect(changes(server.fake)).not.toContain("session_reset clear x");
    expect(changes(server.fake)).not.toContain("close k3");
    expect(row(server.reset, "x").answer).toBeNull();
  });

  it("does not mind a move while it asks first", async () => {
    const server = start();
    server.fake.push(rooms({ ...AT, a: "r2", z: "zz" }));
    await server.answer(listed(ALL));
    expect(server.reset.phase).toBe("ready");
  });

  it("goes on after a refusal and a missing answer, and stops with its footing", async () => {
    const server = await opened();
    void server.reset.run();
    await server.answer(listed(ALL));
    await server.answer(no("conversation_closed"));
    await server.answer(LOST);
    await server.answer();
    await server.answer();
    await server.answer(no("agent_busy"));
    server.fake.push(CUT_AGENTS);
    await server.answer();
    expect(server.calls).toHaveLength(0);
    expect(changes(server.fake)).toHaveLength(6);
    const { closed, unconfirmed, stopped } = server.reset;
    expect([closed, unconfirmed, stopped]).toEqual([2, 2, "agents"]);
    expect(row(server.reset, "x").answer).toBeNull();
  });

  const openAll = async (rows: unknown = ALL, events: Events = FULL) => {
    const server = page("", events);
    await fireEvent.click(button(i18n.t.deskReset.openAll));
    await reply(server, listed(rows));
    return server;
  };
  const go = () => within(dialog()).getAllByRole<HTMLButtonElement>("button").at(-1)!;

  it("shows every row when room labels collide", async () => {
    const events: Events = [
      agents({ a: "idle", b: "idle", c: "idle" }),
      [
        "rooms_snapshot",
        {
          rooms: [
            { id: "first000", name: "First" },
            { id: "second00", name: "First" },
            { id: "third000", name: "First (first000)" },
          ],
          memberships: { a: "first000", b: "second00", c: "third000" },
        },
      ],
    ];
    await openAll([], events);
    expect(within(dialog()).getAllByRole("heading", { level: 3 })).toHaveLength(3);
    expect(boxes()).toHaveLength(3);
    const choices = within(dialog()).getAllByRole<HTMLInputElement>("checkbox");
    expect(choices.map(({ checked }) => checked)).toEqual([true, true, true]);
    expect(button(i18n.t.deskReset.goAll(3, 0), dialog()).disabled).toBe(false);
  });

  it("keeps the desk count from the first targets", async () => {
    const server = await openAll();
    const amount = "2 desks, 5 connected agents, 4 conversations open between agents";
    expect(text()).toContain(amount);
    server.fake.push([
      "rooms_snapshot",
      { rooms: [...ROOMS, { id: "r3", name: "New" }], memberships: AT },
    ]);
    await tick();
    expect(text()).toContain(amount);
  });

  it("says how much, who is left out and what it will ask for", async () => {
    await openAll();
    expect(within(dialog()).getByRole("heading", { level: 2 }).textContent).toBe(t.titleAll);
    expect(text()).toContain("2 desks, 5 connected agents, 4 conversations open between agents");
    expect(text()).toContain(t.leftOut("Z"));
    expect(text()).toContain(t.stay(3));
    for (const note of [t.forgets, t.atWork, t.noWayBack, t.alsoLeftOut(4)]) {
      expect(text()).toContain(note);
    }
    expect(text()).not.toContain(t.checkedOnce);
    const desks = within(dialog()).getAllByRole("heading", { level: 3 });
    expect(desks.map((desk) => desk.textContent)).toEqual(["Team", "Other", en.desks.waitingRoom]);
    expect(boxes()).toEqual(["C · Lead Ready", "A Idle", "B Thinking", "X Idle", "Y Idle"]);
    expect(go().textContent!.trim()).toBe("Reset 5 agents, close 4 conversations");
    const checks = within(dialog()).getAllByRole("checkbox");
    for (const box of checks.slice(1)) await fireEvent.click(box);
    expect(go().textContent!.trim()).toBe("Reset 1 agent, close 4 conversations");
    await fireEvent.click(checks[0]!);
    expect(go().textContent!.trim()).toBe("Close 4 conversations");
    expect(go().disabled).toBe(false);
  });

  it("names those without a row by the same rule", async () => {
    const server = await openAll([]);
    server.fake.push(named({ x: "X", z: "Zed" }));
    await tick();
    expect(text()).toContain(t.leftOut("Zed"));
    server.fake.push(["agent_deleted", { agent_id: "z" }]);
    await tick();
    expect(text()).toContain(t.leftOut("Z (z)"));
    await fireEvent.click(go());
    server.fake.push(agents({ ...MORE, v: "idle" }), rooms({ ...AT, v: "r2" }));
    await reply(server, listed([]));
    while (server.calls.length > 0) await reply(server);
    expect(text()).toContain(t.since(0, "V"));
    server.fake.push(named({ v: "Vee", x: "V" }), ["agent_deleted", { agent_id: "v" }]);
    await tick();
    expect(text()).toContain(t.since(0, "V (v)"));
  });

  it("says nothing of closing without a conversation", async () => {
    await openAll([]);
    expect(go().textContent!.trim()).toBe("Reset 5 agents");
    expect(text()).not.toContain(t.alsoLeftOut(0));
    expect(text()).toContain(t.noWayBack);
  });

  it("names its button in Japanese by what it will ask for", () => {
    const { goAll } = ja.deskReset;
    expect([goAll(5, 2), goAll(5, 0), goAll(0, 2), goAll(0, 0)]).toEqual([
      "5 人をリセットし、会話 2 件を閉じる",
      "5 人をリセット",
      "会話 2 件を閉じる",
      "リセット",
    ]);
  });

  it("never says that no conversation stays open", async () => {
    await openAll(TALKS, EVENTS);
    expect(text()).not.toContain("stay open");
    expect(text()).not.toContain("Left out");
    cleanup();
    await openAll([...TALKS, ...STAY.slice(1)], EVENTS);
    expect(text()).toContain(t.stay(2));
  });

  it("cannot go with nothing to ask for", async () => {
    await openAll([]);
    for (const box of within(dialog()).getAllByRole("checkbox")) await fireEvent.click(box);
    expect(go().disabled).toBe(true);
    expect(go().textContent!.trim()).toBe(t.go);
  });

  it("counts while it runs, stays until the end, and says what came up since", async () => {
    const server = await openAll();
    await fireEvent.click(go());
    await reply(server, listed([...ALL, talk("k9", "a", "b")]));
    await reply(server);
    expect(text()).toContain(t.closed(1));
    expect(button(en.matters.cancel, dialog()).disabled).toBe(true);
    while (server.calls.length > 0) await reply(server);
    expect(text()).toContain(t.closed(4));
    expect(text()).toContain(t.since(1, ""));
    await fireEvent.click(button(t.close, dialog()));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("says nothing of what came up if nothing did", async () => {
    const server = await openAll();
    await fireEvent.click(go());
    await reply(server, listed(ALL));
    while (server.calls.length > 0) await reply(server);
    expect(text()).not.toContain("Came up");
  });

  it("is one at a time with the reset of a desk", async () => {
    const server = await openAll();
    server.fake.changes.askToReset("r1");
    expect(server.fake.changes.deskReset).toEqual({ roomId: null });
    await fireEvent.click(button(en.matters.cancel, dialog()));
    server.fake.changes.askToReset("r1");
    server.fake.changes.askToReset(null);
    expect(server.fake.changes.deskReset).toEqual({ roomId: "r1" });
  });

  it("is on the list, for an operator, with a desk, and off without a connection", async () => {
    const server = page("", FULL);
    const name = { name: t.openAll };
    expect(screen.getAllByRole("button", name)).toHaveLength(1);
    server.fake.link = { ...server.fake.link, phase: "connecting" };
    await tick();
    expect(button(t.openAll).disabled).toBe(true);
    server.fake.operator = false;
    await tick();
    expect(screen.queryByRole("button", name)).toBeNull();
    cleanup();
    page("", [agents(), ["rooms_snapshot", { rooms: [ROOMS[0]], memberships: {} }]]);
    expect(screen.queryByRole("button", name)).toBeNull();
    cleanup();
    page("#/desk/r1", FULL);
    expect(screen.queryByRole("button", name)).toBeNull();
  });
});

describe("closing a matter", () => {
  const matter = (room: string): [string, unknown] => [
    "matters_snapshot",
    {
      matters: [
        {
          id: "m1",
          room_id: room,
          room_name: "X",
          title: "Ship",
          goal: null,
          opened_at: at(1),
          closed_at: null,
        },
      ],
    },
  ];
  async function closing(room = "r1", hash = "#/desk/r1", choose = true) {
    const server = page(hash, [...EVENTS, matter(room)]);
    await fireEvent.click(button(en.matters.close));
    if (choose) await fireEvent.click(within(dialog()).getByRole("checkbox"));
    await fireEvent.click(button(en.matters.close, dialog()));
    return server;
  }

  it("leads to the reset of the desk, if that was chosen and it was closed", async () => {
    const server = await closing();
    // The list without the matter can come before the reply.
    server.fake.push(["matters_snapshot", { matters: [] }]);
    await reply(server);
    expect(within(dialog()).getByRole("heading").textContent).toBe(t.title("Team"));
    await reply(server, listed());
    expect(sent(server.fake)).toEqual(["close_matter undefined undefined", "list room_cleanup"]);
  });

  it("opens nothing for an answer that comes in the next login", async () => {
    const server = await closing();
    server.fake.nextLogin();
    await reply(server);
    expect(server.fake.changes.deskReset).toBeNull();
    expect(screen.queryByRole("heading", { name: t.title("Team") })).toBeNull();
  });

  it("leaves an open reset alone when its own answer comes later", async () => {
    const server = await closing();
    await fireEvent.click(button(t.open));
    const first = server.fake.changes.deskReset;
    await reply(server);
    expect(server.fake.changes.deskReset).toBe(first);
    await reply(server, listed());
    expect(screen.getAllByRole("heading", { name: t.title("Team") })).toHaveLength(1);
  });

  it.each([
    ["it is not chosen", false, done()],
    ["it is refused", true, no("forbidden")],
    ["it is not confirmed", true, LOST],
  ])("offers no reset when %s", async (_name, choose, outcome) => {
    const server = await closing("r1", "#/desk/r1", choose);
    await reply(server, outcome as Outcome);
    expect(server.fake.changes.deskReset).toBeNull();
  });

  it("is offered for the waiting room, and not for a desk that is gone", async () => {
    const waiting = await closing("lobby", "");
    await reply(waiting);
    expect(waiting.fake.changes.deskReset).toEqual({ roomId: "lobby" });
    cleanup();
    const gone = page("", [...EVENTS, matter("zz")]);
    await fireEvent.click(button(en.matters.close));
    expect(within(dialog()).queryByRole("checkbox")).toBeNull();
    expect(gone.fake.changes.deskReset).toBeNull();
  });
});

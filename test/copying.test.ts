import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TeamCopy, type CopyPorts } from "../src/copying.svelte";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import { LaunchChoice } from "../src/ui/choice.svelte";
import { sourceOf } from "../src/ui/copy";
import { directories } from "../src/ui/launch";
import Root from "../src/ui/Root.svelte";
import { wire } from "./envelope";
import { FakeApp, state, type Events } from "./fake-app.svelte";

const t = en.copy;
const w = en.launch;
beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

const model = (value: string, ...efforts: string[]) => ({
  value,
  display_name: value.toUpperCase(),
  effort_levels: efforts,
});
const persona = (id: string, name: string) => ({ id, name, sprite_set: id });
const both = { sandbox: true, approval: true };
const PC: Json = {
  host_id: "pc",
  personas: [persona("ao", "Ao"), persona("fuji", "Fuji")],
  cwd_allowlist: ["/work/a", "/work/b"],
  capabilities: ["claude-code", "codex", "antigravity", "grok"],
  engines: [
    { id: "claude-code", models: [model("opus", "low", "high"), model("haiku")] },
    { id: "codex", models: [], launch_permission_axes: { sandbox: true, approval: false } },
    { id: "antigravity", models: [], launch_permission_axes: both },
    { id: "grok", models: [], launch_permission_axes: { sandbox: false, approval: false } },
  ],
};
const hosts = (host: Json = PC): [string, unknown] => ["hosts", { hosts: { pc: host } }];
const agent = (id: string, ext: Json, more: Json = {}) =>
  wire(`pc.${id}`, { persona: persona("ao", "Ao"), display_name: id, ext, ...more });
const chosen = { model: "opus", model_source: "launch", effort: "high", effort_source: "launch" };
const CLAUDE_EXT = { engine: "claude-code", permission_mode: "plan", effective: chosen };
const control = (requested: Json, status = "pending") => ({
  engine: "codex",
  permission_control: { revision: 1, requested, status, constraints: {} },
});
const WRITES = { sandbox: "workspace-write", network_access: false };
const seats = (rows: Record<string, Json>, more: Json = {}): [string, unknown] => [
  "snapshot",
  {
    agents: Object.fromEntries(Object.entries(rows).map(([id, row]) => [`pc.${id}`, row])),
    ...more,
  },
];
const TEAM = {
  ada: agent("ada", CLAUDE_EXT),
  bea: agent("bea", control(WRITES)),
  cor: agent("cor", { ...CLAUDE_EXT, permission_mode: "default" }),
};
const ids = (rows: Json) => Object.keys(rows).map((id) => `pc.${id}`);
const rooms = (list: readonly string[] = ["r1"], more: Json = {}): [string, unknown] => [
  "rooms_snapshot",
  {
    rooms: [{ id: "lobby", name: null }, ...list.map((id) => ({ id, name: `Desk ${id}` }))],
    memberships: Object.fromEntries(ids(TEAM).map((id) => [id, "r1"])),
    ...more,
  },
];
const EVENTS: Events = [seats(TEAM), rooms(), hosts()];
const settle = () => new Promise((resolve) => setTimeout(resolve));
const done = (reply: Json = {}): Outcome => ({ kind: "done", reply });
const no = (reason: string): Outcome => ({ kind: "refused", reason });
const LOST: Outcome = { kind: "unconfirmed" };
const MADE = done({ room: { id: "r9", name: "New" } });

const from = (ext: Json, more: Events = [hosts()]) => {
  const lobby = state([seats({ x: agent("x", ext) }), ...more]);
  const source = sourceOf(lobby, "pc.x", lobby.hosts!);
  const choice = new LaunchChoice(source.draft, () => ({ hosts: lobby.hosts, rooms: null }), true);
  choice.observe();
  return { ...source, draft: choice.draft, lost: choice.lost, choice };
};

describe("what a row is filled with", () => {
  it("is what the agent was started with", () => {
    const { draft, lost, permission } = from(CLAUDE_EXT);
    expect(draft).toMatchObject({
      host: "pc",
      persona: "ao",
      name: "x",
      directory: null,
      engine: "claude-code",
      model: "opus",
      effort: "high",
      mode: "plan",
      sandbox: null,
      approval: null,
      prompt: "",
    });
    expect([lost, permission]).toEqual([{}, "reported"]);
    const fallback = { ...CLAUDE_EXT, model: "haiku", model_source: "fallback" };
    expect(from(fallback).draft.model).toBe("opus");
  });

  it("leaves the name of the persona to the persona", () => {
    const lobby = state([seats({ x: agent("x", CLAUDE_EXT, { display_name: "Ao" }) }), hosts()]);
    expect(sourceOf(lobby, "pc.x", lobby.hosts!).draft.name).toBe("");
  });

  it.each([
    ["launch", "config"],
    ["config", "launch"],
    ["config", "config"],
  ])("copies a %s model and %s effort, also during fallback", (modelSource, effortSource) => {
    const effective = { ...chosen, model_source: modelSource, effort_source: effortSource };
    const ext = { ...CLAUDE_EXT, model: "haiku", model_source: "fallback", effective };
    expect(from(ext)).toMatchObject({
      draft: { model: "opus", effort: "high" },
      notCopied: { model: null, effort: null },
    });
  });

  it.each(["default", "env", "unknown", undefined])(
    "leaves out a model or effort with source %s",
    (source) => {
      const ext = { ...CLAUDE_EXT, model: "haiku", effort: "low" };
      const noModel = {
        model: chosen.model,
        effort: chosen.effort,
        effort_source: "config",
        ...(source === undefined ? {} : { model_source: source }),
      };
      const noEffort = {
        model: chosen.model,
        model_source: "config",
        effort: chosen.effort,
        ...(source === undefined ? {} : { effort_source: source }),
      };
      expect(from({ ...ext, effective: noModel })).toMatchObject({
        draft: { model: "", effort: "" },
        notCopied: { model: "opus", effort: "high" },
      });
      expect(from({ ...ext, effective: noEffort })).toMatchObject({
        draft: { model: "opus", effort: "" },
        notCopied: { model: null, effort: "high" },
      });
    },
  );

  it("names reported values when the agent has no effective choices", () => {
    const ext = { engine: "muse", model: "opus", model_source: "launch", effort: "high" };
    expect(from(ext)).toMatchObject({
      draft: { model: "", effort: "" },
      notCopied: { model: "opus", effort: "high" },
    });
  });

  it("asks again for what the host does not offer", () => {
    const old = { ...CLAUDE_EXT, permission_mode: "odd", effective: { ...chosen, model: "gone" } };
    expect(from(old)).toMatchObject({
      draft: { model: "gone", effort: "high", mode: null },
      lost: { mode: "odd" },
      notCopied: { model: null, effort: null },
    });
    const none: Events = [["hosts", { hosts: {} }]];
    expect(from(CLAUDE_EXT, none)).toMatchObject({
      draft: { host: null, persona: null, engine: null },
      lost: { host: "pc", persona: "ao", engine: "claude-code" },
    });
  });

  it("keeps what a cut list of hosts does not tell, and sends nothing before it is known", () => {
    for (const ext of [CLAUDE_EXT, control(WRITES)]) {
      const cut: Events = [["hosts", { hosts: {}, hosts_incomplete: true }]];
      const { draft, lost, choice } = from(ext, cut);
      expect(draft).toMatchObject({ host: "pc", persona: "ao", engine: ext.engine });
      expect(draft).toMatchObject(
        ext.engine === "codex" ? { network: false } : { model: "opus", effort: "high" },
      );
      expect([lost, choice.isUnsure, choice.settled]).toEqual([{}, true, false]);
    }
  });

  it("takes the permission that was asked for last, and says so", () => {
    expect(from(control({ ...WRITES, network_access: true }))).toMatchObject({
      draft: { sandbox: "workspace-write", network: true, approval: null, mode: null },
      permission: "asked",
    });
    expect(from(control(WRITES, "applied")).draft.network).toBe(false);
    // What is reported does not count beside it.
    const wide = { sandbox: "danger-full-access", approval: "never" };
    const both = { ...control(WRITES), permission: wide, effective: { network_access: true } };
    expect(from(both).draft).toMatchObject({ sandbox: "workspace-write", network: false });
    const silent = from(control({ sandbox: "workspace-write" }));
    expect(silent.draft).toMatchObject({ sandbox: "workspace-write", network: null });
    expect(from(control({ sandbox: "read-only", network_access: true })).draft.network).toBeNull();
  });

  it("takes nothing from a request that failed or is not confirmed", () => {
    for (const status of ["failed", "unknown"]) {
      const { draft, lost, permission } = from(control({ ...WRITES, approval: "never" }, status));
      // It is open from the beginning, so nothing took it away.
      expect(lost).toEqual({});
      expect(draft).toMatchObject({ sandbox: null, network: null, approval: null });
      expect(permission).toBe(status);
    }
  });

  it("else takes what is reported, as far as it is", () => {
    const report = (permission: Json, effective: Json = {}) =>
      from({ engine: "antigravity", permission, effective });
    const all = { sandbox: "workspace-write", approval: "untrusted", enforcement: "advisory" };
    expect(report(all, { network_access: false })).toMatchObject({
      draft: { sandbox: "workspace-write", approval: "untrusted", network: false },
      permission: "reported",
    });
    expect(report(all).draft.network).toBeNull();
    expect(report({ sandbox: "read-only" }).draft).toMatchObject({ approval: null });
    expect(report({ ...all, enforcement: "mode" })).toMatchObject({
      draft: { sandbox: null, approval: null },
      permission: null,
    });
    expect(report({ sandbox: "read-only", approval: "local" }).lost).toEqual({ approval: "local" });
    expect(from({ engine: "claude-code" })).toMatchObject({
      draft: { mode: null },
      permission: null,
    });
  });

  it("asks for nothing that the host does not let one choose, and names it", () => {
    const permission = { sandbox: "danger-full-access", approval: "on-request" };
    const { draft, lost, notAsked } = from({ engine: "grok", permission });
    expect([draft.sandbox, draft.approval, lost]).toEqual([null, null, {}]);
    expect(notAsked).toEqual(permission);
  });

  it("opens everything below another host, also what was started there before", () => {
    // With one directory and one engine a start of its own would choose them.
    const other = {
      host_id: "far",
      personas: [persona("ao", "Ao")],
      cwd_allowlist: ["/far"],
      capabilities: ["claude-code"],
      engines: [{ id: "claude-code", models: [] }],
    };
    const all: Events = [["hosts", { hosts: { pc: PC, far: other } }]];
    directories.keep("far", "/far");
    const { choice } = from(CLAUDE_EXT, all);
    choice.choose("host", "far");
    expect(choice.draft).toMatchObject({
      host: "far",
      persona: null,
      directory: null,
      engine: null,
      model: "",
      effort: "",
      mode: null,
      sandbox: null,
      network: null,
      approval: null,
    });
    expect(choice.settled).toBe(false);
  });

  it("is only host, persona and name of an agent that is not connected", () => {
    const off = agent("x", CLAUDE_EXT, { state: "disconnected" });
    const lobby = state([seats({ x: off }), hosts()]);
    expect(sourceOf(lobby, "pc.x", lobby.hosts!)).toMatchObject({
      draft: { host: "pc", persona: "ao", name: "x", engine: null, model: "", mode: null },
      notCopied: { model: null },
    });
  });
});

/** An attempt with all of the team, whose directories are chosen. */
function attempt(events = EVENTS, agentIds: readonly string[] = ids(TEAM)) {
  const fake = new FakeApp("#/desk/r1", events, {});
  const create = vi.fn<CopyPorts["create"]>(async () => MADE);
  const start = vi.fn<CopyPorts["start"]>(async () => done({ agent_id: "pc.new" }));
  const copy = new TeamCopy(agentIds, {
    link: () => fake.link,
    generation: () => fake.generation,
    operator: () => fake.operator,
    read: fake.request,
    create,
    start,
  });
  copy.name = "New";
  for (const { choice } of copy.rows) choice.choose("directory", "/work/a");
  const push = (...more: Events) => {
    fake.push(...more);
    copy.observe();
  };
  const reconnected = (...more: Events) => {
    fake.reconnected(more);
    copy.observe();
  };
  const results = () =>
    copy.rows.map(({ result }) =>
      result?.kind === "skipped"
        ? result.why
        : result?.kind === "refused"
          ? result.reason
          : result?.kind,
    );
  const asked = () => start.mock.calls.map(([draft]) => [draft.name, draft.room]);
  return { fake, copy, create, start, push, reconnected, results, asked };
}

/** An answer that is given later. */
function held() {
  let give: (outcome: Outcome) => void = () => {};
  const answer = new Promise<Outcome>((resolve) => (give = resolve));
  return { answer: () => answer, give: async (outcome: Outcome) => (give(outcome), settle()) };
}

describe("the desk", () => {
  it("is made once, and then each row is asked for at it", async () => {
    const { copy, create, asked, results } = attempt();
    copy.name = "  New  ";
    await Promise.all([copy.start(), copy.start()]);
    await copy.start();
    expect(create.mock.calls).toEqual([["New"]]);
    expect(asked()).toEqual([
      ["ada", "r9"],
      ["bea", "r9"],
      ["cor", "r9"],
    ]);
    expect(results()).toEqual(["passed_on", "passed_on", "passed_on"]);
    expect(copy.left).toEqual([]);
  });

  it("is needed with a name, a row and nothing open", () => {
    const { copy, fake } = attempt();
    expect(copy.canStart).toBe(true);
    for (const name of ["", "  ", "a\tb", "\u200b", " \u200d "]) {
      copy.name = name;
      expect(copy.canStart).toBe(false);
    }
    copy.name = "New";
    for (const row of copy.rows) row.taken = false;
    expect(copy.canStart).toBe(false);
    copy.rows[1]!.taken = true;
    copy.rows[0]!.choice.draft.directory = null;
    // Only the rows that are taken count.
    expect(copy.canStart).toBe(true);
    copy.rows[0]!.taken = true;
    expect(copy.canStart).toBe(false);
    copy.rows[0]!.taken = false;
    fake.operator = false;
    expect(copy.canStart).toBe(false);
    fake.operator = true;
    fake.link = { ...fake.link, phase: "waiting" };
    expect(copy.canStart).toBe(false);
  });

  it("is left with nothing lost only before anything was typed or chosen", () => {
    const fresh = () => {
      const { copy } = attempt();
      copy.name = "";
      for (const { choice } of copy.rows) {
        choice.draft.directory = null;
        choice.touched.clear();
      }
      return copy;
    };
    expect(fresh().untouched).toBe(true);
    const changes: ((copy: TeamCopy) => void)[] = [
      (copy) => (copy.name = "N"),
      (copy) => (copy.rows[0]!.taken = false),
      (copy) => (copy.rows[0]!.choice.draft.name = "other"),
      (copy) => (copy.rows[1]!.choice.draft.network = true),
      (copy) => copy.rows[0]!.choice.choose("directory", "/work/b"),
    ];
    for (const change of changes) {
      const copy = fresh();
      change(copy);
      expect(copy.untouched).toBe(false);
    }
  });

  it("says that a cut list may lack some of the team", () => {
    const cut = { snapshot_incomplete: true };
    expect(attempt().copy.incomplete).toBe(false);
    expect(attempt([seats(TEAM, cut), rooms(), hosts()]).copy.incomplete).toBe(true);
    expect(attempt([seats(TEAM), rooms(["r1"], cut), hosts()]).copy.incomplete).toBe(true);
  });

  it("that was refused starts nobody, and can be tried again", async () => {
    for (const reason of ["invalid_room_name", "forbidden", "not_connected"]) {
      const { copy, create, start } = attempt();
      create.mockResolvedValueOnce(no(reason));
      await copy.start();
      expect(copy.desk).toEqual({ kind: "refused", reason });
      expect(start).not.toHaveBeenCalled();
      expect(copy.canChange(copy.rows[0]!)).toBe(true);
      await copy.start();
      expect(start).toHaveBeenCalledTimes(3);
    }
  });

  it("that is not confirmed starts nobody, and is not tried again", async () => {
    for (const outcome of [
      LOST,
      // The server may have written it before it failed.
      no("rooms_unavailable"),
      no("unknown_error"),
      done(),
      done({ room: { name: "New" } }),
      done({ room: { id: "" } }),
    ]) {
      const { copy, create, start, push } = attempt();
      create.mockResolvedValueOnce(outcome);
      await copy.start();
      // One of the same name does not tell who made it.
      push(rooms(["r1", "r9"], { rooms: [{ id: "r9", name: "New" }] }));
      expect(copy.desk).toEqual({ kind: "unknown" });
      expect([copy.canStart, copy.isOpen, copy.left]).toEqual([false, false, []]);
      await copy.askAgain(copy.rows[0]!);
      await copy.start();
      expect([create.mock.calls.length, start.mock.calls.length]).toEqual([1, 0]);
    }
  });

  it("may be listed before its reply", async () => {
    const { copy, create, push, start } = attempt();
    const wait = held();
    create.mockImplementationOnce(wait.answer);
    void copy.start();
    push(rooms(["r1", "r9"]));
    expect(copy.busy).toBe(true);
    await wait.give(MADE);
    expect(copy.desk.kind).toBe("made");
    expect(start).toHaveBeenCalledTimes(3);
    // The one that had it is followed by one that does not.
    push(rooms(["r1"]));
    expect(copy.desk.kind).toBe("deleted");
  });

  it("is deleted once a full list lacks it after a list had it, in every order", async () => {
    const lists = { with: rooms(["r1", "r9"]), without: rooms(["r1"]) };
    const cut = (list: string[]) => rooms(list, { snapshot_incomplete: true });
    const all = { ...lists, "cut with": cut(["r1", "r9"]), "cut without": cut(["r1"]) };
    const names = Object.keys(all) as (keyof typeof all)[];
    const orders = [[]] as (typeof names)[];
    for (const order of orders)
      if (order.length < 3) orders.push(...names.map((n) => [...order, n]));
    const isDeleted = (order: typeof names) => {
      const had = order.findIndex((name) => name.endsWith("with"));
      return had >= 0 && order.slice(had).includes("without");
    };
    for (const order of orders) {
      for (let reply = 0; reply <= order.length; reply++) {
        const { copy, create, push, start, results } = attempt();
        const [desk, first] = [held(), held()];
        create.mockImplementationOnce(desk.answer);
        start.mockImplementationOnce(first.answer);
        void copy.start();
        for (const name of order.slice(0, reply)) push(all[name]);
        await desk.give(MADE);
        for (const name of order.slice(reply)) push(all[name]);
        await first.give(done({ agent_id: "pc.a" }));
        const what = `${order.join(", ")}; reply at ${reply}`;
        expect(copy.desk, what).toEqual({ kind: isDeleted(order) ? "deleted" : "made", id: "r9" });
        const before = isDeleted(order.slice(0, reply));
        expect(start, what).toHaveBeenCalledTimes(before ? 0 : isDeleted(order) ? 1 : 3);
        if (before) expect(results(), what).toEqual(["desk", "desk", "desk"]);
      }
    }
    // Many attempts, on a machine that may be busy.
  }, 60_000);

  it("counts as deleted only by a full list that can know it", async () => {
    const { copy, push, reconnected } = attempt();
    await copy.start();
    // An older list that comes late never had it.
    push(rooms(["r1"]));
    expect(copy.desk.kind).toBe("made");
    push(rooms(["r1", "r9"]));
    push(rooms(["r1"], { snapshot_incomplete: true }));
    expect(copy.desk.kind).toBe("made");
    reconnected(seats(TEAM), hosts());
    expect(copy.desk.kind).toBe("made");
    push(rooms(["r1"], { snapshot_incomplete: true }));
    expect(copy.desk.kind).toBe("made");
    push(rooms(["r1", "r9"]));
    expect(copy.desk.kind).toBe("made");
    push(rooms(["r1"]));
    expect(copy.desk.kind).toBe("deleted");
    push(rooms(["r1", "r9"]));
    expect(copy.desk.kind).toBe("deleted");
    const other = attempt();
    await other.copy.start();
    other.reconnected(seats(TEAM), rooms(["r1"]), hosts());
    expect(other.copy.desk.kind).toBe("deleted");
  });
});

describe("the rows", () => {
  /** Answers the row at this place later. */
  const holdAt = (at: number, all: ReturnType<typeof attempt>) => {
    const wait = held();
    for (let n = 0; n < at; n++) all.start.mockResolvedValueOnce(done({ agent_id: "pc.new" }));
    all.start.mockImplementationOnce(wait.answer);
    return wait;
  };

  it("go on after a refusal, unless it is about the person or the desk", async () => {
    for (const at of [0, 1, 2]) {
      const all = attempt();
      const wait = holdAt(at, all);
      void all.copy.start();
      await settle();
      await wait.give(no("invalid_cwd"));
      const want: unknown[] = ["passed_on", "passed_on", "passed_on"];
      want[at] = "invalid_cwd";
      expect(all.results()).toEqual(want);
      expect(all.copy.left).toEqual([all.copy.rows[at]]);
    }
    for (const [reason, why] of [
      ["forbidden", "role"],
      ["unknown_room", "desk"],
    ]) {
      const all = attempt();
      all.start.mockResolvedValueOnce(no(reason!));
      await all.copy.start();
      expect(all.results()).toEqual([reason, why, why]);
      expect(all.start).toHaveBeenCalledTimes(1);
    }
  });

  it("stop where an answer is missing or names no agent", async () => {
    for (const outcome of [LOST, done(), done({ agent_id: 1 }), done({ agent_id: "" })]) {
      for (const at of [0, 1, 2]) {
        const all = attempt();
        const wait = holdAt(at, all);
        void all.copy.start();
        await settle();
        await wait.give(outcome);
        const want = ["passed_on", "passed_on", "passed_on"].map((kind, n) =>
          n < at ? kind : n === at ? "unknown" : "before",
        );
        expect(all.results()).toEqual(want);
        expect(all.start).toHaveBeenCalledTimes(at + 1);
        // The one without an answer cannot be asked for again.
        expect(all.copy.left).toEqual(all.copy.rows.slice(at + 1));
      }
    }
  });

  it("stop when the connection, the role or the desk went while one waited", async () => {
    const cases: [string, (all: ReturnType<typeof attempt>) => void][] = [
      ["connection", ({ fake }) => (fake.link = { ...fake.link, phase: "waiting" })],
      // Also if it is back by then.
      ["connection", ({ reconnected }) => reconnected(...EVENTS, rooms(["r1", "r9"]))],
      ["role", ({ fake }) => (fake.operator = false)],
      ["desk", ({ push }) => push(rooms(["r1", "r9"]), rooms(["r1", "r9"]))],
    ];
    for (const [why, change] of cases) {
      const all = attempt();
      const wait = holdAt(1, all);
      void all.copy.start();
      await settle();
      change(all);
      if (why === "desk") all.push(rooms(["r1"]));
      // The answer that came stays what it is.
      await wait.give(done({ agent_id: "pc.b" }));
      expect(all.results()).toEqual(["passed_on", "passed_on", why]);
      expect(all.start).toHaveBeenCalledTimes(2);
    }
  });

  it("leave out one whose choices are not offered any more, and go on", async () => {
    const all = attempt();
    const wait = holdAt(0, all);
    void all.copy.start();
    await settle();
    // The second row was at the other directory.
    all.push(
      hosts({ ...PC, capabilities: ["claude-code"], engines: (PC.engines as Json[]).slice(0, 1) }),
    );
    await wait.give(done({ agent_id: "pc.a" }));
    expect(all.results()).toEqual(["passed_on", "choice", "passed_on"]);
    const [, bea] = all.copy.rows;
    expect(bea!.choice.lost).toEqual({ engine: "codex", sandbox: "workspace-write" });
    all.push(rooms(["r1", "r9"]));
    expect(all.copy.left).toEqual([bea]);
    expect(all.copy.canAsk(bea!)).toBe(false);
    all.push(rooms(["r1"]));
    expect(all.copy.left).toEqual([]);
  });

  it("keep what they were asked with, and take in lists again after a refusal", async () => {
    const less = hosts({ ...PC, cwd_allowlist: ["/work/b"] });
    for (const [outcome, directory] of [
      [done({ agent_id: "pc.a" }), "/work/a"],
      [LOST, "/work/a"],
      [no("invalid_cwd"), null],
    ] as const) {
      const all = attempt();
      const wait = holdAt(0, all);
      void all.copy.start();
      await settle();
      const [ada] = all.copy.rows;
      all.push(less);
      expect(ada!.choice).toMatchObject({ draft: { directory: "/work/a" }, lost: {} });
      await wait.give(outcome);
      all.push(less);
      expect(ada!.choice.draft.directory).toBe(directory);
    }
  });

  it("are asked for again one by one, on the connection that is live then", async () => {
    const all = attempt();
    const { copy, start, reconnected, results, push } = all;
    const wait = holdAt(0, all);
    void copy.start();
    await settle();
    reconnected(seats(TEAM), hosts());
    await wait.give(LOST);
    expect(results()).toEqual(["unknown", "before", "before"]);
    const [ada, bea, cor] = copy.rows;
    // Not before the server lists the desk.
    expect(copy.canAsk(bea!)).toBe(false);
    push(rooms(["r1", "r9"]));
    all.fake.operator = false;
    expect(copy.canAsk(bea!)).toBe(false);
    all.fake.operator = true;
    const { link } = all.fake;
    all.fake.link = { ...link, phase: "waiting" };
    expect(copy.canAsk(bea!)).toBe(false);
    all.fake.link = link;
    expect([ada, bea, cor].map((row) => copy.canAsk(row!))).toEqual([false, true, true]);
    await copy.askAgain(ada!);
    expect(start).toHaveBeenCalledTimes(1);
    const again = held();
    start.mockImplementationOnce(again.answer);
    void copy.askAgain(bea!);
    expect([copy.busy, copy.canAsk(cor!), copy.canChange(cor!)]).toEqual([true, false, false]);
    await copy.askAgain(cor!);
    await again.give(done({ agent_id: "pc.b" }));
    // Nothing goes on by itself.
    expect(results()).toEqual(["unknown", "passed_on", "before"]);
    start.mockResolvedValueOnce(no("unknown_room"));
    await copy.askAgain(cor!);
    expect(copy.desk.kind).toBe("deleted");
    // The list still has the desk.
    await copy.askAgain(cor!);
    expect(start).toHaveBeenCalledTimes(3);
  });

  it("are not asked for once the dialog is gone", async () => {
    const all = attempt();
    const wait = holdAt(0, all);
    void all.copy.start();
    await settle();
    all.copy.end();
    await wait.give(done({ agent_id: "pc.a" }));
    expect(all.start).toHaveBeenCalledTimes(1);
    const early = attempt();
    const desk = held();
    early.create.mockImplementationOnce(desk.answer);
    void early.copy.start();
    early.copy.end();
    await desk.give(MADE);
    expect(early.start).not.toHaveBeenCalled();
  });
});

describe("the saved directory", () => {
  const able = (fake: FakeApp) =>
    (fake.link = { ...fake.link, capabilities: { restore_cwd: "v1" } });

  it("is asked for if the server can, and fills what nobody chose", async () => {
    const { copy, fake } = attempt();
    await copy.look();
    expect(fake.request).not.toHaveBeenCalled();
    able(fake);
    const [ada, bea, cor] = copy.rows;
    for (const { choice } of [ada!, bea!]) {
      choice.draft.directory = null;
      choice.touched.clear();
    }
    const answers: Record<string, Outcome> = {
      "pc.ada": done({ restore_cwd: "/work/b" }),
      "pc.bea": done({ restore_cwd: "/gone" }),
      "pc.cor": done({ restore_cwd: "/work/b" }),
    };
    fake.request.mockImplementation(async (_, { agent_id }) => answers[agent_id as string]!);
    await copy.look();
    expect(fake.request.mock.calls).toEqual(
      ids(TEAM).map((agent_id) => ["get_restore_cwd", { agent_id }]),
    );
    expect(ada!.choice.draft.directory).toBe("/work/b");
    expect(bea!.choice).toMatchObject({ draft: { directory: null }, lost: { directory: "/gone" } });
    // The person had chosen one.
    expect(cor!.choice.draft.directory).toBe("/work/a");
  });

  it("stays open without a path", async () => {
    for (const outcome of [done(), done({ restore_cwd: "" }), no("forbidden"), LOST]) {
      const { copy, fake } = attempt();
      able(fake);
      const [ada] = copy.rows;
      ada!.choice.draft.directory = null;
      ada!.choice.touched.clear();
      fake.request.mockResolvedValue(outcome);
      await copy.look();
      expect(ada!.choice).toMatchObject({ draft: { directory: null }, lost: {} });
      expect(ada!.looking).toBe(false);
    }
  });

  it("does not fill a row that is another by now", async () => {
    const changes: ((all: ReturnType<typeof attempt>) => void)[] = [
      ({ copy }) => copy.rows[0]!.choice.choose("host", "pc"),
      ({ reconnected }) => reconnected(...EVENTS),
      ({ fake }) => (fake.link = { ...fake.link, phase: "waiting" }),
      ({ copy }) => copy.end(),
    ];
    for (const change of changes) {
      const all = attempt();
      able(all.fake);
      const { choice } = all.copy.rows[0]!;
      choice.draft.directory = null;
      choice.touched.clear();
      const wait = held();
      all.fake.request.mockImplementation(wait.answer);
      void all.copy.look();
      expect(all.copy.rows[0]!.looking).toBe(true);
      change(all);
      await wait.give(done({ restore_cwd: "/work/b" }));
      expect(choice.draft.directory).toBeNull();
      expect(choice.lost).toEqual({});
    }
  });
});

const button = (name: string | RegExp, root: HTMLElement = document.body) =>
  within(root).getByRole<HTMLButtonElement>("button", { name });
const dialog = () => screen.getAllByRole("dialog").at(-1)!;
const rowOf = (name: string) =>
  within(dialog()).getByLabelText(t.take(name)).closest<HTMLElement>("li")!;

function open(events = EVENTS, operator = true, restore = "/work/a") {
  const fake = new FakeApp("#/desk/r1", events, { restore_cwd: "v1" });
  fake.operator = operator;
  let made = 0;
  fake.request.mockImplementation(async (event) => {
    if (event === "get_restore_cwd") return done({ restore_cwd: restore });
    if (event === "create_room") return MADE;
    if (event !== "spawn") return done();
    made += 1;
    return done({ agent_id: `pc.new${made}`, room_id: "r9" });
  });
  const app = Object.assign(fake, { logOut: vi.fn(), retry: vi.fn() });
  render(Root, { app: app.app });
  return app;
}
const spawned = (fake: FakeApp) =>
  fake.request.mock.calls.filter(([name]) => name === "spawn").map(([, payload]) => payload);
async function begin(name = "New") {
  await fireEvent.click(button(t.open));
  await settle();
  await fireEvent.input(within(dialog()).getByLabelText(t.deskName), { target: { value: name } });
}
const go = async () => {
  await fireEvent.click(button(t.go, dialog()));
  await settle();
};

describe("the dialog", () => {
  it("gives native autofocus to the new desk name", async () => {
    open();
    await fireEvent.click(button(t.open));
    await tick();
    const name = within(dialog()).getByLabelText(t.deskName);
    expect([...dialog().querySelectorAll("[autofocus]")]).toEqual([name]);
  });

  it("shows what will be sent, sends that, and leads to the desk", async () => {
    const fake = open();
    await begin();
    const ada = rowOf("ada").textContent;
    for (const word of [
      "Ao (ada)",
      "pc",
      "/work/a (saved directory)",
      "claude-code",
      "OPUS",
      "high",
    ]) {
      expect(ada).toContain(word);
    }
    expect(ada).toContain(`${w.modes.plan} (${t.permission.reported})`);
    const bea = rowOf("bea").textContent;
    expect(bea).toContain(w.sandboxes["workspace-write"]);
    expect(bea).toContain(w.networkOff);
    // What the host decides is not said to be asked for.
    expect(bea).toContain(`${w.networkOff} (${t.permission.asked}) · ${w.approval}: `);
    await go();
    expect(spawned(fake)).toEqual([
      {
        host_id: "pc",
        persona: "ao",
        cwd: "/work/a",
        engine: "claude-code",
        name: "ada",
        model: "opus",
        effort: "high",
        permission_mode: "plan",
        room_id: "r9",
      },
      {
        host_id: "pc",
        persona: "ao",
        cwd: "/work/a",
        engine: "codex",
        name: "bea",
        sandbox: "workspace-write",
        network_access: false,
        room_id: "r9",
      },
      expect.objectContaining({ name: "cor", permission_mode: "default" }),
    ]);
    expect(rowOf("bea").textContent).toContain(t.passed_on);
    expect(fake.launches!.notes).toHaveLength(3);
    // The page of a desk that is not in the list yet would say that it is gone.
    expect(button(t.openDesk, dialog()).disabled).toBe(true);
    fake.push(rooms(["r1", "r9"]));
    await tick();
    expect(button(t.openDesk, dialog()).disabled).toBe(false);
    await fireEvent.click(button(t.openDesk, dialog()));
    expect(fake.router.replace).toHaveBeenCalledWith({ desk: "r9" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps persona details outside the copy form and restores focus if the row goes away", async () => {
    const fake = open();
    await begin();
    const lower = dialog();
    const form = lower.querySelector("form")!;
    let submits = 0;
    form.addEventListener("submit", () => submits++);
    const row = rowOf("ada");
    await fireEvent.click(button(t.change("ada"), row));
    const opener = button(en.persona.of("Ao"), row);
    await fireEvent.click(opener);
    expect(dialog().closest("form")).toBeNull();
    await fireEvent.click(button(en.agent.close, dialog()));
    expect(document.activeElement).toBe(opener);
    expect(submits).toBe(0);
    expect(spawned(fake)).toEqual([]);

    await fireEvent.click(opener);
    const signal = fake.readPersona.mock.calls.at(-1)![1];
    await fireEvent.submit(form);
    await settle();
    expect(opener.isConnected).toBe(false);
    expect(signal.aborted).toBe(true);
    expect(dialog()).toBe(lower);
    expect(document.activeElement).toBe(lower.querySelector("h2"));
  });

  it("says where a value is from only as long as it is that value", async () => {
    open();
    await begin();
    const row = rowOf("ada");
    await fireEvent.click(button(t.change("ada"), row));
    const choose = (label: string, value: string) =>
      fireEvent.change(within(row).getByLabelText(label), { target: { value } });
    expect(row.textContent).toContain(t.permission.reported);
    await choose(w.mode, "default");
    expect(row.textContent).not.toContain(t.permission.reported);
    await choose(w.directory, "/work/b");
    expect(row.textContent).toContain("/work/b");
    expect(row.textContent).not.toContain(t.savedDirectory);
  });

  it("waits for the list of the hosts", async () => {
    const fake = open([seats(TEAM), rooms()]);
    expect(button(t.open).disabled).toBe(true);
    fake.push(hosts());
    await tick();
    expect(button(t.open).disabled).toBe(false);
  });

  it("sends nothing more after it was closed, also if the role is back by then", async () => {
    const fake = open();
    await begin();
    const wait = held();
    const usual = fake.request.getMockImplementation()!;
    fake.request.mockImplementation((event, payload) =>
      event === "spawn" ? wait.answer() : usual(event, payload),
    );
    await go();
    fake.operator = false;
    await tick();
    fake.operator = true;
    await tick();
    expect(screen.queryByRole("dialog")).toBeNull();
    await wait.give(done({ agent_id: "pc.new" }));
    expect(spawned(fake)).toHaveLength(1);
  });

  it("does not change with what the agents do meanwhile", async () => {
    const fake = open();
    await begin();
    const other = agent("ada", { ...CLAUDE_EXT, permission_mode: "bypassPermissions" });
    fake.push(["envelope", other], ["envelope", wire("pc.late", { display_name: "late" })]);
    fake.push(rooms(["r1"], { memberships: { "pc.ada": "r1", "pc.late": "r1" } }));
    await tick();
    expect(rowOf("ada").textContent).toContain(w.modes.plan);
    expect(rowOf("bea")).toBeTruthy();
    expect(within(dialog()).queryByLabelText(t.take("late"))).toBeNull();
  });

  it("gives an open permission no value when its fields are opened or others change", async () => {
    const rows = { bea: agent("bea", control(WRITES, "failed")) };
    const fake = open([seats(rows), rooms(), hosts()]);
    await begin();
    const row = rowOf("bea");
    expect(row.textContent).toContain(t.failed);
    expect(row.textContent).toContain(t.missing(w.sandbox));
    expect(button(t.go, dialog()).disabled).toBe(true);
    await fireEvent.click(button(t.change("bea"), row));
    const select = (label: string) => within(row).getByLabelText<HTMLSelectElement>(label);
    const choose = (label: string, value: string) =>
      fireEvent.change(select(label), { target: { value } });
    expect(select(w.sandbox).value).toBe("");
    await choose(w.sandbox, "workspace-write");
    expect(select(w.networkField).value).toBe("");
    expect(row.textContent).toContain(t.missing(w.networkField));
    expect(button(t.go, dialog()).disabled).toBe(true);
    await choose(w.networkField, "true");
    expect(button(t.go, dialog()).disabled).toBe(false);
    await choose(w.sandbox, "read-only");
    await choose(w.sandbox, "workspace-write");
    expect(select(w.networkField).value).toBe("");
    await choose(w.engine, "claude-code");
    expect(select(w.mode).value).toBe("");
    await choose(w.engine, "antigravity");
    expect([select(w.sandbox).value, select(w.approval).value]).toEqual(["", ""]);
    await choose(w.sandbox, "read-only");
    await choose(w.approval, "untrusted");
    // It is not what the other agent has any more.
    expect(row.textContent).not.toContain(t.permission.asked);
    expect(within(row).queryByLabelText(w.prompt)).toBeNull();
    expect(within(row).queryByLabelText(w.room)).toBeNull();
    await go();
    expect(spawned(fake)).toEqual([
      expect.objectContaining({
        engine: "antigravity",
        sandbox: "read-only",
        approval: "untrusted",
      }),
    ]);
  });

  it("shows all of a row while its host is not known to be there, and says so", async () => {
    const fake = open();
    await begin();
    const [ada, bea] = [rowOf("ada").textContent, rowOf("bea").textContent];
    fake.push(["hosts", { hosts: {}, hosts_incomplete: true }]);
    await tick();
    expect(rowOf("bea").textContent).toContain(w.hostUnknown);
    for (const [name, before] of [
      ["ada", ada],
      ["bea", bea],
    ] as const) {
      const now = rowOf(name).textContent!;
      expect(now).not.toContain(t.missing("").trim());
      for (const word of [
        "pc",
        "/work/a (saved directory)",
        before!.includes("codex") ? "codex" : "high",
      ]) {
        expect(now).toContain(word);
      }
    }
    expect(rowOf("ada").textContent).toContain(`${w.modes.plan} (${t.permission.reported})`);
    expect(rowOf("bea").textContent).toContain(`${w.networkOff} (${t.permission.asked})`);
    expect(button(t.go, dialog()).disabled).toBe(true);
    fake.push(hosts());
    await tick();
    expect([rowOf("ada").textContent, rowOf("bea").textContent]).toEqual([ada, bea]);
    expect(button(t.go, dialog()).disabled).toBe(false);
  });

  it("shows what was sent after the host offers something else", async () => {
    const fake = open();
    await begin();
    await go();
    const before = ["ada", "bea", "cor"].map((name) => rowOf(name).textContent);
    fake.push(["hosts", { hosts: { pc: { ...PC, cwd_allowlist: [], engines: [] } } }]);
    await tick();
    expect(["ada", "bea", "cor"].map((name) => rowOf(name).textContent)).toEqual(before);
    fake.push(["hosts", { hosts: {} }]);
    await tick();
    expect(["ada", "bea", "cor"].map((name) => rowOf(name).textContent)).toEqual(before);
  });

  it("has a row for one whose name has not arrived, also if there are no others", async () => {
    const more = { memberships: { "pc.ada": "r1", "pc.new": "r1" } };
    for (const rows of [{ ada: TEAM.ada }, {}] as Record<string, Json>[]) {
      const fake = open([seats(rows), rooms(["r1"], more), hosts()]);
      await begin();
      expect(within(dialog()).getAllByRole("checkbox")).toHaveLength(2);
      expect(rowOf("pc.new").textContent).toContain(t.unnamed);
      expect(within(dialog()).getByLabelText<HTMLInputElement>(t.take("pc.new")).checked).toBe(
        false,
      );
      expect(fake.request).toHaveBeenCalledWith("get_restore_cwd", { agent_id: "pc.new" });
      if ("ada" in rows) expect(rowOf("ada").textContent).not.toContain(t.unnamed);
      await fireEvent.click(within(dialog()).getByLabelText(t.take("pc.new")));
      expect(rowOf("pc.new").textContent).toContain(t.missing(`${w.persona} · ${w.engine}`));
      cleanup();
    }
  });

  it("does not say of what was asked for that the agent has it", async () => {
    const permission = { sandbox: "read-only", approval: "never" };
    const rows = {
      gil: agent("gil", {
        ...control({ ...WRITES, approval: "never" }),
        engine: "grok",
        permission,
      }),
    };
    open([seats(rows), rooms(["r1"], { memberships: { "pc.gil": "r1" } }), hosts()]);
    await begin();
    const gil = rowOf("gil").textContent;
    expect(gil).toContain(t.notAsked(w.sandbox, w.sandboxes["workspace-write"]!, true));
    expect(gil).not.toContain(w.sandboxes["read-only"]);
  });

  it("leaves out those that are not connected, or not known to be", async () => {
    const off = agent("off", {}, { state: "disconnected" });
    const more = { memberships: { "pc.ada": "r1", "pc.off": "r1", "pc.far": "r1" } };
    const names: [string, unknown] = [
      "directory",
      { entries: { "pc.far": { display_name: "far", persona: persona("fuji", "Fuji") } } },
    ];
    open([
      seats({ ada: TEAM.ada, off }, { snapshot_incomplete: true }),
      rooms(["r1"], more),
      names,
      hosts(),
    ]);
    await begin();
    const taken = (name: string) =>
      within(dialog()).getByLabelText<HTMLInputElement>(t.take(name)).checked;
    expect([taken("ada"), taken("off"), taken("far")]).toEqual([true, false, false]);
    expect(rowOf("off").textContent).toContain(t.away);
    expect(rowOf("far").textContent).toContain(t.unsure);
    expect(dialog().textContent).toContain(t.incomplete);
    // One that is taken all the same needs an engine first.
    await fireEvent.click(within(dialog()).getByLabelText(t.take("off")));
    expect(rowOf("off").textContent).toContain("/work/a (saved directory)");
    expect(rowOf("off").textContent).toContain(t.missing(w.engine));
    expect(button(t.go, dialog()).disabled).toBe(true);
  });

  it("says what is not copied, not asked for, and what has no limit", async () => {
    const effective = { ...chosen, model_source: "env", effort_source: "config" };
    const rows = {
      ada: agent("ada", { ...CLAUDE_EXT, permission_mode: "bypassPermissions", effective }),
      gil: agent("gil", {
        engine: "grok",
        permission: { sandbox: "read-only", approval: "never" },
      }),
    };
    open([
      seats(rows),
      rooms(["r1"], { memberships: { "pc.ada": "r1", "pc.gil": "r1" } }),
      hosts(),
    ]);
    await begin();
    expect(rowOf("ada").textContent).toContain("Model: this agent has “OPUS”. It is not copied.");
    expect(rowOf("ada").textContent).toContain("Effort: this agent has “high”. It is not copied.");
    expect(rowOf("ada").textContent).toContain(w.warnOpen);
    const gil = rowOf("gil").textContent;
    expect(gil).toContain(t.notAsked(w.sandbox, w.sandboxes["read-only"]!, false));
    expect(gil).toContain(w.fixedUnknown);
    expect(gil).toContain(w.warnUnknown);
    expect(button(t.go, dialog()).disabled).toBe(false);
  });

  it("asks before it drops what was not started", async () => {
    const fake = open();
    await begin();
    const usual = fake.request.getMockImplementation()!;
    fake.request.mockImplementation(async (event, payload) =>
      event === "spawn" && payload.name === "bea"
        ? no("engine_not_supported")
        : usual(event, payload),
    );
    await go();
    expect(rowOf("bea").textContent).toContain(w.refused(i18n.reason("engine_not_supported")));
    expect(rowOf("bea").textContent).not.toContain(w.leftover);
    expect(within(dialog()).queryByText(t.dropping)).toBeNull();
    // By the escape key as well.
    const cancel = new Event("cancel", { cancelable: true });
    dialog().dispatchEvent(cancel);
    await tick();
    expect(cancel.defaultPrevented).toBe(true);
    expect(within(dialog()).getByText(t.dropping)).toBeTruthy();
    await fireEvent.click(button(t.stay, dialog()));
    expect(within(dialog()).queryByText(t.dropping)).toBeNull();
    for (let i = 0; i < 2; i += 1) {
      expect(await fireEvent.keyDown(document.body, { key: "Escape" })).toBe(false);
      expect(within(dialog()).getByText(t.dropping)).toBeTruthy();
    }
    await fireEvent.click(button(t.stay, dialog()));
    fake.push(rooms(["r1", "r9"]));
    await tick();
    await fireEvent.click(button(t.openDesk, dialog()));
    expect(fake.router.replace).not.toHaveBeenCalled();
    await fireEvent.click(button(t.leave, dialog()));
    expect(fake.router.replace).toHaveBeenCalledWith({ desk: "r9" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not lead to a desk that left the list while it asked", async () => {
    const fake = open();
    await begin();
    const usual = fake.request.getMockImplementation()!;
    fake.request.mockImplementation(async (event, payload) =>
      event === "spawn" && payload.name === "bea"
        ? no("engine_not_supported")
        : usual(event, payload),
    );
    await go();
    fake.push(rooms(["r1", "r9"]));
    await tick();
    await fireEvent.click(button(t.openDesk, dialog()));
    fake.push(rooms(["r1"], { snapshot_incomplete: true }));
    await tick();
    await fireEvent.click(button(t.leave, dialog()));
    expect(fake.router.replace).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("says that an entry may be left, and that there may be two", async () => {
    const fake = open();
    await begin();
    const usual = fake.request.getMockImplementation()!;
    fake.request.mockImplementation(async (event, payload) =>
      event === "spawn" && payload.name === "bea" ? no("rooms_unavailable") : usual(event, payload),
    );
    await go();
    expect(rowOf("bea").textContent).toContain(w.leftover);
    expect(rowOf("bea").textContent).toContain(t.twice);
    fake.request.mockImplementation(usual);
    fake.push(rooms(["r1", "r9"]));
    await tick();
    await fireEvent.click(button(t.ask("bea"), rowOf("bea")));
    await settle();
    expect(rowOf("bea").textContent).toContain(t.passed_on);
    await fireEvent.click(button(t.close, dialog()));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not offer the desk after its deletion", async () => {
    const fake = open();
    await begin();
    await go();
    fake.push(rooms(["r1", "r9"]));
    await tick();
    fake.push(rooms(["r1"]));
    await tick();
    expect(within(dialog()).getByText(t.deleted)).toBeTruthy();
    expect(within(dialog()).queryByRole("button", { name: t.openDesk })).toBeNull();
  });

  it("is closed when the role is taken away, and is not there for a viewer", async () => {
    const fake = open();
    await begin();
    fake.operator = false;
    await tick();
    expect(screen.queryByRole("dialog")).toBeNull();
    cleanup();
    open(EVENTS, false);
    expect(screen.queryByRole("button", { name: t.open })).toBeNull();
  });

  it("is not in the waiting room, nor at a desk without agents", () => {
    open([seats({}), rooms(["r1"], { memberships: {} }), hosts()]);
    expect(screen.queryByRole("button", { name: t.open })).toBeNull();
  });
});

describe("the level of a copy", () => {
  const wide = agent("ada", { ...CLAUDE_EXT, permission_mode: "bypassPermissions" });
  const unknown = agent("ada", { engine: "grok" });
  const team = (ada: Json) =>
    open([
      seats({ ada, bea: agent("bea", CLAUDE_EXT) }),
      rooms(["r1"], { memberships: { "pc.ada": "r1", "pc.bea": "r1" } }),
      hosts(),
    ]);
  /** The classes that give the button its level. */
  const level = (name: string, root = dialog()) => {
    const { classList } = button(name, root);
    return ["main", "careful"].filter((one) => classList.contains(one)).join(" ") || "plain";
  };
  const warning = () => rowOf("ada").querySelector("[data-level=attention]")?.textContent?.trim();

  it.each([
    ["open", wide, w.warnOpen],
    ["unknown", unknown, w.warnUnknown],
  ])("asks with care while one of those that go has the %s warning", async (_, ada, words) => {
    team(ada);
    await begin();
    expect([level(t.go), warning()]).toEqual(["main careful", words]);
    await fireEvent.click(within(dialog()).getByLabelText(t.take("ada")));
    expect(level(t.go)).toBe("main");
  });

  it("is forward without a warning", async () => {
    open();
    await begin();
    expect(level(t.go)).toBe("main");
  });

  it("opens the desk forward, and drops what was not started plainly", async () => {
    const fake = team(wide);
    await begin();
    const usual = fake.request.getMockImplementation()!;
    fake.request.mockImplementation(async (event, payload) =>
      event === "spawn" ? no("rooms_unavailable") : usual(event, payload),
    );
    await go();
    fake.push(rooms(["r1", "r9"]));
    await tick();
    expect(level(t.openDesk)).toBe("main");
    await fireEvent.click(button(t.openDesk, dialog()));
    expect([level(t.leave), level(t.stay)]).toEqual(["plain", "plain"]);
  });

  it.each([
    ["open", wide],
    ["unknown", unknown],
  ])("starts a row again with care under the %s warning, else plainly", async (_, ada) => {
    const fake = team(ada);
    await begin();
    const usual = fake.request.getMockImplementation()!;
    fake.request.mockImplementation(async (event, payload) =>
      event === "spawn" ? no("rooms_unavailable") : usual(event, payload),
    );
    await go();
    fake.push(rooms(["r1", "r9"]));
    await tick();
    expect(level(t.ask("ada"), rowOf("ada"))).toBe("main careful");
    expect(level(t.ask("bea"), rowOf("bea"))).toBe("plain");
  });
});

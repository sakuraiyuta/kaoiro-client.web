import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { READ_TIMEOUT_MS } from "../src/models.svelte";
import type { Outcome } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { wire } from "./envelope";
import { FakeApp, state, type Events } from "./fake-app.svelte";

const t = en.launch;
const c = en.copy;
beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const persona = { id: "ao", name: "Ao", sprite_set: "ao" };
const model = (value: string, ...efforts: string[]) => ({
  value,
  display_name: value,
  effort_levels: efforts,
});
const STAND_IN = [model("default", "low", "high")];
const REAL = [...STAND_IN, model("opus", "low", "high"), model("haiku")];
const reads = (value: unknown) => ({
  version: 1,
  spawn: true,
  ...(value === undefined ? {} : { refresh_engine_catalog: value }),
});
const ENGINES = ["claude-code", "codex", "grok", "muse", "antigravity", "mine", "deaf", "odd"];
const pc = (models: Json[]): Json => ({
  host_id: "pc",
  personas: [persona],
  cwd_allowlist: ["/work/a"],
  capabilities: ENGINES,
  engines: ENGINES.map((id) => ({
    id,
    models: id === "codex" ? [model("sol")] : models,
    ...(id === "mine" ? { operations: reads(true) } : {}),
    ...(id === "deaf" ? { operations: reads(undefined) } : {}),
    ...(id === "odd" ? { operations: reads("yes") } : {}),
  })),
});
const hosts = (models: Json[] = STAND_IN): [string, unknown] => [
  "hosts",
  { hosts: { pc: pc(models) } },
];
const NO_HOST: [string, unknown] = ["hosts", { hosts: {} }];
const agent = (id: string, engine: string, model: string | null, effort: string | null): Json => {
  const ext = {
    engine,
    permission_mode: engine === "claude-code" ? "plan" : undefined,
    effective: { model, model_source: "launch", effort, effort_source: "launch" },
  };
  return wire(`pc.${id}`, { persona, display_name: id, ext });
};
const seats = (rows: Record<string, Json> = {}): [string, unknown] => [
  "snapshot",
  { agents: rows },
];
const rooms = (ids: readonly string[] = [], more: Json[] = []): [string, unknown] => [
  "rooms_snapshot",
  {
    rooms: [{ id: "lobby", name: null }, { id: "r1", name: "Team" }, ...more],
    memberships: Object.fromEntries(ids.map((id) => [id, "r1"])),
  },
];
const result = (id: unknown, ok = true, reason?: string): [string, unknown] => [
  "catalog_result",
  { host_id: "pc", engine: "claude-code", request_id: id, ok, ...(reason ? { reason } : {}) },
];

const DONE: Outcome = { kind: "done", reply: {} };
const READ = "refresh_engine_catalog";
/** What the server answers to a request to read the models. */
let answer: (payload: Json) => Outcome | Promise<Outcome>;
let spawn: () => Outcome | Promise<Outcome>;
beforeEach(() => {
  answer = () => DONE;
  let made = 0;
  spawn = () => ({ kind: "done", reply: { agent_id: `pc.new${++made}`, room_id: "r9" } });
});
function show(events: Events, operator = true) {
  const fake = new FakeApp("#/desk/r1", events, { action_marker: "v1", restore_cwd: "v1" });
  fake.operator = operator;
  fake.request.mockImplementation(async (event, payload) => {
    if (event === READ) return answer(payload);
    if (event === "get_restore_cwd") return { kind: "done", reply: { restore_cwd: "/work/a" } };
    if (event === "create_room") return { kind: "done", reply: { room: { id: "r9" } } };
    return event === "spawn" ? spawn() : DONE;
  });
  render(Root, { app: Object.assign(fake, { logOut: vi.fn(), retry: vi.fn() }).app });
  return fake;
}
const settle = async () => {
  for (let i = 0; i < 12; i += 1) await tick();
};
const sent = (fake: FakeApp, event = READ) =>
  fake.request.mock.calls.filter(([name]) => name === event).map(([, payload]) => payload);
const lastId = (fake: FakeApp) => sent(fake).at(-1)!.request_id;
const dialog = () => screen.getAllByRole("dialog").at(-1)!;
const button = (name: string | RegExp, root = dialog()) =>
  within(root).getByRole<HTMLButtonElement>("button", { name });
const buttons = (root = dialog()) =>
  within(root).queryAllByRole<HTMLButtonElement>("button", { name: t.readAgain });
const field = (label: string) => within(dialog()).getByLabelText<HTMLSelectElement>(label);
const choose = async (label: string, value: string) => {
  await fireEvent.change(field(label), { target: { value } });
  await settle();
};
const says = (text: string, root = dialog()) => root.textContent!.includes(text);
const push = async (fake: FakeApp, ...events: Events) => {
  // Each event comes in a task of its own.
  for (const event of events) {
    fake.push(event);
    await settle();
  }
};
const reconnected = async (fake: FakeApp, ...events: Events) => {
  fake.reconnected(events);
  await settle();
};
const again = async (root = dialog()) => {
  await fireEvent.click(buttons(root)[0]!);
  await settle();
};

/** The timers of the requests to read models that are still running. */
function readTimers(): ReadonlySet<unknown> {
  const { setTimeout: set, clearTimeout: clear } = globalThis;
  const running = new Set<unknown>();
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void, ms?: number) => {
    const timer = set(run, ms);
    if (ms === READ_TIMEOUT_MS) running.add(timer);
    return timer;
  }) as typeof setTimeout);
  vi.spyOn(globalThis, "clearTimeout").mockImplementation((timer) => {
    running.delete(timer);
    clear(timer as number);
  });
  return running;
}

const START: Events = [seats(), rooms(), hosts()];
async function start(engine = "claude-code", events = START) {
  const fake = show(events);
  await fireEvent.click(screen.getAllByRole("button", { name: t.open })[0]!);
  await choose(t.persona, "ao");
  if (engine !== "") await choose(t.engine, engine);
  return fake;
}
const failed = (reason: string) => t.readFailed(reason);

describe("reading the models of an engine", () => {
  it("asks once when the engine is chosen, and offers what arrives", async () => {
    const fake = await start("");
    expect(sent(fake)).toEqual([]);
    await choose(t.engine, "claude-code");
    const listed = () => [...field(t.model).options].map(({ value }) => value);
    expect(listed()).not.toContain("opus");
    const id = expect.any(String);
    expect(sent(fake)).toEqual([{ host_id: "pc", engine: "claude-code", request_id: id }]);
    expect(says(t.reading)).toBe(true);
    expect(buttons()[0]!.disabled).toBe(true);
    await push(fake, hosts(REAL), result(lastId(fake)));
    expect(says(t.reading)).toBe(false);
    expect(buttons()[0]!.disabled).toBe(false);
    expect(listed()).toContain("opus");
    await choose(t.model, "opus");
    await choose(t.effort, "high");
    await fireEvent.click(button(t.go));
    expect(sent(fake, "spawn")).toMatchObject([{ model: "opus", effort: "high" }]);
    expect(sent(fake)).toHaveLength(1);
  });

  it("asks only for engines whose models a host can read", async () => {
    const fake = await start("");
    for (const id of ENGINES) await choose(t.engine, id);
    expect(sent(fake).map(({ engine }) => engine)).toEqual(["claude-code", "codex", "mine"]);
    for (const id of ENGINES) {
      await choose(t.engine, id);
      expect(buttons()).toHaveLength(["claude-code", "codex", "mine"].includes(id) ? 1 : 0);
      if (buttons().length === 0) expect(says(t.reading)).toBe(false);
    }
    expect(sent(fake)).toHaveLength(3);
  });

  it("asks anew on a new connection and with the button, and for nothing else", async () => {
    const fake = await start();
    await push(fake, hosts(REAL), result(lastId(fake)), hosts(), hosts(REAL));
    expect(sent(fake)).toHaveLength(1);
    await push(fake, NO_HOST, hosts());
    await choose(t.host, "pc");
    await choose(t.engine, "claude-code");
    expect(sent(fake)).toHaveLength(1);
    await again();
    expect(sent(fake)).toHaveLength(2);
    expect(sent(fake)[1]).toMatchObject({ force: true, engine: "claude-code" });
    expect(sent(fake)[1]!.request_id).not.toBe(sent(fake)[0]!.request_id);
    await reconnected(fake, ...START);
    expect(sent(fake)).toHaveLength(3);
    expect(sent(fake)[2]).not.toHaveProperty("force");
    await push(fake, result(lastId(fake)), hosts(REAL));
    expect(sent(fake)).toHaveLength(3);
  });

  it("says why it failed until it is asked again, and lets the rest be started", async () => {
    const known = Object.keys(t.readFailures);
    const fake = await start();
    for (const code of [...known, "timeout", "constructor", "new_code"]) {
      await push(fake, result(lastId(fake), false, code));
      const words = known.includes(code) ? t.readFailures[code]! : i18n.reason(code);
      expect(says(failed(words))).toBe(true);
      for (const value of ["default", ""]) {
        await choose(t.model, value);
        expect(button(t.go).disabled).toBe(false);
      }
      await again();
      expect(says(failed(words))).toBe(false);
      expect(says(t.reading)).toBe(true);
    }
    await push(fake, result(lastId(fake), false));
    expect(says(failed(i18n.reason("unknown_error")))).toBe(true);
    expect(fake.reconnect).not.toHaveBeenCalled();
  });

  it("takes a refusal and no reply as failures, but not after the result", async () => {
    answer = () => ({ kind: "refused", reason: "unknown_host" });
    const fake = await start();
    expect(says(failed(i18n.reason("unknown_host")))).toBe(true);
    answer = () => ({ kind: "unconfirmed" });
    await again();
    expect(says(failed(i18n.reason("timeout")))).toBe(true);
    let late = (_: Outcome) => {};
    answer = () => new Promise((resolve) => (late = resolve));
    await again();
    await push(fake, result(lastId(fake)));
    late({ kind: "unconfirmed" });
    await settle();
    expect(says("could not be read")).toBe(false);
    expect(fake.reconnect).not.toHaveBeenCalled();
  });

  it("waits 45 seconds for the result", async () => {
    vi.useFakeTimers();
    const fake = await start();
    await vi.advanceTimersByTimeAsync(44_999);
    expect(says(t.reading)).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    await settle();
    expect(READ_TIMEOUT_MS).toBe(45_000);
    expect(says(failed(i18n.reason("timeout")))).toBe(true);
    await push(fake, result(lastId(fake)));
    expect(says(failed(i18n.reason("timeout")))).toBe(true);
    // The time of an earlier request does not end a later one.
    await again();
    await push(fake, result(lastId(fake)));
    await vi.advanceTimersByTimeAsync(30_000);
    await again();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(says(t.reading)).toBe(true);
  });

  it("keeps no timer once the result is there", async () => {
    const running = readTimers();
    const fake = await start();
    expect(running.size).toBe(1);
    await push(fake, result("another"));
    expect(running.size).toBe(1);
    await push(fake, result(lastId(fake)));
    expect(running.size).toBe(0);
  });

  it("counts only the result of its own request on the same connection", async () => {
    const fake = await start();
    const first = lastId(fake);
    await push(fake, result("another"), result(undefined), [
      "catalog_result",
      { request_id: first },
    ]);
    expect(says(t.reading)).toBe(true);
    fake.link = { ...fake.link, phase: "waiting" };
    await settle();
    expect(buttons()[0]!.disabled).toBe(true);
    await reconnected(fake, ...START);
    expect(sent(fake)).toHaveLength(2);
    await push(fake, result(first, false, "cli_error"));
    expect(says(t.reading)).toBe(true);
    await push(fake, result(lastId(fake)));
    expect(says(t.reading)).toBe(false);
    expect(buttons()[0]!.disabled).toBe(false);
    fake.link = { ...fake.link, phase: "waiting" };
    await settle();
    expect(buttons()[0]!.disabled).toBe(true);
  });

  it("says that the connection ended while nothing can be asked", async () => {
    const fake = await start();
    // The engine that is not chosen when the next connection comes is not asked there.
    await choose(t.engine, "codex");
    await reconnected(fake, ...START);
    expect(sent(fake).map(({ engine }) => engine)).toEqual(["claude-code", "codex", "codex"]);
    await choose(t.engine, "claude-code");
    expect(sent(fake)).toHaveLength(4);
    expect(says(t.reading)).toBe(true);
  });

  it("keeps a result with the engine that it is about", async () => {
    const fake = await start();
    const first = lastId(fake);
    await choose(t.engine, "codex");
    await choose(t.model, "sol");
    await push(fake, result(first, false, "cli_error"));
    expect(says(t.reading)).toBe(true);
    expect(field(t.model).value).toBe("sol");
    await push(fake, result(lastId(fake)));
    expect(says("could not be read")).toBe(false);
    await choose(t.engine, "claude-code");
    expect(says(failed(t.readFailures.cli_error!))).toBe(true);
    expect(sent(fake)).toHaveLength(2);
  });

  it("forgets everything with the dialog", async () => {
    const running = readTimers();
    const fake = await start();
    const first = lastId(fake);
    expect(running.size).toBe(1);
    await fireEvent.click(button(en.matters.cancel));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(running.size).toBe(0);
    await push(fake, result(first, false, "cli_error"), hosts(REAL));
    await fireEvent.click(screen.getAllByRole("button", { name: t.open })[0]!);
    await choose(t.engine, "claude-code");
    expect(sent(fake)).toHaveLength(2);
    expect(says("could not be read")).toBe(false);
  });

  it("shows and sends nothing to a viewer", async () => {
    const fake = show(START, false);
    await settle();
    await push(fake, hosts(REAL), result("x", false, "cli_error"));
    expect(screen.queryByRole("button", { name: t.open })).toBeNull();
    expect(screen.queryByRole("button", { name: t.readAgain })).toBeNull();
    expect(sent(fake)).toEqual([]);
  });
});

describe("a model that is not listed", () => {
  it("stays chosen and is not sent, whatever became of reading", async () => {
    for (const engine of ["claude-code", "grok"]) {
      const fake = await start(engine, [seats(), rooms(), hosts(REAL)]);
      await choose(t.model, "opus");
      await choose(t.effort, "high");
      const steps: Events[] = [[hosts()], []];
      if (engine === "claude-code") {
        steps.push([result(lastId(fake))]);
      }
      for (const events of steps) {
        await push(fake, ...events);
        expect([field(t.model).value, field(t.effort).value]).toEqual(["opus", "high"]);
        expect(says(t.unlisted("opus"))).toBe(true);
        expect(says(t.unlisted("high"))).toBe(false);
        expect(says("not offered any more")).toBe(false);
        expect(button(t.go).disabled).toBe(true);
      }
      // Only the effort of a listed model.
      await push(fake, hosts([model("opus", "low")]));
      expect(says(t.unlisted("high"))).toBe(true);
      expect(says(t.unlisted("opus"))).toBe(false);
      expect(button(t.go).disabled).toBe(true);
      await push(fake, hosts(REAL));
      expect(says("does not list")).toBe(false);
      expect(button(t.go).disabled).toBe(false);
      await fireEvent.click(button(t.go));
      await settle();
      expect(sent(fake, "spawn")).toMatchObject([{ engine, model: "opus", effort: "high" }]);
      cleanup();
    }
  });

  it("is not sent with the default effort either, and gives way to another choice", async () => {
    const fake = await start("claude-code", [seats(), rooms(), hosts(REAL)]);
    await choose(t.model, "opus");
    expect(button(t.go).disabled).toBe(false);
    await push(fake, hosts());
    expect([field(t.model).value, says(t.unlisted("opus"))]).toEqual(["opus", true]);
    expect(button(t.go).disabled).toBe(true);
    await fireEvent.submit(dialog().querySelector("form")!);
    await settle();
    expect(sent(fake, "spawn")).toEqual([]);
    await choose(t.model, "");
    expect(says("does not list")).toBe(false);
    expect(button(t.go).disabled).toBe(false);
    await push(fake, hosts(REAL), result(lastId(fake)));
    expect(field(t.model).value).toBe("");
  });
});

const rowOf = (name: string) =>
  within(dialog()).getByLabelText(c.take(name)).closest<HTMLElement>("li")!;

async function copy(rows: Record<string, Json>, models?: Json[]) {
  const fake = show([seats(rows), rooms(Object.keys(rows)), hosts(models)]);
  await fireEvent.click(screen.getByRole("button", { name: c.open }));
  await settle();
  await fireEvent.input(within(dialog()).getByLabelText(c.deskName), { target: { value: "New" } });
  return fake;
}
const ada = agent("ada", "claude-code", "opus", "high");
const bea = agent("bea", "claude-code", "opus", "low");
const dan = agent("dan", "claude-code", null, null);

describe("copying a team at a host with a stand-in", () => {
  it("keeps the model and the effort, and asks once for rows with the same engine", async () => {
    const fake = await copy({ "pc.ada": ada, "pc.bea": bea, "pc.dan": dan });
    expect(sent(fake)).toHaveLength(1);
    for (const [name, effort] of [
      ["ada", "high"],
      ["bea", "low"],
    ] as const) {
      const row = rowOf(name);
      expect(row.textContent).toMatch(new RegExp(`opus.*${effort}`));
      expect(says(t.unlisted("opus"), row)).toBe(true);
      expect(says(t.reading, row)).toBe(true);
      expect(says("not copied", row)).toBe(false);
      expect(says(t.hostUnknown, row)).toBe(false);
    }
    expect(buttons(rowOf("dan"))).toEqual([]);
    expect(button(c.go).disabled).toBe(true);
    await push(fake, result(lastId(fake), false, "cli_error"));
    expect(says(failed(t.readFailures.cli_error!), rowOf("ada"))).toBe(true);
    expect(button(c.go).disabled).toBe(true);
    await again(rowOf("ada"));
    expect(sent(fake)).toHaveLength(2);
    await push(fake, hosts(REAL), result(lastId(fake)));
    expect(says("does not list")).toBe(false);
    expect(buttons()).toEqual([]);
    await fireEvent.click(button(c.go));
    await settle();
    expect(sent(fake, "spawn")).toMatchObject([
      { model: "opus", effort: "high" },
      { model: "opus", effort: "low" },
      { engine: "claude-code" },
    ]);
    expect(sent(fake, "spawn")[2]).not.toHaveProperty("model");
    expect(sent(fake)).toHaveLength(2);
  });

  it("starts the one with the default once the other is left out", async () => {
    const fake = await copy({ "pc.ada": ada, "pc.dan": dan });
    expect(button(c.go).disabled).toBe(true);
    await fireEvent.click(within(dialog()).getByLabelText(c.take("ada")));
    await fireEvent.click(button(c.go));
    await settle();
    expect(sent(fake, "spawn")).toHaveLength(1);
  });

  it("lets the person choose another model, which no result changes", async () => {
    const fake = await copy({ "pc.ada": ada });
    await fireEvent.click(button(c.change("ada")));
    // The words and the button are not there twice.
    expect(buttons()).toHaveLength(1);
    expect(dialog().textContent!.split(t.unlisted("opus"))).toHaveLength(2);
    await choose(t.model, "default");
    expect(button(c.go).disabled).toBe(false);
    await push(fake, hosts(REAL), result(lastId(fake)));
    expect(field(t.model).value).toBe("default");
  });

  it("has no button in a row whose engine is not asked", async () => {
    const gro = agent("gro", "grok", "fast", null);
    const fake = await copy({ "pc.gro": gro });
    expect(sent(fake)).toEqual([]);
    expect(says(t.unlisted("fast"), rowOf("gro"))).toBe(true);
    expect(buttons()).toEqual([]);
    expect(says(t.reading)).toBe(false);
    await push(fake, hosts([model("fast")]));
    expect(button(c.go).disabled).toBe(false);
  });

  it("can be closed while only the models are being read", async () => {
    const running = readTimers();
    const fake = await copy({ "pc.ada": ada });
    expect(says(t.reading)).toBe(true);
    expect(running.size).toBe(1);
    const cancel = button(en.matters.cancel);
    expect(cancel.disabled).toBe(false);
    await fireEvent.click(cancel);
    // The name of the desk was typed, so nothing else than the press closes it.
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(running.size).toBe(0);
    await push(fake, result(lastId(fake), false, "cli_error"));
    expect(sent(fake)).toHaveLength(1);
  });

  it("passes over a row that is not listed when it comes up, and waits for no list", async () => {
    const fake = await copy({ "pc.ada": ada, "pc.bea": bea, "pc.dan": dan }, REAL);
    const first = lastId(fake);
    let reply = (_: Outcome) => {};
    spawn = () => new Promise((resolve) => (reply = resolve));
    await fireEvent.click(button(c.go));
    await settle();
    expect(sent(fake, "spawn")).toHaveLength(1);
    await push(fake, rooms([], [{ id: "r9", name: "New" }]), hosts());
    expect(says("does not list", rowOf("ada"))).toBe(false);
    // Nothing of a row can be changed while another one is asked for.
    expect(says(t.unlisted("opus"), rowOf("bea"))).toBe(true);
    expect(buttons()).toEqual([]);
    spawn = () => ({ kind: "done", reply: { agent_id: "pc.n2", room_id: "r9" } });
    reply({ kind: "done", reply: { agent_id: "pc.n1", room_id: "r9" } });
    await settle();
    expect(sent(fake, "spawn")).toHaveLength(2);
    expect(says(c.skipped.choice, rowOf("bea"))).toBe(true);
    expect(says(t.unlisted("opus"), rowOf("bea"))).toBe(true);
    expect(buttons()).toHaveLength(1);
    await push(fake, result(first), hosts(REAL));
    expect(sent(fake, "spawn")).toHaveLength(2);
    await fireEvent.click(button(c.ask("bea")));
    await settle();
    expect(sent(fake, "spawn")[2]).toMatchObject({ model: "opus", effort: "low" });
    // Nothing is left that could be changed, so a new connection asks for nothing.
    expect(sent(fake)).toHaveLength(1);
    await reconnected(fake, seats(), rooms([], [{ id: "r9", name: "New" }]), hosts());
    expect(sent(fake)).toHaveLength(1);
    expect(sent(fake, "spawn")).toHaveLength(3);
  });

  it("asks on a new connection for the rows that are left", async () => {
    const fake = await copy({ "pc.ada": ada, "pc.sol": agent("sol", "codex", "sol", null) }, REAL);
    expect(sent(fake).map(({ engine }) => engine)).toEqual(["claude-code", "codex"]);
    let reply = (_: Outcome) => {};
    spawn = () => new Promise((resolve) => (reply = resolve));
    await fireEvent.click(button(c.go));
    await settle();
    reply({ kind: "refused", reason: "unknown_host" });
    spawn = () => ({ kind: "done", reply: { agent_id: "pc.n1", room_id: "r9" } });
    await settle();
    await reconnected(fake, seats(), rooms([], [{ id: "r9", name: "New" }]), hosts());
    expect(sent(fake).map(({ engine }) => engine)).toEqual(["claude-code", "codex", "claude-code"]);
    expect(says(t.unlisted("opus"), rowOf("ada"))).toBe(true);
  });
});

it("drops a malformed result", () => {
  const lobby = state([["catalog_result", { request_id: 1, ok: true }]]);
  expect([lobby.modelRead, lobby.dropped]).toEqual([null, 1]);
});

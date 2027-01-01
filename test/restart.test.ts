// Restarting an agent; see "Restart" in docs/specs/starting-agents.md.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";

const t = en.launch;
const r = t.restart;
const done: Outcome = { kind: "done", reply: {} };
const lostReply: Outcome = { kind: "unconfirmed" };
const REQUEST = ["restart", { host_id: "pc", agent_id: "pc.a" }];
type Event = Events[number];
const host: Json = { host_id: "pc", personas: [], cwd_allowlist: [] };
const hosts = (ids = ["pc"], cut = false): Event => [
  "hosts",
  { hosts: Object.fromEntries(ids.map((id) => [id, host])), hosts_incomplete: cut },
];
const agents = (more: Json = {}, state = "idle"): Event => [
  "snapshot",
  { agents: { "pc.a": wire("pc.a", { state }), "pc.b": wire("pc.b"), ...more } },
];
const rooms: Event = [
  "rooms_snapshot",
  {
    rooms: [{ id: "r1", name: "One", representative_agent_id: "pc.b" }],
    memberships: { "pc.a": "r1", "pc.b": "r1" },
  },
];
const events = (...more: Events): Events => [agents(), rooms, hosts(), ...more];
let seq = 1;
const now = (state: string, id = "pc.a"): Event => ["envelope", wire(id, { state, seq: ++seq })];
const gone = (id?: string) => now("disconnected", id);
const back = (id?: string) => now("idle", id);
const failure = (reason = "already_running"): Event => [
  "spawn_result",
  { agent_id: "pc.a", ok: false, reason },
];
const reset = (what: string): Event => [
  `session_reset_${what}`,
  { agent_id: "pc.a", request_id: "r", mode: "new", origin: "operator" },
];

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

const button = (name: string, where: HTMLElement = document.body) =>
  within(where).getByRole<HTMLButtonElement>("button", { name });
const settings = () => screen.getByRole("dialog", { name: en.settings.heading("PC.A") });
const question = () => screen.queryByRole("dialog", { name: r.heading("PC.A") });
const opener = () => button(r.go, settings());
const paper = () => document.querySelector<HTMLElement>(".notes .paper.note");

async function open(from = events(), hash = "#/desk/r1/agent/pc.a") {
  const fake = new FakeApp(hash, from, { action_marker: "v1" });
  render(Root, { app: fake.app });
  if (hash.includes("agent")) await fireEvent.click(button(en.settings.title));
  return fake;
}
const push = async (fake: FakeApp, ...more: Events) => {
  fake.push(...more);
  await tick();
};
const restarts = (fake: FakeApp) => fake.request.mock.calls.filter(([name]) => name === "restart");
const restores = (fake: FakeApp) => fake.request.mock.calls.filter(([name]) => name === "restore");

describe("the button", () => {
  it.each<[string, Events, string]>([
    ["the agent is not connected", [gone()], r.notConnected],
    ["the host is gone", [hosts([])], t.noHost],
    ["the list of hosts is cut", [hosts([], true)], t.hostUnknown],
    ["a reset runs", [reset("started")], ""],
  ])("keeps its place and says why when %s", async (_what, more, why) => {
    const fake = await open();
    expect(opener().disabled).toBe(false);
    await push(fake, ...more);
    expect(opener().disabled).toBe(true);
    const note = document.getElementById(opener().getAttribute("aria-describedby") ?? "none");
    expect(note?.textContent ?? "").toBe(why);
    opener().click();
    await tick();
    expect(question()).toBeNull();
    expect(fake.request).not.toHaveBeenCalled();
  });

  it("cannot be used offline, with an unknown host list, or by a viewer", async () => {
    const fake = await open([agents(), rooms]);
    expect(within(settings()).getByText(t.hostUnknown)).toBeTruthy();
    await push(fake, hosts());
    expect(opener().disabled).toBe(false);
    fake.link = { ...fake.link, phase: "waiting" };
    await tick();
    expect(opener().disabled).toBe(true);
    expect(screen.getAllByText(en.settings.offline)).toHaveLength(1);
    fake.operator = false;
    await tick();
    expect(screen.queryByRole("button", { name: r.go })).toBeNull();
  });
});

describe("the question", () => {
  it("says what is lost, follows the state and sends once", async () => {
    const fake = await open();
    await fireEvent.click(opener());
    const asked = question()!;
    for (const words of [r.state(en.states.idle!), r.loses, r.keeps, r.approvals, r.fallback])
      expect(within(asked).getByText(words)).toBeTruthy();
    await push(fake, now("thinking"));
    expect(within(asked).getByText(r.state(en.states.thinking!))).toBeTruthy();
    await fireEvent.click(button(en.matters.cancel, asked));
    expect([question(), fake.request.mock.calls]).toEqual([null, []]);
    await fireEvent.click(opener());
    const go = button(r.go, question()!);
    go.click();
    go.click();
    await tick();
    expect(fake.request.mock.calls).toEqual([REQUEST]);
    expect(question()).toBeNull();
  });

  it.each<[string, Event]>([
    ["goes", gone()],
    ["is deleted", ["agent_deleted", { agent_id: "pc.a" }]],
    ["loses its host", hosts([])],
    ["gets a new session", reset("started")],
  ])("closes when the agent %s, for good", async (_what, event) => {
    const fake = await open();
    await fireEvent.click(opener());
    const go = button(r.go, question()!);
    fake.push(event);
    go.click();
    await tick();
    expect(question()).toBeNull();
    fake.reconnected(events());
    await tick();
    expect(question()).toBeNull();
    expect(fake.request).not.toHaveBeenCalled();
  });
});

/** Without the page: what is known, and what can be asked for. */
function timed(from = events()) {
  vi.useFakeTimers();
  const fake = new FakeApp("#/", from, {});
  let release: (outcome: Outcome) => void = () => {};
  fake.request.mockImplementation(async (event) =>
    event === "restart" ? new Promise<Outcome>((resolve) => (release = resolve)) : done,
  );
  const ask = (action: "restart" | "restore" | "stop" = "restart", id = "pc.a") =>
    fake.launches.ask(action, id, "pc");
  const reply = async (outcome = done) => {
    release(outcome);
    await vi.advanceTimersByTimeAsync(0);
  };
  const wait = () => fake.launches.waitOf("pc.a");
  const note = () => fake.launches.notes[0];
  return { fake, ask, reply, wait, note };
}

describe("the note and the wait", () => {
  it.each<[string, Events, Events]>([
    ["both after the reply", [], [gone(), back()]],
    ["the going before it", [gone()], [back()]],
    ["both before it", [gone(), back()], []],
    ["both before it, and gone again when it comes", [gone(), back(), gone()], []],
  ])("end when the agent went and came: %s", async (_what, before, after) => {
    const { fake, ask, reply, wait, note } = timed();
    void ask();
    for (const event of before) fake.push(event);
    expect(note()?.reply).toBe("waiting");
    await reply();
    for (const event of after) {
      expect([wait(), note()?.reply]).toEqual(["restart", "passed_on"]);
      fake.push(event);
    }
    expect([wait(), note()]).toEqual([null, undefined]);
  });

  it("go on while the agent is only connected, until a minute after a late reply", async () => {
    const { fake, ask, reply, wait, note } = timed();
    void ask();
    await vi.advanceTimersByTimeAsync(5_000);
    await reply();
    fake.push(back(), now("thinking"));
    await vi.advanceTimersByTimeAsync(59_999);
    await ask();
    await ask("restore");
    expect([wait(), note()?.quiet]).toEqual(["restart", false]);
    await vi.advanceTimersByTimeAsync(1);
    expect([wait(), note()?.quiet, note()?.away]).toEqual([null, true, false]);
    expect(fake.request).toHaveBeenCalledOnce();
    // The note outlasts the wait and still ends with what it was about.
    fake.push(gone());
    expect(note()?.away).toBe(true);
    fake.push(back());
    expect(note()).toBeUndefined();
  });

  it("do not end with a failure that the host reports", async () => {
    for (const early of [true, false]) {
      const { fake, ask, reply, wait, note } = timed(events(failure("error")));
      void ask();
      expect(note()?.report).toBeNull();
      fake.push(gone());
      if (early) fake.push(failure());
      await reply();
      expect(note()?.report?.reason ?? null).toBe(early ? "already_running" : null);
      fake.push(failure());
      expect(note()?.report?.reason).toBe("already_running");
      await ask("restore");
      expect([wait(), restores(fake)]).toEqual(["restart", []]);
      await vi.advanceTimersByTimeAsync(60_000);
      expect([wait(), note()?.quiet, note()?.away]).toEqual([null, true, true]);
      await ask("restore");
      expect(restores(fake)).toHaveLength(1);
      vi.useRealTimers();
    }
  });

  it.each<[string, Events, Events]>([
    ["after both", [gone(), back()], []],
    ["between them", [gone()], [back()]],
    ["before both", [], [gone(), back()]],
  ])("stay blocked when no reply came, %s, until the note is closed", async (_w, before, after) => {
    const { fake, ask, reply, wait, note } = timed();
    void ask();
    for (const event of before) fake.push(event);
    await reply(lostReply);
    for (const event of after) fake.push(event);
    expect([wait(), note()?.reply]).toEqual([null, "unconfirmed"]);
    void ask();
    expect(restarts(fake)).toHaveLength(1);
    fake.launches.dismiss(note()!);
    void ask();
    expect(restarts(fake)).toHaveLength(2);
  });

  it("take an unknown state for no going", async () => {
    const { fake, ask, reply, wait, note } = timed();
    void ask();
    await reply();
    const { "pc.a": _, ...rest } = (agents()[1] as { agents: Json }).agents;
    fake.push(["snapshot", { agents: rest, snapshot_incomplete: true }]);
    expect(fake.link.lobby!.agents.has("pc.a")).toBe(false);
    fake.push(agents());
    expect([wait(), note()?.away]).toEqual(["restart", false]);
    fake.reconnected(events());
    expect([wait(), note()?.away, note()?.lost]).toEqual(["restart", false, true]);
    fake.reconnected([agents({}, "disconnected"), rooms, hosts()]);
    expect(note()?.away).toBe(true);
    fake.reconnected(events());
    expect([wait(), note()]).toEqual([null, undefined]);
  });

  it("are apart: closing the note after the reply keeps the wait", async () => {
    const { fake, ask, reply, wait, note } = timed();
    void ask();
    await reply();
    fake.launches.dismiss(note()!);
    fake.push(gone());
    await vi.advanceTimersByTimeAsync(59_999);
    await ask("restore");
    expect([wait(), restores(fake)]).toEqual(["restart", []]);
    await vi.advanceTimersByTimeAsync(1);
    await ask("restore");
    expect(restores(fake)).toHaveLength(1);
  });

  it("block after a missing reply until the note is closed", async () => {
    const { fake, ask, reply, wait, note } = timed();
    void ask();
    await reply(lostReply);
    expect(fake.reconnect).toHaveBeenCalledOnce();
    expect([wait(), note()?.reply]).toEqual([null, "unconfirmed"]);
    await vi.advanceTimersByTimeAsync(120_000);
    fake.push(gone());
    await ask("restore");
    expect(restores(fake)).toEqual([]);
    fake.launches.dismiss(note()!);
    await ask("restore");
    expect(restores(fake)).toHaveLength(1);
  });

  it("are for one agent, leave the end alone, and add nothing to a refusal", async () => {
    const { fake, ask, reply, wait } = timed();
    void ask();
    await reply();
    fake.push(gone("pc.b"));
    await ask("restore", "pc.b");
    expect(restores(fake)).toEqual([["restore", { agent_id: "pc.b" }]]);
    await ask("stop");
    expect(fake.request).toHaveBeenLastCalledWith("stop", { host_id: "pc", agent_id: "pc.a" });
    expect(wait()).toBe("restart");
    vi.useRealTimers();
    const second = timed();
    void second.ask();
    await second.reply({ kind: "refused", reason: "agent_busy" });
    expect([second.wait(), second.note()?.reply]).toEqual([null, "refused"]);
    void second.ask();
    expect(restarts(second.fake)).toHaveLength(2);
  });

  it("end with the deletion and with the login", async () => {
    const { fake, ask, reply, wait, note } = timed();
    void ask();
    await reply();
    fake.push(["agent_deleted", { agent_id: "pc.a" }]);
    expect([wait(), note()?.gone]).toEqual([null, true]);
    vi.useRealTimers();
    const second = timed();
    void second.ask();
    await second.reply();
    const { launches } = second.fake;
    second.fake.nextLogin();
    expect([launches.waitOf("pc.a"), vi.getTimerCount()]).toEqual([null, 0]);
  });
});

describe("what the page says", () => {
  async function asked(hash?: string) {
    const fake = await open(events(), hash);
    void fake.launches.ask("restart", "pc.a", "pc");
    await vi.waitFor(() => expect(fake.launches.waitOf("pc.a")).toBe("restart"));
    await tick();
    return fake;
  }
  const text = () => paper()!.textContent!.replace(/\s+/g, " ");

  it("follows the restart and never offers to stop the process", async () => {
    const fake = await asked("#/desk/r1");
    expect(text()).toContain(t.notes.restart("PC.A"));
    expect(text()).toContain(r.told);
    await push(fake, gone());
    expect(text()).toContain(r.away);
    expect(text()).not.toContain(r.told);
    await push(fake, failure());
    expect(text()).toContain(r.away);
    expect(text()).toContain(r.reported(t.reports.already_running!));
    expect(screen.queryByRole("button", { name: t.end })).toBeNull();
    await push(fake, back());
    expect(paper()).toBeNull();
  });

  it.each([
    ["never seen to go", [], r.notSeen, r.notBack],
    ["away", [gone()], r.notBack, r.notSeen],
  ] as [string, Events, string, string][])("says after a minute: %s", async (_w, more, is, not) => {
    vi.useFakeTimers();
    const fake = await open(events(), "#/desk/r1");
    void fake.launches.ask("restart", "pc.a", "pc");
    await vi.advanceTimersByTimeAsync(0);
    await push(fake, ...more);
    await vi.advanceTimersByTimeAsync(60_000);
    await tick();
    expect(text()).toContain(is);
    expect(text()).not.toContain(not);
  });

  it("says that it is asked for until the reply, whatever was seen", async () => {
    const fake = await open(events(), "#/desk/r1");
    const replies: ((outcome: Outcome) => void)[] = [];
    fake.request.mockImplementation(() => new Promise((resolve) => replies.push(resolve)));
    for (const [outcome, words] of [
      [done, null],
      [lostReply, t.unconfirmed],
    ] as const) {
      void fake.launches.ask("restart", "pc.a", "pc");
      for (const event of [gone(), back()]) {
        await push(fake, event);
        expect(text()).toContain(t.sending);
      }
      expect(text()).not.toContain(t.arrived);
      replies.shift()!(outcome);
      await vi.waitFor(() =>
        words === null ? expect(paper()).toBeNull() : expect(text()).toContain(words),
      );
    }
    expect(text()).not.toContain(t.arrived);
  });

  it.each([
    ["still offline", false],
    ["connected again, with the agent away", true],
  ])("does not say that it is not back when the page was blind: %s", async (_what, again) => {
    vi.useFakeTimers();
    const fake = await open(events(), "#/desk/r1");
    void fake.launches.ask("restart", "pc.a", "pc");
    await vi.advanceTimersByTimeAsync(0);
    await push(fake, gone());
    fake.link = { ...fake.link, phase: "waiting" };
    fake.launches.observe();
    if (again) fake.reconnected([agents({}, "disconnected"), rooms, hosts()]);
    await tick();
    expect(text().split(t.lost)).toHaveLength(2);
    expect(text()).not.toContain(r.away);
    expect(fake.launches.waitOf("pc.a")).toBe("restart");
    await vi.advanceTimersByTimeAsync(60_000);
    await tick();
    expect(text()).toContain(t.lost);
    expect(text()).not.toContain(r.notBack);
    expect(fake.launches.waitOf("pc.a")).toBeNull();
  });

  it("does not offer to stop the process at the note of a refused stop either", async () => {
    vi.useFakeTimers();
    const fake = await open(events(), "#/desk/r1");
    void fake.launches.ask("restart", "pc.a", "pc");
    await vi.advanceTimersByTimeAsync(0);
    fake.request.mockResolvedValue({ kind: "refused", reason: "forbidden" });
    await fake.launches.ask("stop", "pc.a", "pc");
    await push(fake, gone(), failure());
    expect(text()).toContain(t.notes.stop("PC.A"));
    expect(screen.queryByRole("button", { name: t.end })).toBeNull();
    await vi.advanceTimersByTimeAsync(60_000);
    await tick();
    expect(screen.getByRole("button", { name: t.end })).toBeTruthy();
  });

  it("does not say that nothing was seen in a minute without a connection", async () => {
    vi.useFakeTimers();
    const fake = await open(events(), "#/desk/r1");
    void fake.launches.ask("restart", "pc.a", "pc");
    await vi.advanceTimersByTimeAsync(0);
    fake.reconnected(events());
    await vi.advanceTimersByTimeAsync(60_000);
    await tick();
    expect(text()).toContain(t.lost);
    expect(text()).not.toContain(r.notSeen);
  });

  it.each([
    ["agent_busy", r.busy],
    ["forbidden", en.reasons.forbidden!],
  ])("says why it was refused: %s", async (reason, words) => {
    const fake = await open(events(), "#/desk/r1");
    fake.request.mockResolvedValue({ kind: "refused", reason });
    await fake.launches.ask("restart", "pc.a", "pc");
    await tick();
    expect(text()).toContain(t.notSent(words));
  });

  it("keeps every Restore waiting, with the reason", async () => {
    const fake = await asked();
    expect(within(settings()).getByText(r.wait)).toBeTruthy();
    await push(fake, gone(), gone("pc.b"), failure());
    const restore = screen.getAllByRole<HTMLButtonElement>("button", {
      name: new RegExp(`^(${t.restore}|${t.restoreNamed("PC.A")})$`),
    });
    expect(restore).toHaveLength(3);
    for (const one of restore) {
      expect(one.getAttribute("aria-disabled")).toBe("true");
      expect(document.getElementById(one.getAttribute("aria-describedby")!)!.textContent).toBe(
        r.wait,
      );
      await fireEvent.click(one);
    }
    expect(restores(fake)).toEqual([]);
    expect(opener().disabled).toBe(true);
  });

  it("keeps the agent out of a group", async () => {
    const fake = await asked("#/desk/r1");
    await push(fake, gone(), gone("pc.b"));
    await fireEvent.click(button(t.together));
    const group = screen.getByRole("dialog");
    expect(group.textContent).toContain(r.wait);
    const boxes = within(group).getAllByRole<HTMLInputElement>("checkbox");
    expect(boxes.map(({ checked }) => checked)).toEqual([false, true]);
    await fireEvent.click(button(t.selected(1)));
    await vi.waitFor(() => expect(restores(fake)).toHaveLength(1));
    expect(restores(fake)).toEqual([["restore", { agent_id: "pc.b" }]]);
  });

  it("restores nothing with a click that began on Restart", async () => {
    const fake = await open();
    const at = { isPrimary: true, button: 0, clientX: 5, clientY: 5 };
    await fireEvent.pointerDown(opener(), at);
    await push(fake, gone());
    const restore = within(settings()).getByRole("button", { name: t.restoreNamed("PC.A") });
    await fireEvent.click(restore, { ...at, detail: 1 });
    expect(fake.request).not.toHaveBeenCalled();
    expect(opener().isConnected).toBe(true);
  });
});

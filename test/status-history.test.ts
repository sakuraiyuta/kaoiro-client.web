// The history of a status line; see docs/specs/status-line-history.md.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { at, wire } from "./envelope";
import { FakeApp, state, type Events } from "./fake-app.svelte";

type Event = Events[number];
const t = en.statusHistory;
const CAPS = { action_marker: "v1" };
const TITLE = t.title("PC.A");
const READ = ["status_line_history", { agent_id: "pc.a" }];
const row = (seq: number, text: string | null = `line ${seq}`): Json => ({
  seq,
  text,
  updated_at: at(seq),
});
const line = (seq: number, id = "pc.a", more: Json = {}): Event => [
  "status_line",
  { agent_id: id, seq, head: `head ${seq}`, updated_at: at(seq), ...more },
];
const cleared = (seq: number, id = "pc.a") => line(seq, id, { cleared: true });
const limit = (retention: number): Event => [
  "status_line_settings",
  { retention, source: "stored", min: 1, max: 100 },
];
const rooms = (memberships: Json, lead: string | null = null): Event => [
  "rooms_snapshot",
  {
    rooms: [
      { id: "r1", name: "One", representative_agent_id: lead },
      { id: "lobby", name: null, representative_agent_id: null },
    ],
    memberships,
  },
];
const agents = (more: Json = {}): Event => [
  "snapshot",
  { agents: { "pc.a": wire("pc.a", more), "pc.b": wire("pc.b") } },
];
const lines: Event = ["status_line_snapshot", { agents: {} }];
const START: Events = [
  agents(),
  rooms({ "pc.a": "r1", "pc.b": "r1" }, "pc.a"),
  lines,
  line(9),
  limit(20),
];
const ok = (entries: unknown): Outcome => ({ kind: "done", reply: { entries } });
const DONE: Outcome = { kind: "done", reply: {} };
const LOST: Outcome = { kind: "unconfirmed" };
const refused = (reason: string): Outcome => ({ kind: "refused", reason });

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

function server(events: Events = START, hash = "#/desk/r1", capabilities: Json = CAPS) {
  const app = new FakeApp(hash, events, capabilities);
  app.operator = capabilities.action_marker === "v1";
  const waits: ((outcome: Outcome) => void)[] = [];
  app.request.mockImplementation(() => new Promise((resolve) => waits.push(resolve)));
  render(Root, { app: app.app });
  return {
    app,
    calls: app.request.mock.calls,
    /** The calls that change something. */
    sent: () => app.request.mock.calls.filter(([name]) => name !== READ[0]),
    async answer(index: number, outcome: Outcome) {
      waits[index]!(outcome);
      for (let i = 0; i < 4; i += 1) await tick();
    },
    async push(...more: Events) {
      app.push(...more);
      await tick();
    },
    async role(operator: boolean) {
      app.link = { ...app.link, phase: "connecting", lobby: null, capabilities: {} };
      app.operator = operator;
      await tick();
      app.link = {
        phase: "live",
        lobby: state(events.filter(([name]) => operator || name !== "status_line_settings")),
        staleSince: null,
        capabilities: operator ? CAPS : {},
      };
      app.generation += 1;
      await tick();
    },
    async lose() {
      app.link = { ...app.link, phase: "waiting" };
      await tick();
    },
    async back(more: Events = events) {
      app.reconnected(more);
      await tick();
    },
  };
}
const openers = () => screen.queryAllByRole("button", { name: TITLE });
const dialog = (name = TITLE) => screen.queryByRole("dialog", { name });
const inside = (name: string, where = dialog()!) =>
  within(where).queryByRole<HTMLButtonElement>("button", { name });
const press = async (name: string, where?: HTMLElement) => {
  await fireEvent.click(inside(name, where)!);
};
/** What the rows say, without their times. */
const texts = () =>
  within(dialog()!)
    .queryAllByRole("listitem")
    .filter((item) => item.querySelector("time"))
    .map((item) => {
      const copy = item.cloneNode(true) as HTMLElement;
      copy.querySelector("time")!.remove();
      return copy.textContent!.replace(/\s+/g, " ").trim();
    });
const field = () => within(dialog()!).queryByRole<HTMLInputElement>("spinbutton");
const type = (value: string) => fireEvent.input(field()!, { target: { value } });
const save = en.matters.save;
const number = (n: number) => dialog(t.number.heading(n));
const erase = () => dialog(t.line.heading("PC.A"));

/** Opens the history with these rows. */
async function opened(entries: unknown = [row(9), row(8)], events?: Events) {
  const s = server(events);
  await fireEvent.click(openers()[0]!);
  await s.answer(0, ok(entries));
  return s;
}

describe("the button", () => {
  it.each<[string, Events, number]>([
    ["written", [lines, line(9)], 1],
    ["cut", [lines, line(9, "pc.a", { truncated: true })], 1],
    ["cleared", [lines, cleared(9)], 1],
    ["never written", [lines], 0],
    ["not received", [], 0],
    [
      "missing from a cut list",
      [["status_line_snapshot", { agents: {}, snapshot_incomplete: true }]],
      0,
    ],
  ])("is there for a line that was written, also a cleared one: %s", (_what, more, count) => {
    server([agents(), rooms({ "pc.a": "r1", "pc.b": "r1" }, "pc.a"), ...more]);
    expect(openers()).toHaveLength(count);
  });

  it("is in the rows of the others, where a viewer has the lead too", async () => {
    server(START, "#/desk/r1", {});
    expect(openers()).toHaveLength(0);
    await fireEvent.click(screen.getByRole("button", { name: en.desk.others }));
    expect(openers()).toHaveLength(1);
  });

  it("is at a seat of the waiting room outside its link, and nowhere else on that page", () => {
    const events = [agents({ state: "disconnected" }), rooms({ "pc.a": "lobby" }), lines, line(9)];
    server([...events, line(9, "pc.b")], "#/");
    expect(openers()).toHaveLength(1);
    expect(openers()[0]!.closest("a")).toBeNull();
    // Its room is not known.
    expect(screen.queryByRole("button", { name: t.title("PC.B") })).toBeNull();
    cleanup();
    server([agents(), rooms({ "pc.a": "r1" }, "pc.a"), lines, line(9)], "#/");
    expect(openers()).toHaveLength(0);
  });
});

describe("reading", () => {
  it("is done on opening, and again for each change that the page is told", async () => {
    vi.useFakeTimers();
    const s = server();
    expect(s.calls).toEqual([]);
    await fireEvent.click(openers()[0]!);
    expect(within(dialog()!).getByRole("status").textContent).toContain(t.loading);
    await s.answer(0, ok([row(9)]));
    expect(texts()).toEqual(["line 9"]);
    await s.push(line(10));
    await s.push(limit(5), limit(20));
    await s.push(limit(20));
    expect(s.calls).toEqual([READ, READ, READ, READ]);
    expect(texts()).toEqual(["line 9"]);
    await s.answer(3, ok([row(10)]));
    expect(texts()).toEqual(["line 10"]);
    // An older or another line, and time, change nothing.
    await s.push(line(9), line(11, "pc.b"));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(s.calls).toHaveLength(4);
  });

  it("counts only the newest read", async () => {
    const s = await opened();
    await s.push(line(10));
    await s.push(line(11));
    await s.answer(2, ok([row(11)]));
    await s.answer(1, ok([row(10)]));
    expect(texts()).toEqual(["line 11"]);
    await press(en.agent.close);
    expect(dialog()).toBeNull();
  });

  it("drops a reply that comes after closing", async () => {
    const s = server();
    await fireEvent.click(openers()[0]!);
    await press(en.agent.close);
    await fireEvent.click(openers()[0]!);
    await s.answer(0, ok([row(1)]));
    expect(texts()).toEqual([]);
    await s.answer(1, ok([row(9)]));
    expect(texts()).toEqual(["line 9"]);
  });

  it.each([false, true])(
    "touches nothing after closing, with a change sent: %s",
    async (isSent) => {
      const warn = vi.spyOn(console, "warn");
      const s = await opened();
      await press(t.erase);
      if (isSent) await press(t.line.go, erase()!);
      else await s.push(limit(5));
      s.app.workspace.historyOf = null;
      await tick();
      const seen = vi.fn();
      const reply = Object.defineProperty({}, "entries", { get: seen });
      const refusal = Object.defineProperty({ kind: "refused" }, "reason", { get: seen });
      await s.answer(1, isSent ? (refusal as Outcome) : { kind: "done", reply });
      expect(seen).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
      warn.mockRestore();
    },
  );

  it.each<[string, Outcome]>([
    ["no reply", LOST],
    ["a refusal", refused("unknown_agent")],
    ["a store that is not there", refused("status_line_unavailable")],
    ["no list", DONE],
  ])("takes the rows away after a failure, and tries again on request: %s", async (_w, outcome) => {
    const s = await opened();
    await s.push(line(10));
    expect(texts()).toHaveLength(2);
    await s.answer(1, outcome);
    expect(texts()).toEqual([]);
    expect(dialog()!.textContent).toContain(t.failed);
    expect(s.app.reconnect).not.toHaveBeenCalled();
    await press(t.again);
    await s.answer(2, ok([row(10)]));
    expect(texts()).toEqual(["line 10"]);
    expect(dialog()!.textContent).not.toContain(t.failed);
  });

  it("keeps the rows while the connection is lost, also from a read on its way", async () => {
    const s = await opened();
    await s.push(line(10));
    await s.lose();
    await s.answer(1, LOST);
    expect(texts()).toHaveLength(2);
    expect(dialog()!.textContent).toContain(en.connection.waiting);
    expect(dialog()!.textContent).not.toContain(t.failed);
    await s.back();
    expect(texts()).toHaveLength(2);
    await s.answer(2, ok([row(9)]));
    expect(texts()).toEqual(["line 9"]);
  });

  it.each<[string, (app: FakeApp) => void]>([
    ["the connection is lost", (app) => (app.link = { ...app.link, phase: "waiting" })],
    ["a newer line comes", (app) => app.push(line(11))],
  ])("does not count a reply that comes in the same moment as a change: %s", async (_w, change) => {
    const s = await opened();
    await s.push(line(10));
    change(s.app);
    await s.answer(1, LOST);
    expect(texts()).toHaveLength(2);
    expect(dialog()!.textContent).not.toContain(t.failed);
  });

  it("says that rows could not be read, and that there are none", async () => {
    const s = await opened([row(9), { ...row(8), seq: 0 }, { seq: 7, updated_at: at(7) }, null]);
    expect(texts()).toEqual(["line 9"]);
    expect(dialog()!.textContent).toContain(t.partial);
    await s.push(line(10));
    await s.answer(1, ok([]));
    expect(dialog()!.textContent).toContain(t.none);
    expect(dialog()!.textContent).not.toContain(t.partial);
  });

  it("ends with the deletion of the agent and with the login", async () => {
    const s = await opened();
    await s.push(["agent_deleted", { agent_id: "pc.a" }]);
    expect(dialog()).toBeNull();
    cleanup();
    const { app } = await opened();
    app.workspace.historyOf = null;
    await tick();
    expect(dialog()).toBeNull();
  });
});

describe("another role", () => {
  it("drops all that the operator read, and reads anew", async () => {
    const s = await opened([row(9), row(8, "old\nmore")]);
    await press(t.all);
    await type("7");
    await s.push(line(10));
    await s.role(false);
    expect([texts(), field(), inside(t.erase)]).toEqual([[], null, null]);
    await s.answer(1, ok([row(10, "secret")]));
    expect(texts()).toEqual([]);
    await s.answer(2, refused("unknown_agent"));
    expect(texts()).toEqual([]);
    expect(dialog()!.textContent).toContain(t.failed);
    await s.role(true);
    await s.answer(3, ok([row(9), row(8, "old\nmore")]));
    expect(texts()[1]).toBe(`old ${t.all}`);
    expect(field()!.value).toBe("20");
  });
});

describe("a row", () => {
  it("shows the newest in full and the others by their first line", async () => {
    const long = "x".repeat(161);
    await opened([
      row(9, "# Big\n\n- one"),
      row(8, "first **b**\nsecond"),
      row(7, long),
      row(6, "y".repeat(160)),
      row(5, `${"z".repeat(155)}[link](https://a.test/)`),
      row(4, `**b** ${"u".repeat(160)}`),
      row(1, "\nsecond"),
      row(3, null),
      row(2, "<img src=x onerror=alert(1)><script>alert(1)</script>"),
    ]);
    const [newest, second, third, fourth, fifth, bold, sixth, seventh] = texts();
    expect(newest).toBe("Big one");
    expect(second).toBe(`first b ${t.all}`);
    expect(third).toBe(`${"x".repeat(160)}… ${t.all}`);
    expect(fourth).toBe("y".repeat(160));
    expect(fifth).toBe(`${"z".repeat(155)}[link… ${t.all}`);
    // Nothing of a cut line is read as Markdown.
    expect(bold).toBe(`**b** ${"u".repeat(154)}… ${t.all}`);
    expect(sixth).toBe(`${t.emptyLine} ${t.all}`);
    expect(seventh).toBe(t.cleared);
    expect(dialog()!.querySelector("img, script, li a")).toBeNull();
  });

  it("stays open when the person opened it, and the newest is folded by a newer one", async () => {
    const [eight, nine] = [row(8, "eight\n\nmore"), row(9, "nine\n\nmore")];
    const s = await opened([nine, eight]);
    await press(t.all);
    expect(texts()).toEqual(["nine more", `eight more ${t.less}`]);
    await s.push(line(10));
    await s.answer(1, ok([row(10), nine, eight]));
    expect(texts()).toEqual(["line 10", `nine ${t.all}`, `eight more ${t.less}`]);
    await press(t.less);
    expect(texts()[2]).toBe(`eight ${t.all}`);
  });
});

describe("the number", () => {
  it("can be saved only if it is a new whole one in the range", async () => {
    await opened();
    expect(field()!.value).toBe("20");
    for (const [value, isDisabled] of [
      ["0", true],
      ["1", false],
      ["100", false],
      ["101", true],
      ["1.5", true],
      ["", true],
      ["20", true],
    ] as const) {
      await type(value);
      expect([value, inside(save)!.disabled]).toEqual([value, isDisabled]);
    }
  });

  it.each([30, 10])("is always asked about first, also when it is higher: %i", async (wanted) => {
    const s = await opened();
    await type(String(wanted));
    await press(save);
    expect(s.sent()).toEqual([]);
    expect(number(wanted)!.textContent).toContain(t.number.text(wanted));
    await press(t.number.go, number(wanted)!);
    await fireEvent.click(inside(t.number.go, number(wanted)!)!);
    expect(s.sent()).toEqual([["set_status_line_retention", { retention: wanted }]]);
    await s.answer(1, DONE);
    expect(number(wanted)!.textContent).toContain(t.number.done);
    // The reply is not what is said to be in force.
    expect(dialog()!.textContent).toContain(t.limitNote(20));
    await s.push(limit(wanted));
    expect(dialog()!.textContent).toContain(t.limitNote(wanted));
    await press(en.agent.close, number(wanted)!);
    expect(number(wanted)).toBeNull();
  });

  it("asks anew when somebody else set it before the answer, also to the same", async () => {
    const s = await opened();
    await type("30");
    for (const other of [50, 50, 30]) {
      await press(save);
      expect(number(30)).not.toBeNull();
      await s.push(limit(other));
      expect(number(30)).toBeNull();
      expect(field()!.value).toBe("30");
    }
    expect(inside(save)!.disabled).toBe(true);
    expect(s.sent()).toEqual([]);
  });

  it("does not end with a line of the agent, nor with its deletion", async () => {
    const s = await opened();
    await type("30");
    await press(save);
    await s.push(line(10));
    expect(number(30)).not.toBeNull();
    await s.push(["agent_deleted", { agent_id: "pc.a" }]);
    expect([dialog(), number(30)?.isConnected]).toEqual([null, true]);
    await press(en.matters.cancel, number(30)!);
    expect(s.app.workspace.historyOf).toBeNull();
  });
});

describe("what the server says about the number", () => {
  it("counts only as a whole, and is dropped by a new connection", () => {
    const whole = state([limit(7)]);
    expect(whole.statusLimit).toEqual({ number: 7, min: 1, max: 100 });
    const broken = state([["status_line_settings", { retention: "8", min: 1, max: 100 }]], whole);
    expect([broken.statusLimit?.number, broken.dropped]).toEqual([7, 1]);
    expect(state([]).statusLimit).toBeNull();
  });
});

describe("erasing", () => {
  it.each<[string, unknown[], boolean]>([
    ["nothing", [], true],
    ["only a cleared line", [row(9, null)], true],
    ["a cleared line and more", [row(9, null), row(8)], false],
    ["one line", [row(9)], false],
  ])("needs something to erase: %s", async (_what, entries, isDisabled) => {
    await opened(entries);
    expect(inside(t.erase)!.disabled).toBe(isDisabled);
  });

  it("sends once, and its own event before the reply does not end it", async () => {
    const s = await opened();
    await press(t.erase);
    expect(erase()!.textContent).toContain(t.line.stays);
    await press(t.line.go, erase()!);
    expect(s.sent()).toEqual([["clear_status_line", { agent_id: "pc.a" }]]);
    await s.push(cleared(10));
    expect(erase()).not.toBeNull();
    await s.answer(1, DONE);
    expect(erase()!.textContent).toContain(t.line.done);
    // A line after that is no sign of a failure, and nothing is sent again.
    await s.push(line(11));
    expect(erase()!.textContent).toContain(t.line.done);
    expect(s.sent()).toHaveLength(1);
  });

  it("asks anew after somebody else erased and the agent wrote, and not from old rows", async () => {
    const s = await opened([row(9)]);
    await press(t.erase);
    await s.push(cleared(10), line(12));
    expect(erase()).toBeNull();
    // The rows of before are still there to read.
    expect(texts()).toEqual(["line 9"]);
    expect(inside(t.erase)!.disabled).toBe(true);
    await s.answer(1, ok([row(12)]));
    expect(inside(t.erase)!.disabled).toBe(false);
    expect(s.sent()).toEqual([]);
  });

  it("waits for the read that a new number or a new connection brings", async () => {
    const s = await opened();
    await press(t.erase);
    await s.push(limit(5));
    expect(inside(t.line.go, erase()!)!.disabled).toBe(true);
    await s.answer(1, ok([row(9)]));
    expect(inside(t.line.go, erase()!)!.disabled).toBe(false);
    await s.lose();
    expect(erase()).toBeNull();
    expect(inside(t.erase)!.disabled).toBe(true);
    await s.back();
    expect(inside(t.erase)!.disabled).toBe(true);
    await s.answer(2, ok([row(9)]));
    expect(inside(t.erase)!.disabled).toBe(false);
  });

  it.each<[string, unknown[], unknown[], boolean]>([
    ["the same", [row(9), row(8)], [row(9)], true],
    ["a newer one that no event told of", [row(9), row(8)], [row(10), row(9)], false],
    ["a broken one", [row(9), row(8)], [{ ...row(10), text: 42 }, row(9)], false],
    ["the same and a broken one below", [row(9)], [row(9), { ...row(8), text: 42 }], true],
    ["only the cleared line is left", [row(9, null), row(8)], [row(9, null)], false],
    ["nothing is left", [row(9), row(8)], [], false],
  ])("compares the top row before sending: %s", async (_what, before, after, canSend) => {
    const s = await opened(before);
    await press(t.erase);
    await s.push(limit(1));
    expect(inside(t.line.go, erase()!)!.disabled).toBe(true);
    await s.answer(1, ok(after));
    expect(erase() !== null).toBe(canSend);
    if (canSend) await press(t.line.go, erase()!);
    expect(s.sent()).toHaveLength(Number(canSend));
  });

  it("waits when the event comes after the read that showed its line", async () => {
    const s = await opened([row(10), row(9)]);
    await press(t.erase);
    await s.push(line(10));
    expect(inside(t.line.go, erase()!)!.disabled).toBe(true);
    await s.answer(1, ok([row(10), row(9)]));
    expect(inside(t.line.go, erase()!)!.disabled).toBe(false);
  });

  it.each<[string, unknown[], Events]>([
    ["broken", [{ ...row(9), text: 42 }, row(8)], START],
    ["older than the line that is known", [row(9)], [...START, line(10)]],
  ])("is not offered when the top row is %s", async (_what, entries, events) => {
    await opened(entries, events);
    expect(texts()).toHaveLength(1);
    expect(inside(t.erase)!.disabled).toBe(true);
  });

  it("ends with a read that failed", async () => {
    const s = await opened();
    await press(t.erase);
    await s.push(limit(5));
    await s.answer(1, LOST);
    expect(erase()).toBeNull();
    expect(inside(t.erase)!.disabled).toBe(true);
  });
});

describe("the result", () => {
  const closeOnly = (where: HTMLElement) =>
    expect(
      within(where)
        .getAllByRole("button")
        .map((button) => button.textContent.trim()),
    ).toEqual([en.agent.close]);

  it.each([true, false])(
    "offers only to close after a refusal, known first: %s",
    async (isFirst) => {
      const same = [row(9), row(8)];
      const s = await opened(same);
      await press(t.erase);
      await press(t.line.go, erase()!);
      const refuse = () => s.answer(1, refused("rate_limited"));
      if (isFirst) await refuse();
      // Whatever is read in between, the rows that the person saw come back.
      const broken = { ...row(9), text: 42 };
      const answers = [ok([broken, row(8)]), ok(same), ok([]), ok(same), LOST, ok(same)];
      for (const [at, answer] of answers.entries()) {
        await s.push(limit(5 + at));
        await s.answer(2 + at, answer);
        if (isFirst) closeOnly(erase()!);
      }
      if (!isFirst) await refuse();
      closeOnly(erase()!);
      expect(within(erase()!).getByRole("alert").textContent).toBe(i18n.reason("rate_limited"));
      expect(s.sent()).toHaveLength(1);
      // Closing and asking again is the way.
      await press(en.agent.close, erase()!);
      await press(t.erase);
      await press(t.line.go, erase()!);
      expect(s.sent()).toHaveLength(2);
    },
  );

  it("offers only to close after the number was refused", async () => {
    const s = await opened();
    await type("30");
    await press(save);
    await press(t.number.go, number(30)!);
    await s.answer(1, refused("rate_limited"));
    closeOnly(number(30)!);
    expect(within(number(30)!).getByRole("alert").textContent).toBe(i18n.reason("rate_limited"));
    await press(en.agent.close, number(30)!);
    expect([number(30), field()!.value]).toEqual([null, "30"]);
    expect(s.sent()).toHaveLength(1);
  });

  it("is not known without a reply, and nothing is sent again", async () => {
    const s = await opened();
    await press(t.erase);
    await press(t.line.go, erase()!);
    await s.answer(1, LOST);
    expect(within(erase()!).getByRole("alert").textContent).toBe(t.unconfirmed);
    expect(s.app.reconnect).toHaveBeenCalledOnce();
    await s.back();
    expect(erase()!.textContent).toContain(t.unconfirmed);
    expect(inside(t.line.go, erase()!)).toBeNull();
    expect(s.sent()).toHaveLength(1);
  });

  it.each([DONE, LOST])("is the last of an agent that was deleted: %o", async (outcome) => {
    const s = await opened();
    await press(t.erase);
    await press(t.line.go, erase()!);
    await s.push(["agent_deleted", { agent_id: "pc.a" }]);
    await s.lose();
    await s.answer(1, outcome);
    await s.back([agents(), rooms({ "pc.b": "r1" }), lines, limit(20)]);
    expect([dialog(), erase()?.isConnected]).toEqual([null, true]);
    await press(en.agent.close, erase()!);
    expect(document.querySelector("dialog")).toBeNull();
    expect(s.app.workspace.historyOf).toBeNull();
    expect(s.calls.filter(([name]) => name === READ[0])).toHaveLength(1);
  });

  it("stays through a lost connection while the role lasts", async () => {
    const s = await opened();
    await type("30");
    await press(save);
    await press(t.number.go, number(30)!);
    await s.lose();
    expect(number(30)).not.toBeNull();
    await s.answer(1, LOST);
    await s.back();
    expect(number(30)!.textContent).toContain(t.unconfirmed);
  });

  it.each([true, false])("goes with the role, replied before: %s", async (isEarly) => {
    const s = await opened();
    await press(t.erase);
    await press(t.line.go, erase()!);
    if (isEarly) await s.answer(1, DONE);
    expect(erase()).not.toBeNull();
    await s.role(false);
    expect(erase()).toBeNull();
    if (!isEarly) await s.answer(1, DONE);
    expect(erase()).toBeNull();
    await s.role(true);
    expect(erase()).toBeNull();
  });
});

// The two tables of docs/specs/look.md that decide a level, each line at its real button
// or mark. The warnings of a start, a copy and "Change" are in the tests of those.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import { parsePlace } from "../src/ui/router.svelte";
import Root from "../src/ui/Root.svelte";
import { at, permission, question, result, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";
import { matching } from "./setup";

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  matching.clear();
});

const HOST = {
  host_id: "pc",
  personas: [{ id: "ao", name: "Ao", sprite_set: "ao" }],
  cwd_allowlist: ["/work/a"],
  capabilities: ["claude-code"],
  engines: [{ id: "claude-code", models: [] }],
};
const agent = (id: string, state: string, ext: Json = {}) => wire(id, { state, ext });
const SESSION = {
  session_capabilities: { supports_session_reset: true, session_reset_modes: ["new", "clear"] },
};
const limits = (window: Json) => ({ rate_limits: { seven_day: window } });
const AGENTS: Record<string, Json> = {
  "pc.a": agent("pc.a", "thinking", {
    ...SESSION,
    context: { used_percentage: 85 },
    ...limits({ utilization: 0.95 }),
  }),
  "pc.p": permission("pc.p", "p1"),
  "pc.q": question("pc.q", "q1"),
  "pc.e": agent("pc.e", "error"),
  "pc.u": agent("pc.u", "dreaming"),
  "pc.d": agent("pc.d", "disconnected"),
  "pc.i": agent("pc.i", "idle", limits({ status: "rejected" })),
  "pc.n": agent("pc.n", "waiting_input"),
  "pc.f": agent("pc.f", "done"),
  "pc.s": agent("pc.s", "sending"),
  "pc.t": agent("pc.t", "tool_running", limits({ utilization: 0.95 })),
  // Nothing of what it waits for can be shown.
  "pc.x": wire("pc.x", { state: "waiting_permission", ext: { pending_permission: {} } }),
  "pc.p2": permission("pc.p2", "p2"),
  "pc.e2": agent("pc.e2", "error"),
  "pc.u2": agent("pc.u2", "dreaming"),
  "pc.t2": agent("pc.t2", "tool_running"),
};
const SECOND = ["pc.p2", "pc.e2", "pc.u2", "pc.t2"];
const LOBBY = { id: "lobby", name: null };
const EVENTS: Events = [
  [
    "rooms_snapshot",
    {
      rooms: [LOBBY, { id: "r1", name: "Team" }, { id: "r2", name: "Other" }],
      memberships: Object.fromEntries(
        Object.keys(AGENTS).map((id) => [id, SECOND.includes(id) ? "r2" : "r1"]),
      ),
    },
  ],
  ["snapshot", { agents: AGENTS }],
  ["hosts", { hosts: { pc: HOST } }],
  [
    "matters_snapshot",
    {
      matters: [
        {
          id: "m1",
          room_id: "r1",
          room_name: "Team",
          title: "Ship it",
          goal: null,
          opened_at: at(1),
          closed_at: null,
        },
      ],
    },
  ],
  [
    "action_marker_snapshot",
    {
      agents: { "pc.n": [{ id: "k1", reason: "call me", updated_at: at(2) }] },
      requests: { "pc.i": [{ kind: "permission_recovery" }] },
    },
  ],
  [
    "history",
    {
      agents: {
        "pc.f": [result("pc.f", 3, true)],
        "pc.t": [
          result("pc.t", 4, true),
          wire("pc.t", {
            type: "instruction_rejected",
            ts: at(5),
            payload: { reason: "mime_denied" },
          }),
        ],
      },
      clear_watermarks: {},
      projection_epoch: "e",
      history_incomplete: false,
    },
  ],
];

function open(hash = "#/desk/r1", events = EVENTS) {
  const fake = new FakeApp(hash, events, { matters: "v1", action_marker_clear: "v1" });
  fake.request.mockImplementation(async (event) =>
    event === "list_conversations"
      ? { kind: "done", reply: { conversations: [] } }
      : ({ kind: "done", reply: {} } as Outcome),
  );
  const app = Object.assign(fake, { logOut: vi.fn(), retry: vi.fn(), logIn: vi.fn() });
  render(Root, { app: app.app });
  return app;
}
const goTo = (fake: FakeApp, hash: string) => {
  fake.router.place = parsePlace(hash);
  return tick();
};
const settle = () => new Promise((resolve) => setTimeout(resolve));
const button = (name: string, root: HTMLElement = document.body) =>
  within(root).getByRole<HTMLButtonElement>("button", { name, hidden: true });
const link = (name: string, root: HTMLElement = document.body) =>
  within(root).getByRole<HTMLAnchorElement>("link", { name, hidden: true });
const dialog = () => screen.getAllByRole("dialog", { hidden: true }).at(-1)!;
const press = async (name: string, root: HTMLElement = document.body) => {
  await fireEvent.click(button(name, root));
  await settle();
};
/** The classes that give a button its level. */
const level = (element: Element) =>
  ["main", "careful", "halt", "gone"]
    .filter((name) => element.classList.contains(name))
    .join(" ") || "plain";
const levels = (names: string[], root?: HTMLElement) =>
  names.map((name) => level(button(name, root)));
const marked = (root: Element) =>
  [...root.querySelectorAll(".mark")].map((mark) => mark.getAttribute("data-level"));
/** The words of the band, as a screen reader hears them with the heading. */
const band = () => {
  const id = dialog().getAttribute("aria-describedby");
  return id === null ? null : document.getElementById(id)!.textContent;
};
/** Closes the dialog that a button opened, after looking at it. */
const cancel = () => press(en.matters.cancel, dialog());

describe("the level of a button", () => {
  it("is gone for deleting, resetting and a new session, in the dialog filled", async () => {
    open();
    expect(levels([en.roomActions.remove, en.deskReset.open])).toEqual(["gone", "gone"]);
    await press(en.roomActions.remove);
    expect([levels([en.roomActions.deleteGo, en.matters.cancel], dialog()), band()]).toEqual([
      ["main gone", "plain"],
      en.band.gone,
    ]);
    await cancel();

    await press(en.deskReset.open);
    expect([levels([en.deskReset.go, en.matters.cancel], dialog()), band()]).toEqual([
      ["main gone", "plain"],
      en.band.gone,
    ]);
    expect(new Set(marked(dialog()))).toEqual(
      new Set(["stopped", "fault", "attention", "turn", "work", "quiet"]),
    );
    // A reset that has ended: there is only a button to close, and the band stays.
    await press(en.deskReset.go, dialog());
    for (let at = 0; at < 20; at += 1) await settle();
    expect([levels([en.deskReset.close], dialog()), band()]).toEqual([["plain"], en.band.gone]);
  });

  it("is gone for an agent: deleting it and a session of its own", async () => {
    const fake = open("#/desk/r1/agent/pc.d");
    const removal = en.change.removeNamed("PC.D");
    expect(level(button(removal, dialog()))).toBe("gone");
    await press(removal, dialog());
    expect([levels([en.change.remove, en.matters.cancel], dialog()), band()]).toEqual([
      ["main gone", "plain"],
      en.band.gone,
    ]);
    await cancel();
    await goTo(fake, "#/desk/r1/agent/pc.a");
    await press(en.settings.title);
    for (const name of [en.settings.newSession, en.settings.clearSession]) {
      expect(level(button(name))).toBe("gone");
      await press(name);
      expect([levels([en.settings.start, en.matters.cancel], dialog()), band()]).toEqual([
        ["main gone", "plain"],
        en.band.gone,
      ]);
      await cancel();
    }
  });

  it("never takes the first focus to what carries a banded confirmation out", async () => {
    // A browser gives it to the element that asks for it, or else to the first one.
    const starts = () =>
      dialog().querySelector("[autofocus]") ??
      dialog().querySelector("button, input, select, textarea, a[href]")!;
    const opens = async (name: string) => {
      await press(name, document.body);
      expect([band(), starts().classList.contains("main")]).toEqual([expect.anything(), false]);
      // A confirmation with a band stays small.
      expect(dialog().classList.contains("compact")).toBe(true);
    };
    const fake = open();
    for (const name of [en.roomActions.remove, en.deskReset.open, en.matters.close]) {
      await opens(name);
      await cancel();
    }
    await goTo(fake, "#/desk/r1/agent/pc.a");
    await press(en.settings.title);
    for (const name of [en.settings.newSession, en.settings.clearSession, en.launch.stop]) {
      await opens(name);
      await cancel();
    }
    await goTo(fake, "#/desk/r1/agent/pc.d");
    await press(en.change.removeNamed("PC.D"), dialog());
    expect([band(), starts().classList.contains("main")]).toEqual([en.band.gone, false]);
    await cancel();
    await press(en.launch.restore, dialog());
    fake.push([
      "spawn_result",
      { host_id: "pc", agent_id: "pc.d", ok: false, reason: "already_running" },
    ]);
    await tick();
    await press(en.launch.end, dialog());
    expect([band(), starts().classList.contains("main")]).toEqual([en.band.halt, false]);
  });

  it("is careful with a square for what interrupts the work", async () => {
    const fake = open("#/desk/r1/agent/pc.a");
    await press(en.settings.title);
    expect(levels([en.agent.stop, en.launch.stop])).toEqual(["halt", "halt"]);
    await press(en.launch.stop);
    expect([levels([en.launch.stop, en.matters.cancel], dialog()), band()]).toEqual([
      ["main halt", "plain"],
      en.band.halt,
    ]);
    await cancel();
    // A process of one that is not connected, which the server says still runs.
    await goTo(fake, "#/desk/r1/agent/pc.d");
    await press(en.launch.restore, dialog());
    fake.push([
      "spawn_result",
      { host_id: "pc", agent_id: "pc.d", ok: false, reason: "already_running" },
    ]);
    await tick();
    expect(level(button(en.launch.end, dialog()))).toBe("halt");
    await press(en.launch.end, dialog());
    expect([levels([en.launch.end], dialog()), band()]).toEqual([["main halt"], en.band.halt]);
  });

  it("is careful with a diamond for closing a matter", async () => {
    open();
    expect(level(button(en.matters.close))).toBe("careful");
    await press(en.matters.close);
    expect([levels([en.matters.close, en.matters.cancel], dialog()), band()]).toEqual([
      ["main careful", "plain"],
      en.band.careful,
    ]);
  });

  it("is forward for answering, sending, saving and moving, and plain for the rest", async () => {
    const fake = open();
    // What opens a form is plain, what carries it out in the form is forward.
    for (const [opener, carry] of [
      [en.roomActions.rename, en.matters.save],
      [en.matters.edit, en.matters.save],
    ] as const) {
      expect(level(button(opener))).toBe("plain");
      await press(opener);
      expect(levels([carry, en.matters.cancel], dialog())).toEqual(["main", "plain"]);
      expect(band()).toBeNull();
      await cancel();
    }
    expect(levels([en.launch.open, en.copy.open])).toEqual(["plain", "plain"]);

    await goTo(fake, "#/desk/r1/agent/pc.a");
    expect(levels([en.composer.send, en.agent.close])).toEqual(["main", "plain"]);
    const move = button(en.settings.title);
    expect(level(move)).toBe("plain");
    await fireEvent.click(move);
    await fireEvent.change(screen.getByLabelText(en.settings.moveTo), { target: { value: "r2" } });
    expect(levels([en.settings.apply, en.matters.cancel], dialog())).toEqual(["main", "plain"]);
    expect(band()).toBeNull();
  });

  it("is plain for both decisions of a permission, and forward for an answer", async () => {
    open("#/");
    await press(en.waiting.look, document.querySelector("li")!);
    expect(levels([en.cards.allow, en.cards.deny, en.agent.close], dialog())).toEqual([
      "plain",
      "plain",
      "plain",
    ]);
    await press(en.agent.close, dialog());
    await press(en.waiting.answer);
    expect(levels([en.cards.answer, en.cards.decline, en.agent.close], dialog())).toEqual([
      "main",
      "plain",
      "plain",
    ]);
  });

  it("starts a request at its title, not at its first control or further down", async () => {
    // As a browser does: showing it goes to the first control and scrolls there.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
      Object.defineProperty(this, "scrollTop", { value: 500, writable: true });
      this.querySelector<HTMLElement>("input, textarea, button")?.focus();
    };
    open("#/");
    for (const [name, row] of [
      [en.waiting.look, document.querySelector("li")!],
      [en.waiting.answer, document.body],
    ] as const) {
      await press(name, row);
      expect(document.activeElement).toBe(
        within(dialog()).getByRole("heading", { level: 2, hidden: true }),
      );
      expect(dialog().scrollTop).toBe(0);
      await press(en.agent.close, dialog());
    }
  });

  it("is forward for a row that is stopped, plain for the other rows", () => {
    open("#/");
    const list = screen.getByRole("region", { name: /Waiting/, hidden: true });
    const rows = [...list.querySelectorAll("li")];
    const of = (row: Element) => [
      marked(row)[0],
      [...row.querySelectorAll(".btn")].map((element) => level(element)),
    ];
    const stopped = rows.filter((row) => row.classList.contains("stopped")).map(of);
    // Two permissions, a question, one that cannot be shown and one to be applied again.
    expect(stopped).toEqual([...Array(5)].map(() => ["stopped", ["main"]]));
    const others = rows.filter((row) => !row.classList.contains("stopped")).map(of);
    expect(others).toContainEqual(["attention", ["plain", "plain"]]);
    expect(others).toContainEqual(["fault", ["plain"]]);
  });

  it("is forward to get a code and to open the approval page", async () => {
    const fake = open("#/");
    cleanup();
    Object.assign(fake.session, { kind: "logged_out", ended: false, failure: null });
    render(Root, { app: fake.app });
    expect(level(button(en.login.start))).toBe("main");
    cleanup();
    Object.assign(fake.session, {
      kind: "waiting",
      userCode: "AB",
      link: "https://k.test",
      expiresAt: Date.now() + 60_000,
    });
    render(Root, { app: fake.app });
    expect([level(link(en.login.open)), level(button(en.login.cancel))]).toEqual(["main", "plain"]);
  });
});

describe("the level of a fact", () => {
  const seat = (id: string) =>
    link(en.agent.openTalk(id.toUpperCase()), document.querySelector(".far") as HTMLElement);

  it("is said on the seat: the state, the use of the context and the limit", () => {
    open();
    expect(
      Object.fromEntries(
        ["pc.p", "pc.q", "pc.e", "pc.u", "pc.n", "pc.f", "pc.s", "pc.a", "pc.i", "pc.d"].map(
          (id) => [id, marked(seat(id))],
        ),
      ),
    ).toEqual({
      "pc.p": ["stopped"],
      "pc.q": ["stopped"],
      "pc.e": ["fault"],
      "pc.u": ["attention"],
      "pc.n": ["turn"],
      "pc.f": ["turn"],
      "pc.s": ["work"],
      // Its context and its limit ask for attention.
      "pc.a": ["work", "attention", "attention"],
      "pc.i": ["quiet", "fault"],
      "pc.d": ["away"],
    });
    expect(seat("pc.p").classList.contains("waits")).toBe(true);
    expect(seat("pc.e").classList.contains("waits")).toBe(false);
  });

  it("keeps three facts of one agent apart on the seat, in the list and on the tile", async () => {
    const fake = open();
    // At work, the last turn failed, and the week is nearly used up.
    expect(marked(seat("pc.t"))).toEqual(["work", "attention"]);
    const rows = [...document.querySelectorAll(".waits li")].filter((row) =>
      row.textContent!.includes("PC.T"),
    );
    expect(rows.map((row) => marked(row))).toEqual([["fault"]]);
    await goTo(fake, "#/");
    // The tile shows the state of each face alone, and only if it asks for something.
    const faces = [
      ...screen
        .getByRole("link", { name: "Other", hidden: true })
        .closest("li")!
        .querySelectorAll(".face"),
    ];
    expect(faces.map((face) => marked(face)[0] ?? null).sort()).toEqual([
      "attention",
      "fault",
      null,
      "stopped",
    ]);
  });

  it("is said of the connection and of the login", async () => {
    const fake = open("#/");
    const bar = () => marked(document.querySelector("header .status")!);
    expect(bar()).toEqual([]);
    fake.link = { ...fake.link, phase: "connecting" };
    await tick();
    expect(bar()).toEqual(["work"]);
    fake.link = { ...fake.link, phase: "waiting" };
    await tick();
    expect(bar()).toEqual(["fault"]);
    cleanup();
    Object.assign(fake.session, { expiresAt: Date.now() + 1_000 });
    fake.link = { ...fake.link, phase: "live" };
    render(Root, { app: fake.app });
    expect(bar()).toEqual(["attention"]);
  });

  const count = (root: Element) => [
    root.querySelector('.mark[data-level="stopped"]')?.textContent!.trim() ?? null,
    root.querySelector("strong")!.textContent!.trim(),
  ];
  const bar = () => document.querySelector("header a.waits")!;
  const tile = (desk: string) =>
    screen.getByRole("link", { name: desk, hidden: true }).closest("li")!;

  it("says in two parts how many are stopped and how many wait, in the bar and on a tile", () => {
    open("#/");
    // Two permissions, a question, a request that cannot be shown and one to apply again
    // are stopped; a request for action and two errors wait too.
    expect(count(bar())).toEqual([en.waiting.stoppedCount(5), en.waiting.count(8)]);
    expect(count(tile("Team").querySelector(".counts")!)).toEqual([
      en.waiting.stoppedCount(4),
      en.waiting.count(7),
    ]);
  });

  it("says only how many wait while nothing is stopped", () => {
    open("#/", [
      ["rooms_snapshot", { rooms: [{ id: "r1", name: "Team" }], memberships: { "pc.n": "r1" } }],
      ["snapshot", { agents: { "pc.n": AGENTS["pc.n"] } }],
      [
        "action_marker_snapshot",
        { agents: { "pc.n": [{ id: "k1", reason: "call me", updated_at: at(2) }] }, requests: {} },
      ],
    ]);
    expect(count(bar())).toEqual([null, en.waiting.count(1)]);
    expect(count(tile("Team").querySelector(".counts")!)).toEqual([null, en.waiting.count(1)]);
  });

  it("is said in the head of a conversation", async () => {
    const fake = open("#/desk/r1/agent/pc.a");
    const head = () => marked(document.querySelector("dialog header")!);
    expect(head()).toContain("work");
    await goTo(fake, "#/desk/r1/agent/pc.d");
    expect(head()).toEqual(["away"]);
  });

  it("is said in the head of one that no list has, by what the list can tell", async () => {
    const gone: Events = [
      ...EVENTS,
      ["directory", { entries: { "pc.z": { persona: { id: "z", name: "Z" } } } }],
    ];
    const head = () => marked(document.querySelector("dialog header")!);
    open("#/desk/r1/agent/pc.z", gone);
    expect(head()).toEqual(["away"]);
    cleanup();
    const cut: Events = [...gone, ["snapshot", { agents: AGENTS, snapshot_incomplete: true }]];
    open("#/desk/r1/agent/pc.z", cut);
    expect(head()).toEqual(["attention"]);
  });
});

describe("a conversation", () => {
  it("has a fault for a failed turn and a message that was not taken, and level bars", async () => {
    const fake = open("#/desk/r1/agent/pc.t");
    const failed = [...document.querySelectorAll("dialog .failed")];
    expect(failed.map((entry) => marked(entry))).toEqual([["fault"], ["fault"]]);
    const bars = () =>
      [...document.querySelectorAll("dialog .bar")].map((bar) => bar.getAttribute("data-state"));
    expect(bars()).toEqual(["nearly"]);
    await goTo(fake, "#/desk/r1/agent/pc.i");
    expect(bars()).toEqual(["used"]);
  });
});

describe("a card", () => {
  const stopped = () => dialog().querySelector('header [data-level="stopped"]') !== null;
  const deny = () => button(en.cards.deny, dialog());
  /** The mark, and whether the answer can be given. */
  const state = () => [stopped(), !deny().disabled];

  /** The card of the first permission, whose answer ends as said. */
  async function card(outcome: Promise<Outcome>) {
    const fake = open("#/");
    fake.request.mockImplementation(() => outcome);
    await press(en.waiting.look, document.querySelector("li")!);
    expect(state()).toEqual([true, true]);
    return fake;
  }

  it("keeps the mark after an answer that may not have arrived", async () => {
    await card(Promise.resolve({ kind: "unconfirmed" }));
    await fireEvent.click(deny());
    await settle();
    expect(dialog().textContent).toContain(en.cards.unconfirmed);
    expect(state()).toEqual([true, true]);
  });

  it.each([
    ["is on its way", new Promise<Outcome>(() => {})],
    ["was passed on", Promise.resolve<Outcome>({ kind: "done", reply: {} })],
  ])("has no mark while the answer %s", async (_, outcome) => {
    await card(outcome);
    await fireEvent.click(deny());
    await settle();
    expect(state()).toEqual([false, false]);
  });

  it("has no mark without a connection", async () => {
    const fake = await card(Promise.resolve({ kind: "done", reply: {} }));
    fake.link = { ...fake.link, phase: "waiting" };
    await tick();
    expect(state()).toEqual([false, false]);
  });

  it.each([
    ["does not wait for any more", agent("pc.p", "idle")],
    ["asks in another way now", permission("pc.p", "p1", { input: { command: "rm" } })],
  ])("has no mark for a request that the agent %s", async (_, now) => {
    const fake = await card(Promise.resolve({ kind: "done", reply: {} }));
    fake.push(["snapshot", { agents: { ...AGENTS, "pc.p": now } }]);
    await tick();
    expect(state()).toEqual([false, false]);
  });
});

describe("a shape", () => {
  it("is not in the words of any button or mark", async () => {
    const fake = open("#/desk/r1/agent/pc.a");
    const words = () =>
      [...document.querySelectorAll(".btn, .mark, .band")]
        .filter((element) => !element.classList.contains("badge"))
        .map((element) => element.textContent!)
        .join(" ");
    expect(words()).not.toMatch(/[■▲◆○▶×–]/);
    await goTo(fake, "#/");
    expect(words()).not.toMatch(/[■▲◆○▶×–]/);
    for (const badge of document.querySelectorAll(".badge")) {
      expect(badge.getAttribute("aria-hidden")).toBe("true");
      expect(badge.textContent).toBe("");
    }
  });
});

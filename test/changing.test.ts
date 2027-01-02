import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { createRawSnippet, tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Changes, type Note } from "../src/changes.svelte";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome, Phase } from "../src/protocol/connection";
import { applyEvent, emptyLobby } from "../src/protocol/lobby";
import type { Json, LobbyState } from "../src/protocol/types";
import Dialog from "../src/ui/Dialog.svelte";
import Root from "../src/ui/Root.svelte";
import { permission, question, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";
import { changeMedia } from "./setup";

const t = en.change;
beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

const settle = () => new Promise((resolve) => setTimeout(resolve));
const DONE: Outcome = { kind: "done", reply: {} };
const LOST: Outcome = { kind: "unconfirmed" };
const no = (reason: string): Outcome => ({ kind: "refused", reason });

/** An answer that is given later. */
function held() {
  let give: (outcome: Outcome) => void = () => {};
  const answer = new Promise<Outcome>((resolve) => (give = resolve));
  return { answer: () => answer, give: async (outcome: Outcome) => (give(outcome), settle()) };
}

describe("a deletion that was asked for here", () => {
  const create = () => {
    const wait = held();
    const change = vi.fn((_: string, __: Json) => wait.answer());
    let link: { phase: Phase; lobby: LobbyState } = { phase: "live", lobby: emptyLobby() };
    const changes = new Changes(change, () => link);
    const set = (next: Partial<typeof link>) => {
      link = { ...link, ...next };
      changes.observe();
    };
    const gone = () =>
      set({ lobby: applyEvent(link.lobby, "agent_deleted", { agent_id: "a", version: "0" }) });
    return { changes, change, set, gone, give: wait.give };
  };
  const DELETED = [{ kind: "deleted", agentId: "a", name: "Ann" }];
  const kept = (reason: string | null) => [{ kind: "deletion", agentId: "a", name: "Ann", reason }];

  it("is sent once, and not again while it waits", async () => {
    const { changes, change, give } = create();
    void changes.delete("a", "Ann");
    expect([changes.canDelete("a"), changes.canDelete("b")]).toEqual([false, true]);
    void changes.delete("a", "Ann");
    expect(change.mock.calls).toEqual([["delete_agent", { agent_id: "a" }]]);
    await give(DONE);
    expect(changes.notes).toEqual(DELETED);
  });

  it("says what is known after each reply, and when it can be asked for again", async () => {
    for (const [outcome, reason, again] of [
      [no("forbidden"), "forbidden", true],
      [no("not_disconnected"), "not_disconnected", true],
      [no("unknown_agent"), "unknown_agent", false],
      [LOST, null, true],
    ] as const) {
      const { changes, give, set } = create();
      void changes.delete("a", "Ann");
      await give(outcome);
      expect(changes.notes).toEqual(kept(reason));
      expect(changes.canDelete("a")).toBe(again);
      set({ phase: "waiting" });
      expect(changes.canDelete("a")).toBe(false);
      // Only what a later connection lists is offered; whether it does is seen there.
      set({ phase: "live" });
      expect(changes.canDelete("a")).toBe(true);
    }
  });

  it("is a deletion whatever is replied, once the server said that it is gone", async () => {
    for (const outcome of [DONE, LOST, no("unknown_agent"), no("not_disconnected")]) {
      for (const early of [true, false]) {
        const { changes, give, gone } = create();
        void changes.delete("a", "Ann");
        if (early) gone();
        await give(outcome);
        if (!early) gone();
        expect(changes.notes).toEqual(DELETED);
        // It stays so on a later connection.
        changes.deleted("a", "a");
        expect(changes.notes).toEqual(DELETED);
      }
    }
  });

  it("takes the place of the note before it", async () => {
    const { changes, give } = create();
    changes.add({ kind: "deletion", agentId: "a", name: "Ann", reason: "forbidden" });
    changes.add({ kind: "deletion", agentId: "b", name: "Ben", reason: "forbidden" });
    void changes.delete("a", "Ann");
    expect(changes.notes).toMatchObject([{ agentId: "b" }]);
    await give(no("forbidden"));
    expect(changes.notes).toMatchObject([{ agentId: "b" }, { agentId: "a" }]);
  });

  it("says nothing after the login ended", async () => {
    const { changes, give } = create();
    void changes.delete("a", "Ann");
    changes.askToDelete({ agentId: "b", name: "Ben", toldOn: null });
    changes.end();
    await give(LOST);
    expect([changes.notes, changes.doomed]).toEqual([[], null]);
  });

  it("ends the notes about changes of the agent, also those that would come later", async () => {
    const about = (agentId: string): Note[] => [
      { kind: "setting", agentId, setting: "model" },
      { kind: "reset", agentId },
      { kind: "name", agentId, tried: "Eve" },
      { kind: "membership", agentId },
    ];
    const other: Note[] = [{ kind: "room" }, { kind: "membership", agentId: null }, ...about("b")];
    const { changes, gone, set, give } = create();
    for (const note of [...about("a"), ...other]) changes.add(note);
    gone();
    expect(changes.notes).toEqual(other);
    const [first] = about("a");
    const sending = changes.send("set_model", { agent_id: "a" }, first!);
    set({ phase: "waiting", lobby: emptyLobby() });
    await give(LOST);
    await sending;
    expect(changes.notes).toEqual(other);
  });
});

const persona = { id: "ao", name: "Ao", sprite_set: "ao" };
const agents = (rows: Record<string, Json> = {}, more: Json = {}): [string, unknown] => [
  "snapshot",
  {
    agents: {
      "pc.a": wire("pc.a"),
      "pc.off": wire("pc.off", { state: "disconnected" }),
      ...rows,
    },
    ...more,
  },
];
const rooms = (memberships: Json = {}, more: Json = {}): [string, unknown] => [
  "rooms_snapshot",
  {
    rooms: [
      { id: "lobby", name: null },
      { id: "r1", name: "Team" },
      { id: "r2", name: "Other" },
    ],
    memberships: { "pc.a": "r1", "pc.off": "r1", "pc.far": "r1", ...memberships },
    ...more,
  },
];
const NAMES = { "pc.a": "Ann", "pc.off": "Off", "pc.far": "Far" };
const names = (entries: Record<string, string> = NAMES, more: Json = {}): [string, unknown] => [
  "directory",
  {
    entries: Object.fromEntries(
      Object.entries(entries).map(([id, display_name]) => [id, { display_name, persona }]),
    ),
    ...more,
  },
];
const HOSTS: [string, unknown] = [
  "hosts",
  { hosts: { pc: { host_id: "pc", personas: [persona], cwd_allowlist: ["/w"], engines: [] } } },
];
const CUT = { directory_incomplete: true };
const EVENTS: Events = [agents(), rooms(), names(), HOSTS];
const GONE = (id: string): [string, unknown] => ["agent_deleted", { agent_id: id, version: "0" }];

function open(hash = "#/desk/r1", events = EVENTS, operator = true) {
  const fake = new FakeApp(hash, events, {});
  fake.operator = operator;
  const app = Object.assign(fake, { logOut: vi.fn(), retry: vi.fn() });
  render(Root, { app: app.app });
  return app;
}
const button = (name: string | RegExp, root: HTMLElement = document.body) =>
  within(root).getByRole<HTMLButtonElement>("button", { name });
const dialog = () => screen.getAllByRole("dialog").at(-1)!;
const sent = (fake: FakeApp, event: string) =>
  fake.request.mock.calls.filter(([name]) => name === event).map(([, payload]) => payload);

describe("presses across changes of controls", () => {
  function down(target: Element, time: number, options: PointerEventInit = {}) {
    const event = new PointerEvent("pointerdown", {
      isPrimary: true,
      pointerId: 1,
      pointerType: "touch",
      bubbles: true,
      ...options,
    });
    Object.defineProperty(event, "timeStamp", { value: time });
    target.dispatchEvent(event);
  }

  function click(target: Element, id = 1, detail = 1, pointerType = "touch") {
    return clickAt(target, undefined, { pointerId: id, pointerType, detail });
  }

  function clickAt(target: Element, time?: number, options: PointerEventInit = {}) {
    const event = new PointerEvent("click", {
      detail: 1,
      bubbles: true,
      cancelable: true,
      ...options,
    });
    if (time !== undefined) Object.defineProperty(event, "timeStamp", { value: time });
    return target.dispatchEvent(event);
  }

  it("waits for a fresh press on the confirmation, starting again after each early press", async () => {
    const fake = open("#/agent/pc.off");
    await fireEvent.click(button(en.settings.title));
    const remove = button(t.removeNamed("Off"), dialog());
    const clock = vi.spyOn(performance, "now").mockReturnValue(1000);
    try {
      down(remove, 980);
      expect(click(remove)).toBe(true);
      await tick();
    } finally {
      clock.mockRestore();
    }
    const confirm = button(t.remove, dialog());
    const hint = within(dialog()).getByRole("status");
    expect(hint.textContent).toBe("");
    for (const time of [1300, 1799, 2298]) {
      down(confirm, time);
      expect(click(confirm)).toBe(false);
      await tick();
      expect(hint.textContent).toBe(en.waitToConfirm);
      expect(sent(fake, "delete_agent")).toEqual([]);
    }
    down(confirm, 2798);
    expect(click(confirm, 1, 2)).toBe(true);
    expect(sent(fake, "delete_agent")).toEqual([{ agent_id: "pc.off" }]);
  });

  it("clears the hint when the action becomes unavailable", async () => {
    const fake = open();
    await fireEvent.click(button(t.removeNamed("Off")));
    const confirm = button(t.remove, dialog());
    const hint = within(dialog()).getByRole("status");
    const early = async (time: number, expected: string) => {
      down(confirm, time);
      expect(click(confirm)).toBe(false);
      await tick();
      expect(hint.textContent).toBe(expected);
    };
    await early(10, en.waitToConfirm);
    fake.link = { ...fake.link, phase: "waiting", staleSince: 1 };
    await settle();
    expect(confirm.disabled).toBe(true);
    expect(hint.textContent).toBe("");
    await early(20, "");
    fake.link = { ...fake.link, phase: "live", staleSince: null };
    await tick();
    expect(confirm.disabled).toBe(false);
    expect(hint.textContent).toBe("");
    await early(30, en.waitToConfirm);
    expect(click(confirm, -1, 0)).toBe(true);
    await tick();
    expect(hint.isConnected).toBe(false);
    expect(sent(fake, "delete_agent")).toEqual([{ agent_id: "pc.off" }]);
  });

  it.each(["reopens", "gains a warning band"])(
    "starts the wait again when the same dialog %s",
    async (change) => {
      open();
      const reopens = change === "reopens";
      const clock = vi.spyOn(performance, "now").mockReturnValue(1000);
      try {
        const { rerender } = render(Dialog, {
          title: "Confirm",
          busy: reopens,
          band: reopens ? "gone" : null,
          onclose: vi.fn(),
          children: createRawSnippet(() => ({
            render: () => '<div class="actions"><button class="main">Delete</button></div>',
          })),
        });
        const modal = dialog() as HTMLDialogElement;
        const confirm = button("Delete", modal);
        expect(modal.classList.contains("banded")).toBe(reopens);
        clock.mockReturnValue(2000);
        if (reopens) {
          modal.open = false;
          await fireEvent(modal, new Event("close"));
          expect(modal.open).toBe(true);
          await rerender({ busy: false });
        } else {
          await rerender({ band: "gone" });
        }
        expect(dialog()).toBe(modal);
        expect(button("Delete", modal)).toBe(confirm);
        down(confirm, 2499);
        expect(click(confirm)).toBe(false);
        await tick();
        const hint = within(modal).getByRole("status");
        expect(hint.textContent).toBe(en.waitToConfirm);
        down(confirm, 2999);
        expect(click(confirm)).toBe(true);
        await tick();
        expect(hint.textContent).toBe("");
      } finally {
        clock.mockRestore();
      }
    },
  );

  it("keeps a touch apart from the key that opened the confirmation over it", async () => {
    const fake = open("#/agent/pc.off");
    await fireEvent.click(button(en.settings.title));
    const remove = button(t.removeNamed("Off"), dialog());
    down(remove, 10);
    expect(click(remove, -1, 0)).toBe(true);
    await tick();
    const confirm = button(t.remove, dialog());
    expect(click(confirm)).toBe(false);
    await tick();
    expect(within(dialog()).getByRole("status").textContent).toBe("");
    expect(sent(fake, "delete_agent")).toEqual([]);
    down(dialog(), 20);
    expect(click(confirm, -1, 0)).toBe(true);
    expect(sent(fake, "delete_agent")).toEqual([{ agent_id: "pc.off" }]);
  });

  const inside = { clientX: 10, clientY: 20 };
  function place(element: Element) {
    vi.spyOn(element, "getBoundingClientRect").mockReturnValue(new DOMRect(10, 20, 40, 30));
  }

  it("counts even early presses on End and waits for a 500 ms gap", async () => {
    const fake = open("#/agent/pc.a");
    await fireEvent.click(button(en.settings.title));
    const settings = dialog();
    await fireEvent.click(button(en.launch.stop, settings));
    const end = button(en.launch.stop, dialog());
    place(end);
    for (const time of [1, 201]) {
      down(end, time, inside);
      expect(clickAt(end, time)).toBe(false);
    }
    fake.push(["envelope", wire("pc.a", { state: "disconnected" })]);
    await tick();
    const cancel = button(en.matters.cancel, settings);
    for (const time of [401, 900]) {
      down(cancel, time, inside);
      down(cancel, time, { isPrimary: false, pointerId: 2 });
      expect(clickAt(cancel, time, { pointerId: 9, pointerType: "mouse" })).toBe(false);
    }
    down(cancel, 1400, inside);
    expect(click(cancel)).toBe(true);
    await tick();
    expect(settings.isConnected).toBe(false);
    expect(sent(fake, "stop")).toEqual([]);
  });

  it.each(
    [en.matters.cancel, t.remove].flatMap((from) =>
      [en.matters.cancel, en.agent.close, en.settings.apply].map((label) => ({ from, label })),
    ),
  )(
    "does not pass $from from a disappearing confirmation to $label in Settings",
    async ({ from, label }) => {
      const fake = open("#/agent/pc.off");
      fake.request.mockResolvedValue({
        kind: "done",
        reply: { member_count: 1, closing_count: 0 },
      });
      await fireEvent.click(button(en.settings.title));
      const settings = dialog();
      const move = within(settings).getByLabelText<HTMLSelectElement>(en.settings.moveTo);
      await fireEvent.change(move, { target: { value: "r2" } });
      await fireEvent.click(button(t.removeNamed("Off"), settings));
      down(button(from, dialog()), 1000);
      fake.push(["envelope", wire("pc.off")]);
      await tick();
      expect(dialog()).toBe(settings);
      const target = button(label, settings);
      expect(target.disabled).toBe(false);
      expect(click(target)).toBe(false);
      await tick();
      expect(dialog()).toBe(settings);
      expect(move.value).toBe("r2");
      expect(sent(fake, "move_agent")).toEqual([]);
      expect(sent(fake, "delete_agent")).toEqual([]);
    },
  );

  it("limits only the first click from Restore without a seat, including a held press", () => {
    const fake = open();
    const restore = button(en.launch.restoreNamed("Far"));
    const remove = button(t.removeNamed("Far"));
    down(restore, 1000);
    expect(click(screen.getByRole("link", { name: "Far" }))).toBe(false);
    down(restore, 2000);
    expect(click(restore)).toBe(true);
    expect(sent(fake, "restore")).toEqual([{ agent_id: "pc.far" }]);
    expect(click(remove)).toBe(true);
  });

  it("keeps the first Restore when another Restore takes its place", () => {
    const fake = open("#/desk/r1", [
      agents(),
      rooms({ "pc.b": "r1" }),
      names({ ...NAMES, "pc.b": "Bob" }),
      HOSTS,
    ]);
    const first = button(en.launch.restoreNamed("Far"));
    const next = button(en.launch.restoreNamed("Bob"));
    place(first);
    place(next);
    down(first, 1000, inside);
    expect(clickAt(first, 1000)).toBe(true);
    for (const time of [1160, 1320, 1480, 1640]) {
      down(next, time, inside);
      expect(clickAt(next, time)).toBe(false);
    }
    expect(sent(fake, "restore")).toEqual([{ agent_id: "pc.far" }]);
  });

  it("counts presses on disabled Apply until the move preview arrives", async () => {
    const fake = open("#/agent/pc.a");
    await fireEvent.click(button(en.settings.title));
    const settings = dialog();
    const preview = held();
    fake.request.mockImplementationOnce(preview.answer);
    const move = within(settings).getByLabelText(en.settings.moveTo);
    await fireEvent.change(move, { target: { value: "r2" } });
    await fireEvent.click(button(en.launch.stop, settings));
    const end = button(en.launch.stop, dialog());
    place(end);
    down(end, 1, inside);
    expect(clickAt(end, 1)).toBe(false);
    fake.push(["envelope", wire("pc.a", { state: "disconnected" })]);
    await tick();
    const apply = button(en.settings.apply, settings);
    expect(apply.disabled).toBe(true);
    for (const time of [161, 321, 481]) down(apply, time, inside);
    await preview.give({ kind: "done", reply: { member_count: 1, closing_count: 0 } });
    expect(apply.disabled).toBe(false);
    down(apply, 641, inside);
    expect(clickAt(apply, 641)).toBe(false);
    expect(sent(fake, "move_agent")).toEqual([]);
    down(apply, 1141, inside);
    expect(clickAt(apply, 1141)).toBe(true);
    await settle();
    expect(sent(fake, "move_agent")).toHaveLength(1);
  });

  it("counts from the click after a long hold and allows a modified link", () => {
    open();
    const restore = button(en.launch.restoreNamed("Far"));
    const link = screen.getByRole("link", { name: "Far" });
    place(restore);
    down(restore, 1000, inside);
    expect(clickAt(restore, 1420)).toBe(true);
    down(link, 1530, inside);
    expect(clickAt(link, 1530)).toBe(false);
    down(link, 1600, inside);
    expect(clickAt(link, 1600, { ctrlKey: true })).toBe(true);
  });

  it("forgets a press released outside when the next primary press begins", () => {
    open();
    const restore = button(en.launch.restoreNamed("Far"));
    const link = screen.getByRole("link", { name: "Far" });
    place(restore);
    down(restore, 1000, inside);
    document.body.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, isPrimary: true }));
    down(link, 1100);
    expect(clickAt(link, 1100)).toBe(true);
  });

  it("forgets only the cancelled primary click and keeps the interval", () => {
    open();
    const restore = button(en.launch.restoreNamed("Far"));
    const link = screen.getByRole("link", { name: "Far" });
    place(restore);
    for (const isPrimary of [false, true]) {
      const time = isPrimary ? 1100 : 1000;
      down(restore, time, inside);
      restore.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, isPrimary }));
      expect(clickAt(link, time + 50)).toBe(isPrimary);
    }
    down(link, 1200, inside);
    expect(clickAt(link, 1200)).toBe(false);
  });

  it.each([
    [50, 20],
    [10, 19],
    [10, 50],
  ])("ends the Restore check on empty space at %i, %i", (clientX, clientY) => {
    open();
    const restore = button(en.launch.restoreNamed("Far"));
    const remove = button(t.removeNamed("Far"));
    place(restore);
    down(restore, 1000, inside);
    expect(clickAt(restore, 1000)).toBe(true);
    down(restore, 1100, inside);
    expect(clickAt(restore, 1100)).toBe(true);
    down(remove, 1200, inside);
    expect(clickAt(remove, 1200)).toBe(false);
    down(document.body, 1300, { clientX, clientY });
    down(remove, 1400, inside);
    expect(click(remove)).toBe(true);
  });

  it("keeps Settings open for a second press starting just after End", async () => {
    const fake = open("#/agent/pc.a");
    await fireEvent.click(button(en.settings.title));
    const settings = dialog() as HTMLDialogElement;
    const close = vi.fn();
    settings.close = close;
    const end = button(en.launch.stop, settings);
    down(end, 1000);
    click(end);
    await tick();
    expect(dialog()).not.toBe(settings);
    fake.push(["envelope", wire("pc.a", { state: "disconnected" })]);
    await tick();
    expect(dialog()).toBe(settings);
    // In jsdom the dialog's bounds are all zero.
    const beside = (time: number) => {
      down(settings, time, { clientX: 20 });
      settings.dispatchEvent(new MouseEvent("click", { clientX: 20, bubbles: true }));
    };
    beside(1200);
    beside(1499);
    expect(close).not.toHaveBeenCalled();
    beside(1500);
    expect(close).toHaveBeenCalledOnce();
    expect(sent(fake, "stop")).toEqual([]);
  });

  it("does not extend the gap to a new Settings or a press on another control", async () => {
    open("#/agent/pc.a");
    await fireEvent.click(button(en.settings.title));
    down(button(en.launch.stop, dialog()), 1000);
    await fireEvent(dialog(), new Event("close"));
    await fireEvent.click(button(en.settings.title));
    const settings = dialog() as HTMLDialogElement;
    settings.close = vi.fn();
    down(button(en.agent.close, settings), 1100);
    down(settings, 1200, { clientX: 20 });
    settings.dispatchEvent(new MouseEvent("click", { clientX: 20, bubbles: true }));
    expect(settings.close).toHaveBeenCalledOnce();
  });

  it("does not pass a press from End or the space beside it to Restore", async () => {
    const fake = open("#/agent/pc.a");
    await fireEvent.click(button(en.settings.title));
    const settings = dialog();
    down(button(en.launch.stop, settings), 10);
    fake.push(["envelope", wire("pc.a", { state: "disconnected" })]);
    await tick();
    const restore = button(en.launch.restoreNamed("Ann"), settings);
    down(restore, 20, { pointerId: 2, isPrimary: false });
    expect(click(button(t.removeNamed("Ann"), settings), 2)).toBe(true);
    await tick();
    await fireEvent.click(button(en.matters.cancel, dialog()));
    // Some browsers report a touch click as a mouse with a different id.
    expect(click(restore, 9, 1, "mouse")).toBe(false);
    down(settings, 30);
    expect(click(restore)).toBe(false);
    down(restore, 35, { pointerId: 3, pointerType: "mouse", button: 2 });
    expect(click(restore)).toBe(false);
    expect(sent(fake, "restore")).toEqual([]);
    down(restore, 40);
    expect(click(restore)).toBe(true);
    expect(sent(fake, "restore")).toEqual([{ agent_id: "pc.a" }]);
  });

  it("does not hand a press on Restore to the interrupt button on reconnection", async () => {
    const fake = open("#/agent/pc.off");
    down(button(en.launch.restore, dialog()), 10);
    fake.push(["envelope", wire("pc.off", { state: "thinking" })]);
    await tick();
    const stop = button(en.agent.stop, dialog());
    expect(click(stop)).toBe(false);
    expect(sent(fake, "interrupt")).toEqual([]);
    down(stop, 20);
    expect(click(stop)).toBe(true);
    expect(sent(fake, "interrupt")).toEqual([{ agent_id: "pc.off" }]);
  });

  it("keeps the press that opened Delete until another press or a mismatch", async () => {
    const fake = open("#/agent/pc.off");
    await fireEvent.click(button(en.settings.title));
    const remove = button(t.removeNamed("Off"), dialog());
    down(remove, 10);
    expect(click(remove)).toBe(true);
    await tick();
    expect(click(button(t.remove, dialog()))).toBe(false);
    expect(sent(fake, "delete_agent")).toEqual([]);
  });

  it("allows an unpaired click and drops just one mismatched MouseEvent", async () => {
    const fake = open("#/agent/pc.off");
    await fireEvent.click(button(en.settings.title));
    const remove = button(t.removeNamed("Off"), dialog());
    const legacy = (target: Element) =>
      target.dispatchEvent(new MouseEvent("click", { detail: 1, bubbles: true, cancelable: true }));
    down(dialog(), 40);
    expect(legacy(remove)).toBe(true);
    await tick();
    expect(within(dialog()).getByRole("heading", { name: t.removeHeading("Off") })).toBeTruthy();
    const confirm = button(t.remove, dialog());
    expect(legacy(confirm)).toBe(false);
    expect(sent(fake, "delete_agent")).toEqual([]);
    expect(legacy(confirm)).toBe(true);
    expect(sent(fake, "delete_agent")).toEqual([{ agent_id: "pc.off" }]);
  });

  it("does not clear the next mark when a row disappears under a finger", async () => {
    const fake = open();
    fake.link = { ...fake.link, capabilities: { action_marker: "v1", action_marker_clear: "v1" } };
    const marks = (...ids: string[]) => {
      const rows = ids.map((id) => ({ id, reason: id, updated_at: "2026-01-01T00:00:00Z" }));
      fake.push(["action_marker_snapshot", { agents: { "pc.a": rows }, requests: {} }]);
    };
    marks("first", "second");
    await tick();
    const [first, second] = screen.getAllByRole("button", { name: en.waiting.clear });
    down(first!, 10);
    marks("second");
    await tick();
    expect(button(en.waiting.clear)).toBe(second);
    expect(click(second!)).toBe(false);
    expect(sent(fake, "clear_action_marker")).toEqual([]);
    down(second!, 20);
    expect(click(second!)).toBe(true);
    expect(sent(fake, "clear_action_marker")).toEqual([{ agent_id: "pc.a", id: "second" }]);
  });

  it("does not send a draft when the composer replaces Delete under a finger", async () => {
    const fake = open("#/agent/pc.a");
    await fireEvent.input(within(dialog()).getByRole("textbox"), { target: { value: "draft" } });
    fake.push(["envelope", wire("pc.a", { state: "disconnected" })]);
    await tick();
    down(button(t.removeNamed("Ann"), dialog()), 10);
    fake.push(["envelope", wire("pc.a")]);
    await tick();
    const send = button(en.composer.send, dialog());
    expect(send.disabled).toBe(false);
    expect(click(send)).toBe(false);
    expect(sent(fake, "instruction")).toEqual([]);
    down(send, 20);
    expect(click(send)).toBe(true);
    expect(sent(fake, "instruction")).toEqual([{ agent_id: "pc.a", text: "draft" }]);
  });

  it.each([
    [permission, en.waiting.answerPermission, en.cards.allow, en.cards.deny],
    [question, en.waiting.answerQuestion, en.cards.answer, en.cards.decline],
  ] as const)(
    "keeps a press off both decisions on a card (%#)",
    async (request, label, yes, no) => {
      const first = request("pc.a", "first");
      const fake = open("#/agent/pc.a", [agents({ "pc.a": first }), rooms(), names(), HOSTS]);
      await fireEvent.click(button(`${label}, ${en.waiting.stopped}`, dialog()));
      const card = dialog();
      if (request === question) {
        await fireEvent.input(within(card).getByRole("textbox"), { target: { value: "answer" } });
      }
      const accept = button(yes, card);
      const decline = button(no, card);
      for (const [from, to] of [
        [accept, decline],
        [decline, accept],
      ] as const) {
        expect(to.disabled).toBe(false);
        down(from, 10);
        expect(click(to)).toBe(false);
      }
      down(accept, 20);
      fake.push(["envelope", request("pc.a", "second")]);
      await tick();
      expect(dialog()).toBe(card);
      expect(button(yes, card)).toBe(accept);
      expect(accept.disabled).toBe(true);
      expect(decline.disabled).toBe(true);
      click(accept);
      expect(fake.request).not.toHaveBeenCalled();
    },
  );
});

describe("deleting an agent", () => {
  const heading = () => screen.queryByRole("heading", { name: t.removeHeading("Off") });

  it("changes End to Restore and Delete on disconnection and keeps the draft", async () => {
    const fake = open("#/agent/pc.a");
    await fireEvent.click(button(en.settings.title));
    const settings = dialog();
    const move = within(settings).getByLabelText<HTMLSelectElement>(en.settings.moveTo);
    await fireEvent.change(move, { target: { value: "r2" } });
    const end = button(en.launch.stop, settings);
    await fireEvent.click(end);
    await fireEvent.click(button(en.launch.stop, dialog()));
    await settle();
    expect(sent(fake, "stop")).toEqual([{ host_id: "pc", agent_id: "pc.a" }]);
    expect(end.isConnected).toBe(true);
    end.focus();
    fake.push(["envelope", wire("pc.a", { state: "disconnected" })]);
    await settle();
    expect(document.activeElement).toBe(within(settings).getByRole("heading", { level: 2 }));
    const restore = button(en.launch.restoreNamed("Ann"), settings);
    const remove = button(t.removeNamed("Ann"), settings);
    expect(restore.compareDocumentPosition(remove)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    remove.focus();
    await fireEvent.click(remove);
    await fireEvent.click(button(en.matters.cancel, dialog()));
    await settle();
    expect(document.activeElement).toBe(remove);
    await fireEvent.click(remove);
    fake.push(["envelope", wire("pc.a")]);
    await settle();
    expect(dialog()).toBe(settings);
    expect(document.activeElement).toBe(within(settings).getByRole("heading", { level: 2 }));
    expect(move.value).toBe("r2");
    expect(sent(fake, "move_agent")).toEqual([]);
    expect(sent(fake, "delete_agent")).toEqual([]);
  });

  it("does not offer either action for an unknown connection or an unlisted id", async () => {
    const fake = open("#/agent/pc.far", [agents({}, { snapshot_incomplete: true }), names()]);
    await fireEvent.click(button(en.settings.title));
    const actions = () => within(dialog()).queryByRole("button", { name: /Restore|Delete/ });
    expect(actions()).toBeNull();
    fake.push(agents());
    await tick();
    expect(button(t.removeNamed("Far"), dialog())).toBeTruthy();
    fake.push(names({}));
    await tick();
    expect(actions()).toBeNull();
  });

  it("keeps the draft and the deletion result in Settings until the agent goes", async () => {
    for (const [outcome, message, blocked] of [
      [no("forbidden"), t.notRemoved("Off", en.reasons.forbidden!), false],
      [no("unknown_agent"), t.notThere("Off"), true],
      [LOST, t.partly("Off"), false],
    ] as const) {
      const fake = open("#/agent/pc.off");
      await fireEvent.click(button(en.settings.title));
      const settings = dialog();
      const move = within(settings).getByLabelText<HTMLSelectElement>(en.settings.moveTo);
      await fireEvent.change(move, { target: { value: "r2" } });
      const remove = button(t.removeNamed("Off"), settings);
      await fireEvent.click(remove);
      expect(heading()).toBeTruthy();
      expect(sent(fake, "delete_agent")).toEqual([]);
      const wait = held();
      fake.request.mockImplementationOnce(wait.answer);
      await fireEvent.click(button(t.remove, dialog()));
      expect(remove.disabled).toBe(true);
      remove.click();
      await wait.give(outcome);
      expect(dialog()).toBe(settings);
      expect(within(settings).getByText(message)).toBeTruthy();
      expect(remove.disabled).toBe(blocked);
      expect(move.value).toBe("r2");
      fake.push(GONE("pc.off"));
      await settle();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(sent(fake, "delete_agent")).toEqual([{ agent_id: "pc.off" }]);
      expect(sent(fake, "move_agent")).toEqual([]);
      cleanup();
    }
  });

  it("asks first and says what goes and what stays, then sends once", async () => {
    const fake = open();
    await fireEvent.click(button(t.removeNamed("Off")));
    for (const text of ["pc.off", t.removeGone, t.removeStays, t.removeProcess]) {
      expect(within(dialog()).getByText(text)).toBeTruthy();
    }
    expect(sent(fake, "delete_agent")).toEqual([]);
    await fireEvent.click(button(t.remove, dialog()));
    await settle();
    expect(sent(fake, "delete_agent")).toEqual([{ agent_id: "pc.off" }]);
    expect(heading()).toBeNull();
    expect(screen.getByText(t.removed("Off"))).toBeTruthy();
  });

  it("is offered only for one that is there and known not to be connected", async () => {
    const fake = open();
    const offered = () =>
      ["Ann", "Off", "Far"].map(
        (name) => screen.queryByRole("button", { name: t.removeNamed(name) }) !== null,
      );
    expect(offered()).toEqual([false, true, true]);
    // Whether that one is connected is left open by a cut list.
    fake.push(agents({}, { snapshot_incomplete: true }));
    await tick();
    expect(offered()).toEqual([false, true, false]);
    cleanup();
    open("#/desk/r1", EVENTS, false);
    expect(offered()).toEqual([false, false, false]);
  });

  it("closes the question when something about the agent changed, and sends nothing", async () => {
    const back = agents({ "pc.off": wire("pc.off") });
    const changes: Events[] = [
      [back],
      [rooms({ "pc.off": "r2" })],
      [names({ ...NAMES, "pc.off": "Other" })],
      [GONE("pc.off")],
    ];
    for (const change of changes) {
      const fake = open();
      await fireEvent.click(button(t.removeNamed("Off")));
      const go = button(t.remove, dialog());
      fake.push(...change);
      go.click();
      await settle();
      expect(sent(fake, "delete_agent")).toEqual([]);
      expect(document.querySelector("dialog")).toBeNull();
      const isDeleted = change[0]![0] === "agent_deleted";
      expect(screen.getByText(isDeleted ? t.removed("Off") : t.over("Off"))).toBeTruthy();
      cleanup();
    }
  });

  it("keeps the question while the lists do not tell, and without the host", async () => {
    const fake = open();
    await fireEvent.click(button(t.removeNamed("Off")));
    fake.push(["hosts", { hosts: {} }]);
    await tick();
    expect(button(t.remove, dialog()).disabled).toBe(false);
    fake.reconnected([["snapshot", { agents: {}, snapshot_incomplete: true }]]);
    await tick();
    expect(button(t.remove, dialog()).disabled).toBe(true);
    // Neither the desk nor its name is needed for it.
    fake.push(agents());
    await tick();
    expect(button(t.remove, dialog()).disabled).toBe(false);
    fake.push(rooms(), names());
    await tick();
    await fireEvent.click(button(t.remove, dialog()));
    expect(sent(fake, "delete_agent")).toHaveLength(1);
  });

  it("goes on with what it learns, and closes when that changes", async () => {
    // Without the rooms, so that its desk is not known when the question comes.
    const fake = open("#/agent/pc.off", [agents(), names()]);
    await fireEvent.click(button(t.removeNamed("Off"), dialog()));
    fake.push(rooms());
    await tick();
    expect(heading()).toBeTruthy();
    fake.push(rooms({ "pc.off": "r2" }));
    await tick();
    expect(heading()).toBeNull();
    expect(fake.changes.notes).toMatchObject([{ kind: "deletion", reason: "changed" }]);
  });

  it("sends nothing after the person thought better of it", async () => {
    const fake = open("#/desk/r1/agent/pc.off");
    await fireEvent.click(button(t.removeNamed("Off"), dialog()));
    await fireEvent.click(button(en.matters.cancel, dialog()));
    expect(heading()).toBeNull();
    expect([fake.changes.notes, sent(fake, "delete_agent")]).toEqual([[], []]);
  });

  it("says why it was not deleted, or that this is not known", async () => {
    for (const [outcome, text] of [
      [no("forbidden"), t.notRemoved("Off", en.reasons.forbidden!)],
      [no("not_disconnected"), t.wasConnected("Off")],
      [no("unknown_agent"), t.notThere("Off")],
      [LOST, t.partly("Off")],
    ] as const) {
      const fake = open();
      fake.request.mockResolvedValue(outcome);
      await fireEvent.click(button(t.removeNamed("Off")));
      await fireEvent.click(button(t.remove, dialog()));
      await settle();
      expect(screen.getByText(text)).toBeTruthy();
      const blocked = outcome.kind === "refused" && outcome.reason === "unknown_agent";
      expect(button(t.removeNamed("Off")).disabled).toBe(blocked);
      cleanup();
    }
  });

  it("leads away from the page of one that is deleted, whoever did it", async () => {
    const fake = open("#/desk/r1/agent/pc.a");
    expect(fake.router.closeAgent).not.toHaveBeenCalled();
    // The form for a new name is open, and the address changes only later.
    await fireEvent.click(button(t.renameNamed("Ann")));
    fake.push(GONE("pc.a"));
    await tick();
    expect(document.querySelector("dialog")).toBeNull();
    expect(fake.changes.rename("pc.a", "Eve")).toBeNull();
    expect(sent(fake, "rename_agent")).toEqual([]);
    fake.push(names({}));
    await tick();
    expect(fake.router.closeAgent).toHaveBeenCalledTimes(1);
    expect(fake.changes.notes).toEqual([{ kind: "deleted", agentId: "pc.a", name: "Ann" }]);
  });

  it("is offered again after a lost reply when the next connection lists it", async () => {
    const fake = open();
    fake.request.mockResolvedValue(LOST);
    // Like the connection itself, which is given up at once.
    fake.reconnect.mockImplementation(
      () => (fake.link = { ...fake.link, phase: "waiting", staleSince: 1 }),
    );
    await fireEvent.click(button(t.removeNamed("Off")));
    await fireEvent.click(button(t.remove, dialog()));
    await settle();
    const offer = () =>
      screen.queryByRole<HTMLButtonElement>("button", { name: t.removeNamed("Off") });
    expect(offer()!.disabled).toBe(true);
    const others = agents({ "pc.off": undefined! });
    const rest = { "pc.a": "Ann", "pc.far": "Far" };
    for (const [events, isOffered] of [
      [[["snapshot", { agents: {} }]], false],
      [[others, rooms(), names(rest, CUT)], false],
      [[others, rooms(), names(rest)], false],
      [[others, rooms(), names()], true],
    ] as [Events, boolean][]) {
      fake.reconnected(events);
      await tick();
      expect([offer() !== null, offer()?.disabled ?? false]).toEqual([isOffered, false]);
    }
  });

  describe("next to a start that failed, before any list has the agent", () => {
    async function failed() {
      const fake = open();
      fake.request.mockResolvedValue({
        kind: "done",
        reply: { agent_id: "pc.new", room_id: "r1" },
      });
      const draft = { host: "pc", persona: "ao", name: "New", directory: "/w", room: "r1" };
      const rest = { engine: "x", model: "", effort: "", prompt: "" };
      const open_ = { mode: null, sandbox: null, network: null, approval: null };
      await fake.launches.start({ ...draft, ...rest, ...open_ });
      const report = { agent_id: "pc.new", ok: false, reason: "error" };
      fake.push(["spawn_result", report]);
      await tick();
      fake.request.mockResolvedValue(DONE);
      await fireEvent.click(button(t.removeNamed("New")));
      return fake;
    }
    const go = () => button(t.remove, dialog());
    const listed = (name: string) => [agents(), rooms(), names({ ...NAMES, "pc.new": name })];

    it("is offered with its name and its id", async () => {
      const fake = await failed();
      expect(within(dialog()).getByRole("heading", { name: t.removeHeading("New") })).toBeTruthy();
      expect(within(dialog()).getByText("pc.new")).toBeTruthy();
      await fireEvent.click(go());
      expect(sent(fake, "delete_agent")).toEqual([{ agent_id: "pc.new" }]);
    });

    it("has the name of the list, also if that is the id", async () => {
      const fake = await failed();
      await fireEvent.click(button(en.matters.cancel, dialog()));
      fake.push(names({ ...NAMES, "pc.new": "pc.new" }));
      await tick();
      await fireEvent.click(button(t.removeNamed("pc.new")));
      expect(
        within(dialog()).getByRole("heading", { name: t.removeHeading("pc.new") }),
      ).toBeTruthy();
      fake.push(names({ ...NAMES, "pc.new": "New" }));
      await tick();
      expect(screen.getByText(t.over("pc.new"))).toBeTruthy();
    });

    it("waits for the lists of the next connection", async () => {
      const fake = await failed();
      const [seats] = EVENTS;
      fake.reconnected([seats!]);
      await tick();
      expect(go().disabled).toBe(true);
      fake.reconnected(listed("New"));
      await tick();
      expect(go().disabled).toBe(false);
      await fireEvent.click(go());
      expect(sent(fake, "delete_agent")).toHaveLength(1);
    });

    it("closes when somebody else deletes it", async () => {
      const fake = await failed();
      fake.push(GONE("pc.new"));
      await tick();
      expect(document.querySelector("dialog")).toBeNull();
      expect(screen.getByText(t.removed("New"))).toBeTruthy();
    });

    it("closes when the lists have another name for it, or do not have it", async () => {
      for (const events of [listed("Other"), EVENTS]) {
        const fake = await failed();
        fake.reconnected(events);
        await tick();
        expect(document.querySelector("dialog")).toBeNull();
        expect(screen.getByText(t.over("New"))).toBeTruthy();
        expect(sent(fake, "delete_agent")).toEqual([]);
        cleanup();
      }
    });
  });
});

describe("renaming an agent", () => {
  const field = () => within(dialog()).getByLabelText<HTMLInputElement>(en.roomActions.nameLabel);
  const type = (value: string) => fireEvent.input(field(), { target: { value } });
  const save = () => button(en.matters.save, dialog());
  async function begin(events = EVENTS, id = "pc.a", name = "Ann") {
    const fake = open(`#/desk/r1/agent/${id}`, events);
    await fireEvent.click(button(t.renameNamed(name)));
    return fake;
  }

  it.each([true, false])("keeps a name draft across a resize from narrow=%s", async (narrow) => {
    try {
      if (narrow) changeMedia("max-width: 640px");
      const fake = open("#/agent/pc.a");
      if (narrow) await fireEvent.click(button(en.settings.title));
      await fireEvent.click(button(t.renameNamed("Ann")));
      await type("Eve");
      const input = field();
      input.focus();
      input.setSelectionRange(1, 2);
      changeMedia(...(narrow ? [] : ["max-width: 640px"]));
      await tick();
      expect(field()).toBe(input);
      expect(document.activeElement).toBe(input);
      expect([input.selectionStart, input.selectionEnd]).toEqual([1, 2]);
      await fireEvent.click(save());
      await settle();
      expect(sent(fake, "rename_agent")).toEqual([{ agent_id: "pc.a", display_name: "Eve" }]);
    } finally {
      changeMedia();
    }
  });

  it("returns focus to Rename after crossing the width boundary twice", async () => {
    open("#/agent/pc.a");
    const opener = button(t.renameNamed("Ann"));
    opener.focus();
    await fireEvent.click(opener);
    changeMedia("max-width: 640px");
    await tick();
    changeMedia();
    await tick();
    await fireEvent.click(button(en.matters.cancel, dialog()));
    await settle();
    expect(document.activeElement).toBe(button(t.renameNamed("Ann")));
  });

  it("sends the name without the blanks around it, and changes none on the page", async () => {
    for (const [id, name] of [
      ["pc.a", "Ann"],
      ["pc.off", "Off"],
      ["pc.far", "Far"],
    ] as const) {
      const fake = await begin(EVENTS, id, name);
      expect(field().value).toBe(name);
      await type("  Eve ");
      await fireEvent.click(save());
      await settle();
      expect(sent(fake, "rename_agent")).toEqual([{ agent_id: id, display_name: "Eve" }]);
      expect(screen.getByRole("heading", { level: 2, name })).toBeTruthy();
      expect(fake.changes.notes).toEqual([]);
      fake.push(names({ ...NAMES, [id]: "Eve" }));
      await tick();
      expect(screen.getByRole("heading", { level: 2, name: "Eve" })).toBeTruthy();
      cleanup();
    }
  });

  it("sends nothing for a name that cannot be", async () => {
    const fake = await begin();
    for (const wrong of ["", "  ", "a\tb", "\u200b", " \u200d "]) {
      await type(wrong);
      expect(save().disabled).toBe(true);
    }
    expect(sent(fake, "rename_agent")).toEqual([]);
  });

  it("says why a name of invisible characters alone cannot be saved, and nothing for an empty one", async () => {
    await begin();
    await type("\u200b");
    expect(within(dialog()).getByText(en.matters.invisible)).toBeTruthy();
    expect(save().disabled).toBe(true);
    await type("");
    expect(within(dialog()).queryByText(en.matters.invisible)).toBeNull();
    expect(save().disabled).toBe(true);
  });

  it("drops a refusal once the name changes, and keeps what was typed", async () => {
    const fake = await begin();
    fake.request.mockResolvedValue(no("invalid_name"));
    await type("x".repeat(65));
    await fireEvent.click(save());
    await settle();
    expect(within(dialog()).getByText(en.reasons.invalid_name!)).toBeTruthy();
    await type("Corrected0");
    expect(within(dialog()).queryByText(en.reasons.invalid_name!)).toBeNull();
    expect(field().value).toBe("Corrected0");
    fake.request.mockResolvedValue(DONE);
    await fireEvent.click(save());
    await settle();
    expect(sent(fake, "rename_agent").at(-1)).toEqual({
      agent_id: "pc.a",
      display_name: "Corrected0",
    });
  });

  it("is sent whatever the lists say, and shows what the server says", async () => {
    const [seats] = EVENTS;
    const fake = await begin();
    fake.request.mockResolvedValue(no("unknown_agent"));
    await type("Eve");
    for (const events of [[seats!], [seats!, names({})], [seats!, names({}, CUT)], EVENTS]) {
      fake.reconnected(events);
      await tick();
      expect(field().value).toBe("Eve");
      await fireEvent.click(save());
      await settle();
      expect(within(dialog()).getByText(en.reasons.unknown_agent!)).toBeTruthy();
    }
    expect(sent(fake, "rename_agent")).toHaveLength(4);
  });

  it("is sent also if the page shows the same name", async () => {
    // It can be a name that somebody else changed, the id, or the one of the persona.
    const away = wire("pc.off", { state: "disconnected", display_name: "" });
    for (const [events, id, shown] of [
      [EVENTS, "pc.a", "Ann"],
      [[["snapshot", { agents: { "pc.off": away } }]], "pc.off", "Mio"],
    ] as [Events, string, string][]) {
      const fake = await begin(events, id, shown);
      await fireEvent.click(save());
      await settle();
      expect(sent(fake, "rename_agent")).toEqual([{ agent_id: id, display_name: shown }]);
      expect(document.querySelectorAll("dialog")).toHaveLength(1);
      cleanup();
    }
    const fake = await begin();
    fake.reconnected([["snapshot", { agents: {}, snapshot_incomplete: true }]]);
    await type("pc.a");
    await fireEvent.click(save());
    expect(sent(fake, "rename_agent")).toEqual([{ agent_id: "pc.a", display_name: "pc.a" }]);
  });

  it("waits for the reply to the one before, also in another dialog", async () => {
    const fake = open("#/desk/r1/agent/pc.a");
    const wait = held();
    fake.request.mockImplementationOnce(wait.answer);
    await fireEvent.click(button(t.renameNamed("Ann")));
    await type("Eve");
    await fireEvent.click(save());
    cleanup();
    render(Root, { app: fake.app });
    await fireEvent.click(button(t.renameNamed("Ann")));
    await type("Zoe");
    expect(within(dialog()).getByText(t.nameWaits)).toBeTruthy();
    expect(save().disabled).toBe(true);
    // Not for another agent, and not by any other way for this one.
    expect(fake.changes.isWaiting("name", "pc.off")).toBe(false);
    expect(fake.changes.rename("pc.a", "Zoe")).toBeNull();
    await wait.give(no("invalid_name"));
    expect(within(dialog()).queryByText(t.nameWaits)).toBeNull();
    await fireEvent.click(save());
    expect(sent(fake, "rename_agent").map((body) => body.display_name)).toEqual(["Eve", "Zoe"]);
  });

  it("says that another one has the name, and sends it all the same", async () => {
    const fake = await begin();
    expect(within(dialog()).queryByText(t.twin)).toBeNull();
    await type(" Far ");
    expect(within(dialog()).getByText(t.twin)).toBeTruthy();
    await fireEvent.click(save());
    expect(sent(fake, "rename_agent")).toHaveLength(1);
  });

  it("stays after a refusal, and leaves what was tried without a reply", async () => {
    const fake = await begin();
    fake.request.mockResolvedValue(no("invalid_name"));
    await type("Eve");
    await fireEvent.click(save());
    await settle();
    expect(within(dialog()).getByText(en.reasons.invalid_name!)).toBeTruthy();
    expect(field().value).toBe("Eve");
    fake.request.mockResolvedValue(LOST);
    await fireEvent.click(save());
    await settle();
    expect(fake.changes.notes).toEqual([{ kind: "name", agentId: "pc.a", tried: "Eve" }]);
    expect(screen.getAllByText(t.uncertainName("Ann")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Eve").length).toBeGreaterThan(0);
  });

  it("is not there for a viewer", () => {
    open("#/desk/r1/agent/pc.a", EVENTS, false);
    expect(screen.queryByRole("button", { name: t.renameNamed("Ann") })).toBeNull();
  });
});

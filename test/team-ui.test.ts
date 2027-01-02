import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { at, log, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";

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

const matter = (more: Json = {}): Json => ({
  id: "m1",
  room_id: "r1",
  room_name: "Team",
  title: "Ship it",
  goal: "**Soon**",
  opened_at: at(1),
  closed_at: null,
  ...more,
});
const LEFT_OVER = matter({
  id: "m2",
  room_id: "zz",
  room_name: "Old",
  title: "Left over",
  goal: null,
});
const agents = (ext: Json = {}): [string, unknown] => [
  "snapshot",
  { agents: { a: wire("a", { ext }), b: wire("b"), w: wire("w") } },
];
const rooms = (memberships: Json = { a: "r1", b: "r1", w: "lobby" }): [string, unknown] => [
  "rooms_snapshot",
  {
    rooms: [
      { id: "lobby", name: null },
      { id: "r1", name: "Team" },
      { id: "r2", name: "Other" },
    ],
    memberships,
  },
];
const matters = (...rows: Json[]): [string, unknown] => ["matters_snapshot", { matters: rows }];
const EVENTS: Events = [agents(), rooms(), matters(matter(), LEFT_OVER)];

function open(hash: string, events: Events = EVENTS, capabilities: Json = { matters: "v1" }) {
  const fake = new FakeApp(hash, events, capabilities);
  render(Root, { app: fake.app });
  return fake;
}

/** Answers each event from a list, and "done" for the rest. */
function answers(fake: FakeApp, replies: Record<string, Outcome>): void {
  fake.request.mockImplementation(async (event) => replies[event] ?? { kind: "done", reply: {} });
}

const done = (reply: Json = {}): Outcome => ({ kind: "done", reply });
const button = (name: string, root: HTMLElement = document.body) =>
  within(root).getByRole<HTMLButtonElement>("button", { name });
const dialog = () => screen.getAllByRole("dialog").at(-1)!;
const openSettings = () => flushSync(() => button(en.settings.title).click());
const openAgentSettings = (events = settingsEvents()) => {
  const fake = open("#/agent/a", events);
  openSettings();
  return fake;
};
const settle = () => new Promise((resolve) => setTimeout(resolve));
const type = (label: string, value: string) =>
  fireEvent.input(screen.getByLabelText(label), { target: { value } });
const choose = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const sent = (fake: FakeApp, event: string) =>
  fake.request.mock.calls.filter(([name]) => name === event).map(([, payload]) => payload);

describe("a new connection", () => {
  it("keeps a form and what was typed, although the rooms arrive later", async () => {
    const fake = open("#/desk/r1");
    await fireEvent.click(button(en.matters.edit));
    await type(en.matters.titleLabel, "Half typed");
    fake.reconnected([agents()]);
    await tick();
    expect(screen.getByLabelText<HTMLInputElement>(en.matters.titleLabel).value).toBe("Half typed");
    fake.push(rooms(), matters(matter()));
    await tick();
    expect(screen.getByLabelText<HTMLInputElement>(en.matters.titleLabel).value).toBe("Half typed");
  });

  it("keeps a room form on the desk and on the list", async () => {
    for (const hash of ["#/desk/r1", "#/"]) {
      const fake = open(hash);
      const opener = hash === "#/" ? en.roomActions.create : en.roomActions.rename;
      await fireEvent.click(button(opener));
      await type(en.roomActions.nameLabel, "Half typed");
      fake.reconnected([agents()]);
      await tick();
      expect(screen.getByLabelText<HTMLInputElement>(en.roomActions.nameLabel).value).toBe(
        "Half typed",
      );
      cleanup();
    }
  });
});

describe("a dialog", () => {
  it("is dropped with its room, so that it cannot act on another one", async () => {
    for (const opener of [en.roomActions.rename, en.roomActions.remove]) {
      const fake = open("#/desk/r1");
      await fireEvent.click(button(opener));
      expect(dialog()).toBeTruthy();
      fake.router = { ...fake.router, place: { desk: "r2", agent: null } };
      await tick();
      expect(screen.queryByRole("dialog")).toBeNull();
      cleanup();
    }
  });

  it("cannot be dismissed while its request is under way", async () => {
    const fake = open("#/desk/r1");
    fake.request.mockImplementation(() => new Promise(() => {}));
    await fireEvent.click(button(en.matters.close));
    await fireEvent.click(button(en.matters.close, dialog()));
    expect(button(en.matters.cancel, dialog()).disabled).toBe(true);
    cleanup();
    const second = open("#/desk/r1");
    second.request.mockImplementation(() => new Promise(() => {}));
    await fireEvent.click(button(en.roomActions.rename));
    await type(en.roomActions.nameLabel, "Red");
    await fireEvent.click(button(en.matters.save, dialog()));
    expect(button(en.matters.cancel, dialog()).disabled).toBe(true);
    const escape = new Event("cancel", { cancelable: true });
    dialog().dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    // A browser can close it anyway.
    const closed = dialog() as HTMLDialogElement;
    closed.open = false;
    await fireEvent(closed, new Event("close"));
    expect(closed.open).toBe(true);
  });
});

describe("the matter on a desk", () => {
  it("keeps the message and the open matter form when a request comes and goes", async () => {
    const fake = open("#/desk/r1", EVENTS, { matters: "v1", action_marker: "v1" });
    fake.lead("a");
    await tick();
    const edit = button(en.matters.edit);
    const message = screen.getByLabelText<HTMLTextAreaElement>(en.composer.label("A"));
    const mark = { id: "m", reason: "Please check", updated_at: at(1) };
    async function arrivals(field: HTMLInputElement | HTMLTextAreaElement, text: string) {
      field.focus();
      await fireEvent.input(field, { target: { value: text } });
      for (const waiting of [true, false]) {
        fake.push([
          "action_marker_snapshot",
          { agents: waiting ? { b: [mark] } : {}, requests: {} },
        ]);
        await tick();
        if (waiting) {
          const order = screen.getByText(mark.reason).compareDocumentPosition(edit);
          expect(order).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
        } else expect(screen.queryByText(mark.reason)).toBeNull();
        expect(document.activeElement).toBe(field);
        expect(field.value).toBe(text);
        expect(message.isConnected).toBe(true);
        expect(message.value).toBe("Draft");
      }
    }
    await arrivals(message, "Draft");
    await fireEvent.click(edit);
    const form = dialog();
    const title = screen.getByLabelText<HTMLInputElement>(en.matters.titleLabel);
    await arrivals(title, "Unfinished");
    expect(dialog()).toBe(form);
  });

  it("shows the title of the open matter and its goal as Markdown", () => {
    open("#/desk/r1");
    expect(screen.getByRole("heading", { name: "Ship it" })).toBeTruthy();
    expect(screen.getByText("Soon").tagName).toBe("STRONG");
    expect(screen.queryByText(en.matters.none)).toBeNull();
  });

  it("tells not arrived, unavailable and none apart", () => {
    open("#/desk/r1", EVENTS.slice(0, 2));
    expect(screen.getByText(en.matters.unknown)).toBeTruthy();
    expect(screen.queryByRole("button", { name: en.matters.open })).toBeNull();
    cleanup();
    open("#/desk/r1", [...EVENTS, ["matters_snapshot", { unavailable: true }]]);
    expect(screen.getByText(en.matters.unavailable)).toBeTruthy();
    for (const name of [en.matters.open, en.matters.edit, en.matters.close]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
    expect(screen.queryByRole("button", { name: en.matters.closedHere })).toBeNull();
    cleanup();
    open("#/desk/r1", [agents(), rooms(), matters()]);
    expect(screen.getByText(en.matters.none)).toBeTruthy();
    expect(button(en.matters.open)).toBeTruthy();
  });

  it("is not there at all for a login that the server does not tell about matters", () => {
    open("#/desk/r1", EVENTS, {});
    expect(screen.queryByRole("heading", { name: "Ship it" })).toBeNull();
    expect(screen.queryByText(en.matters.unknown)).toBeNull();
    expect(screen.queryByRole("button", { name: en.matters.open })).toBeNull();
  });

  it("shows no matter on the desk of a room that has none", () => {
    open("#/desk/r2");
    expect(screen.getByText(en.matters.none)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Ship it" })).toBeNull();
  });

  it("does not let a blank title be sent", async () => {
    open("#/desk/r2");
    await fireEvent.click(button(en.matters.open));
    await type(en.matters.titleLabel, "  ");
    expect(button(en.matters.open, dialog()).disabled).toBe(true);
  });

  it("does not show the closed matters of another room while it reads", async () => {
    const fake = open("#/desk/r1");
    const old = matter({ title: "Of r1", closed_at: at(2) });
    answers(fake, { list_matters: done({ matters: [old] }) });
    await fireEvent.click(button(en.matters.closedHere));
    expect(await screen.findByText("Of r1")).toBeTruthy();
    fake.request.mockImplementation(() => new Promise(() => {}));
    fake.router = { ...fake.router, place: { desk: "r2", agent: null } };
    await tick();
    expect(screen.queryByText("Of r1")).toBeNull();
  });

  it("opens a matter with the typed title, and a goal only if there is one", async () => {
    const fake = open("#/desk/r1", [agents(), rooms(), matters()]);
    await fireEvent.click(button(en.matters.open));
    await type(en.matters.titleLabel, "  New work  ");
    await type(en.matters.goalLabel, "   ");
    await fireEvent.click(button(en.matters.open, dialog()));
    expect(sent(fake, "open_matter")).toEqual([{ room_id: "r1", title: "New work" }]);
    await settle();
    await fireEvent.click(button(en.matters.open));
    await type(en.matters.titleLabel, "Next");
    await type(en.matters.goalLabel, " first\nthen ");
    await fireEvent.click(button(en.matters.open, dialog()));
    expect(sent(fake, "open_matter")[1]).toEqual({
      room_id: "r1",
      title: "Next",
      goal: "first\nthen",
    });
  });

  it("drops a refusal of the goal once the goal changes, and keeps the typed goal", async () => {
    const fake = open("#/desk/r1", [agents(), rooms(), matters()]);
    fake.request.mockResolvedValue({ kind: "refused", reason: "invalid_goal" });
    await fireEvent.click(button(en.matters.open));
    await type(en.matters.titleLabel, "Next");
    await type(en.matters.goalLabel, "first");
    await fireEvent.click(button(en.matters.open, dialog()));
    await settle();
    expect(within(dialog()).getByText(en.reasons.invalid_goal!)).toBeTruthy();
    await type(en.matters.goalLabel, "first\nthen");
    expect(within(dialog()).queryByText(en.reasons.invalid_goal!)).toBeNull();
    expect(within(dialog()).getByLabelText<HTMLTextAreaElement>(en.matters.goalLabel).value).toBe(
      "first\nthen",
    );
  });

  it("keeps what was typed and says why when the server refuses", async () => {
    const fake = open("#/desk/r1", [agents(), rooms(), matters()]);
    answers(fake, { open_matter: { kind: "refused", reason: "matter_already_open" } });
    await fireEvent.click(button(en.matters.open));
    await type(en.matters.titleLabel, "Mine");
    await fireEvent.click(button(en.matters.open, dialog()));
    expect(await screen.findByText(en.reasons.matter_already_open!)).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>(en.matters.titleLabel).value).toBe("Mine");
    expect(fake.reconnect).not.toHaveBeenCalled();
  });

  it("reads again after an unknown end, keeps a note, and does not invite a second try", async () => {
    const fake = open("#/desk/r1", [agents(), rooms(), matters()]);
    answers(fake, {
      open_matter: { kind: "unconfirmed" },
      list_matters: done({ matters: [matter({ title: "Old one", closed_at: at(2) })] }),
    });
    await fireEvent.click(button(en.matters.open));
    await type(en.matters.titleLabel, "Lost?");
    await fireEvent.click(button(en.matters.open, dialog()));
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText(en.matters.uncertain)).toBeTruthy();
    expect(screen.getByText("Lost?")).toBeTruthy();
    expect(screen.getByText(en.matters.openNone)).toBeTruthy();
    expect(await screen.findByText("Old one")).toBeTruthy();
    expect(sent(fake, "list_matters")).toEqual([{ room_id: "r1" }]);
    expect(sent(fake, "open_matter")).toHaveLength(1);
    expect(fake.reconnect).toHaveBeenCalledOnce();
    await fireEvent.click(button(en.roomActions.dismiss));
    expect(screen.queryByText(en.matters.uncertain)).toBeNull();
  });

  it("does not show closed matters of the last connection as those of now", async () => {
    const fake = open("#/desk/r1");
    answers(fake, { list_matters: done({ matters: [] }) });
    fake.changes.add({ kind: "matter", roomId: "r1", tried: null });
    expect(await screen.findByText(en.matters.closedNone)).toBeTruthy();
    fake.request.mockImplementation(() => new Promise(() => {}));
    fake.link = { ...fake.link, phase: "waiting" };
    await tick();
    expect(screen.queryByText(en.matters.closedNone)).toBeNull();
    expect(screen.getByText(en.matters.listOffline)).toBeTruthy();
    fake.reconnected(EVENTS);
    await tick();
    expect(screen.queryByText(en.matters.closedNone)).toBeNull();
    expect(screen.getByText(en.matters.listLoading)).toBeTruthy();
  });

  it("shows the open matter in a note only on a live connection", async () => {
    const fake = open("#/desk/r1");
    fake.changes.add({ kind: "matter", roomId: "r1", tried: null });
    await tick();
    expect(screen.getByText(en.matters.openNow("Ship it"))).toBeTruthy();
    fake.link = { ...fake.link, phase: "connecting" };
    await tick();
    expect(screen.queryByText(en.matters.openNow("Ship it"))).toBeNull();
  });

  it("sends only what was changed, and nothing when nothing was", async () => {
    const fake = open("#/desk/r1");
    await fireEvent.click(button(en.matters.edit));
    await fireEvent.click(button(en.matters.save, dialog()));
    expect(sent(fake, "update_matter")).toEqual([]);
    expect(screen.queryByRole("dialog")).toBeNull();
    await fireEvent.click(button(en.matters.edit));
    await type(en.matters.goalLabel, "");
    await fireEvent.click(button(en.matters.save, dialog()));
    expect(sent(fake, "update_matter")).toEqual([{ matter_id: "m1", goal: "" }]);
    await settle();
    await fireEvent.click(button(en.matters.edit));
    await type(en.matters.titleLabel, "Ship it now");
    await fireEvent.click(button(en.matters.save, dialog()));
    expect(sent(fake, "update_matter")[1]).toEqual({ matter_id: "m1", title: "Ship it now" });
  });

  it("closes the matter it asked about, also if the desk shows another one meanwhile", async () => {
    const fake = open("#/desk/r1");
    await fireEvent.click(button(en.matters.close));
    fake.push(matters(matter({ id: "m9", title: "Newer" }), LEFT_OVER));
    await tick();
    await fireEvent.click(button(en.matters.close, dialog()));
    expect(sent(fake, "close_matter")).toEqual([{ matter_id: "m1" }]);
  });

  it("asks before it closes a matter, and says that it cannot be undone", async () => {
    const fake = open("#/desk/r1");
    await fireEvent.click(button(en.matters.close));
    expect(within(dialog()).getByText(en.matters.closeWarning)).toBeTruthy();
    expect(sent(fake, "close_matter")).toEqual([]);
    await fireEvent.click(button(en.matters.close, dialog()));
    expect(sent(fake, "close_matter")).toEqual([{ matter_id: "m1" }]);
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("reads the closed matters of the room by pages", async () => {
    const fake = open("#/desk/r1");
    fake.request.mockImplementation(async (_, payload) =>
      done(
        "after" in payload
          ? { matters: [matter({ id: "c2", title: "Second", closed_at: at(2) })], next: null }
          : { matters: [matter({ id: "c1", title: "First", closed_at: at(3) })], next: "c1" },
      ),
    );
    await fireEvent.click(button(en.matters.closedHere));
    expect(await screen.findByText("First")).toBeTruthy();
    await fireEvent.click(button(en.matters.more));
    expect(await screen.findByText("Second")).toBeTruthy();
    expect(screen.getByText("First")).toBeTruthy();
    expect(screen.queryByRole("button", { name: en.matters.more })).toBeNull();
    expect(sent(fake, "list_matters")).toEqual([{ room_id: "r1" }, { room_id: "r1", after: "c1" }]);
  });

  it("ignores a list that was asked on an earlier connection", async () => {
    const fake = open("#/desk/r1");
    const replies: ((outcome: Outcome) => void)[] = [];
    fake.request.mockImplementation(() => new Promise((resolve) => replies.push(resolve)));
    await fireEvent.click(button(en.matters.closedHere));
    fake.generation = 2;
    await tick();
    expect(replies).toHaveLength(2);
    replies[0]!(done({ matters: [matter({ title: "Stale", closed_at: at(2) })] }));
    await settle();
    expect(screen.queryByText("Stale")).toBeNull();
    replies[1]!(done({ matters: [matter({ title: "Fresh", closed_at: at(2) })] }));
    expect(await screen.findByText("Fresh")).toBeTruthy();
  });

  it("reads the list again when a matter was closed", async () => {
    const fake = open("#/desk/r1");
    await fireEvent.click(button(en.matters.closedHere));
    await settle();
    const added = matter({ id: "m3", room_id: "r2", title: "Elsewhere" });
    fake.push(matters(matter(), LEFT_OVER, added));
    await settle();
    expect(sent(fake, "list_matters")).toHaveLength(1);
    fake.push(matters(LEFT_OVER, added));
    await settle();
    expect(sent(fake, "list_matters")).toHaveLength(2);
  });
});

describe("matters on the list of desks", () => {
  it("has a place for matters whose room is gone", () => {
    open("#/");
    expect(screen.getByRole("heading", { name: en.matters.noDesk })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Left over" })).toBeTruthy();
    expect(screen.getByText(en.matters.roomThen("Old"))).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Ship it" })).toBeNull();
    expect(button(en.matters.close)).toBeTruthy();
  });

  it("lists an open matter of the waiting room, which has no desk", () => {
    open("#/", [...EVENTS.slice(0, 2), matters(matter({ room_id: "lobby", title: "Parked" }))]);
    expect(screen.getByRole("heading", { name: "Parked" })).toBeTruthy();
  });

  it("says nothing about rooms while the list of rooms has not arrived", () => {
    open("#/", [agents(), matters(matter(), LEFT_OVER)]);
    expect(screen.getByRole("heading", { name: en.matters.openOnes })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: en.matters.noDesk })).toBeNull();
    expect(screen.getByRole("heading", { name: "Ship it" })).toBeTruthy();
  });

  it("is not there for a login that the server does not tell about matters", () => {
    open("#/", EVENTS, {});
    expect(screen.queryByRole("heading", { name: en.matters.noDesk })).toBeNull();
    expect(screen.queryByRole("button", { name: en.matters.closedAll })).toBeNull();
  });

  it("asks for the closed matters of all rooms without a filter", async () => {
    const fake = open("#/");
    await fireEvent.click(button(en.matters.closedAll));
    expect(sent(fake, "list_matters")).toEqual([{}]);
    // Only a closed matter starts the list again.
    fake.push(matters(matter(), LEFT_OVER, matter({ id: "m3", room_id: "r2" })));
    await settle();
    expect(sent(fake, "list_matters")).toHaveLength(1);
    fake.push(matters(matter()));
    await settle();
    expect(sent(fake, "list_matters")).toHaveLength(2);
  });
});

describe("rooms", () => {
  it("creates one with the typed name", async () => {
    const fake = open("#/");
    await fireEvent.click(button(en.roomActions.create));
    await type(en.roomActions.nameLabel, " Blue ");
    await fireEvent.click(button(en.roomActions.createGo, dialog()));
    expect(sent(fake, "create_room")).toEqual([{ name: "Blue" }]);
    expect(screen.queryByRole("button", { name: en.roomActions.remove })).toBeNull();
  });

  it("renames one only if the name is another", async () => {
    const fake = open("#/desk/r1");
    await fireEvent.click(button(en.roomActions.rename));
    await fireEvent.click(button(en.matters.save, dialog()));
    expect(sent(fake, "rename_room")).toEqual([]);
    await fireEvent.click(button(en.roomActions.rename));
    await type(en.roomActions.nameLabel, "Red");
    await fireEvent.click(button(en.matters.save, dialog()));
    expect(sent(fake, "rename_room")).toEqual([{ room_id: "r1", name: "Red" }]);
  });

  it("compares the name of a room with the one that it has now", async () => {
    const fake = open("#/desk/r1");
    const { rooms, memberships } = fake.link.lobby!.rooms!;
    const before = rooms.find(({ id }) => id === "r1")!.name;
    await fireEvent.click(button(en.roomActions.rename));
    const now = rooms.map((room) => (room.id === "r1" ? { ...room, name: "Other" } : room));
    const body = { rooms: now, memberships: Object.fromEntries(memberships) };
    fake.push(["rooms_snapshot", body]);
    await tick();
    await fireEvent.click(button(en.matters.save, dialog()));
    expect(sent(fake, "rename_room")).toEqual([{ room_id: "r1", name: before }]);
  });

  it("asks with the numbers of the server before it deletes, and shows the real ones", async () => {
    const fake = open("#/desk/r1");
    answers(fake, {
      preview_room_delete: done({ closing_count: 2, member_count: 2 }),
      delete_room: done({ closed_count: 5, member_count: 3 }),
    });
    await fireEvent.click(button(en.roomActions.remove));
    expect(await screen.findByText(en.roomActions.counts(2, 2))).toBeTruthy();
    expect(screen.getByText(en.roomActions.deleteNote)).toBeTruthy();
    expect(screen.getByText(en.roomActions.countsNote)).toBeTruthy();
    expect(sent(fake, "delete_room")).toEqual([]);
    await fireEvent.click(button(en.roomActions.deleteGo, dialog()));
    expect(await screen.findByText(en.roomActions.moved(3, 5))).toBeTruthy();
    expect(sent(fake, "delete_room")).toEqual([{ room_id: "r1" }]);
  });

  it("asks again when the members change, and ignores the answer to the old question", async () => {
    const fake = open("#/desk/r1");
    const replies: ((outcome: Outcome) => void)[] = [];
    fake.request.mockImplementation(() => new Promise((resolve) => replies.push(resolve)));
    await fireEvent.click(button(en.roomActions.remove));
    expect(screen.getByText(en.roomActions.counting)).toBeTruthy();
    expect(button(en.roomActions.deleteGo, dialog()).disabled).toBe(true);
    fake.push(rooms({ a: "r1", b: "r2", w: "lobby" }));
    await tick();
    expect(replies).toHaveLength(2);
    replies[0]!(done({ closing_count: 9, member_count: 9 }));
    await settle();
    expect(screen.queryByText(en.roomActions.counts(9, 9))).toBeNull();
    expect(button(en.roomActions.deleteGo, dialog()).disabled).toBe(true);
    replies[1]!(done({ closing_count: 0, member_count: 1 }));
    expect(await screen.findByText(en.roomActions.counts(1, 0))).toBeTruthy();
    expect(button(en.roomActions.deleteGo, dialog()).disabled).toBe(false);
  });

  it("keeps the newest numbers when an older answer arrives last", async () => {
    const fake = open("#/desk/r1");
    const replies: ((outcome: Outcome) => void)[] = [];
    fake.request.mockImplementation(() => new Promise((resolve) => replies.push(resolve)));
    await fireEvent.click(button(en.roomActions.remove));
    fake.push(rooms({ a: "r1", b: "r2", w: "lobby" }));
    await tick();
    replies[1]!(done({ closing_count: 0, member_count: 1 }));
    await settle();
    replies[0]!(done({ closing_count: 9, member_count: 9 }));
    await settle();
    expect(screen.getByText(en.roomActions.counts(1, 0))).toBeTruthy();
  });

  it("stays open and says why when the server refuses the deletion", async () => {
    const fake = open("#/desk/r1");
    answers(fake, {
      preview_room_delete: done({ closing_count: 0, member_count: 2 }),
      delete_room: { kind: "refused", reason: "unknown_room" },
    });
    await fireEvent.click(button(en.roomActions.remove));
    await settle();
    await fireEvent.click(button(en.roomActions.deleteGo, dialog()));
    expect(await screen.findByText(en.reasons.unknown_room!)).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("asks again on a new connection, and not while there is none", async () => {
    const fake = open("#/desk/r1");
    answers(fake, { preview_room_delete: done({ closing_count: 0, member_count: 2 }) });
    await fireEvent.click(button(en.roomActions.remove));
    await settle();
    fake.link = { ...fake.link, phase: "connecting" };
    fake.generation = 2;
    await tick();
    expect(sent(fake, "preview_room_delete")).toHaveLength(1);
    expect(button(en.roomActions.deleteGo, dialog()).disabled).toBe(true);
    fake.link = { ...fake.link, phase: "live" };
    await settle();
    expect(sent(fake, "preview_room_delete")).toHaveLength(2);
    expect(button(en.roomActions.deleteGo, dialog()).disabled).toBe(false);
  });

  it("cannot be confirmed without numbers", async () => {
    const fake = open("#/desk/r1");
    answers(fake, { preview_room_delete: { kind: "refused", reason: "rooms_unavailable" } });
    await fireEvent.click(button(en.roomActions.remove));
    const why = en.roomActions.countsFailed(en.reasons.rooms_unavailable!);
    expect(await screen.findByText(why)).toBeTruthy();
    expect(button(en.roomActions.deleteGo, dialog()).disabled).toBe(true);
  });

  it("says that conversations may have stayed open after an unknown end", async () => {
    const fake = open("#/desk/r1");
    answers(fake, {
      preview_room_delete: done({ closing_count: 0, member_count: 2 }),
      delete_room: { kind: "unconfirmed" },
    });
    await fireEvent.click(button(en.roomActions.remove));
    await settle();
    await fireEvent.click(button(en.roomActions.deleteGo, dialog()));
    await settle();
    expect(screen.getByText(en.roomActions.uncertainSplit)).toBeTruthy();
    const link = screen.getByRole("link", { name: en.roomActions.dashboard });
    expect(link.getAttribute("href")).toBe("https://kaoiro.test/index.html");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fake.reconnect).toHaveBeenCalledOnce();
    expect(sent(fake, "delete_room")).toHaveLength(1);
  });

  it("lists agents that are known only by name so that they can be opened", () => {
    open("#/desk/r1", [
      ["snapshot", { agents: {} }],
      ["directory", { entries: { a: { persona: { id: "mio", name: "Mio" }, display_name: "A" } } }],
      rooms(),
    ]);
    expect(screen.getByRole("link", { name: "A" }).getAttribute("href")).toBe("#/desk/r1/agent/a");
  });
});

describe("a role that was taken back", () => {
  it("shows no notes and reads no closed matters", async () => {
    const fake = new FakeApp("#/", EVENTS, { matters: "v1" });
    fake.changes.add({ kind: "matter", roomId: "r1", tried: "secret goal" });
    fake.operator = false;
    render(Root, { app: fake.app });
    await settle();
    expect(screen.queryByText("secret goal")).toBeNull();
    expect(sent(fake, "list_matters")).toEqual([]);
    cleanup();
    const other = new FakeApp("#/", EVENTS, {});
    other.changes.add({ kind: "matter", roomId: "r1", tried: null });
    render(Root, { app: other.app });
    await settle();
    expect(screen.getByText(en.matters.uncertain)).toBeTruthy();
    expect(sent(other, "list_matters")).toEqual([]);
  });
});

describe("agents that a cut list leaves out", () => {
  const entry = { persona: { id: "mio", name: "Mio" }, display_name: "Ben" };
  const events = (cut: boolean): Events => [
    ["snapshot", { agents: { a: wire("a") }, snapshot_incomplete: cut }],
    rooms({ a: "r1", ben: "r1" }),
    ["directory", { entries: { ben: entry } }],
  ];

  it("are not called disconnected, and can be written to", () => {
    open("#/desk/r1/agent/ben", events(true));
    expect(screen.getByText(new RegExp(en.desks.stateUnknown(1)))).toBeTruthy();
    expect(within(dialog()).getByText(en.agent.stateUnknown)).toBeTruthy();
    expect(screen.queryByText(en.states.disconnected!)).toBeNull();
    expect(screen.getByLabelText(en.composer.label("Ben"))).toBeTruthy();
    cleanup();
    open("#/desk/r1/agent/ben", events(false));
    expect(screen.getByText(new RegExp(en.desks.absent(1)))).toBeTruthy();
    expect(within(dialog()).getByText(en.states.disconnected!)).toBeTruthy();
    expect(screen.queryByLabelText(en.composer.label("Ben"))).toBeNull();
  });
});

it("drops the form of a matter with its desk", async () => {
  const fake = open("#/desk/r1");
  await fireEvent.click(button(en.matters.edit));
  fake.router = { ...fake.router, place: { desk: "r2", agent: null } };
  await tick();
  expect(screen.queryByRole("dialog")).toBeNull();
});

describe("a form whose request is on its way", () => {
  it("takes no more changes", async () => {
    const fake = open("#/desk/r1");
    let answer = (_: Outcome) => {};
    fake.request.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await fireEvent.click(button(en.matters.edit));
    await type(en.matters.goalLabel, "Later");
    const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
    expect(field(en.matters.goalLabel).readOnly).toBe(false);
    await fireEvent.click(button(en.matters.save, dialog()));
    expect(field(en.matters.goalLabel).readOnly).toBe(true);
    expect(field(en.matters.titleLabel).readOnly).toBe(true);
    answer({ kind: "refused", reason: "matter_not_saved" });
    await settle();
    expect(field(en.matters.goalLabel).readOnly).toBe(false);
    expect(field(en.matters.goalLabel).value).toBe("Later");
  });

  it("does not turn a goal of characters that cannot be used into no goal", async () => {
    const fake = open("#/desk/r1");
    await fireEvent.click(button(en.matters.edit));
    await type(en.matters.goalLabel, "\v");
    expect(button(en.matters.save, dialog()).disabled).toBe(true);
    await fireEvent.submit(dialog().querySelector("form")!);
    expect(sent(fake, "update_matter")).toEqual([]);
    expect(screen.getByText(en.matters.control)).toBeTruthy();
  });
});

it("sends only the title when only the title was changed, however the goal begins", async () => {
  const fake = open("#/desk/r1", [
    agents(),
    rooms(),
    matters(matter({ title: "\ufeffOld", goal: "\ufeffgoal" })),
  ]);
  await fireEvent.click(button(en.matters.edit));
  await type(en.matters.titleLabel, "New");
  await fireEvent.click(button(en.matters.save, dialog()));
  expect(sent(fake, "update_matter")).toEqual([{ matter_id: "m1", title: "New" }]);
  await settle();
  await fireEvent.click(button(en.matters.edit));
  await type(en.matters.goalLabel, "other");
  await fireEvent.click(button(en.matters.save, dialog()));
  expect(sent(fake, "update_matter")[1]).toEqual({ matter_id: "m1", goal: "other" });
});

describe("rooms with one name", () => {
  it("are told apart by their id", async () => {
    const twins = {
      rooms: [
        { id: "lobby", name: null },
        { id: "r1", name: "Team" },
        { id: "11111111-a", name: "Twin" },
        { id: "22222222-b", name: "Twin" },
        { id: "33333333-c", name: "Same" },
        { id: "33333333-d", name: "Same" },
      ],
      memberships: { a: "r1" },
    };
    openAgentSettings([agents(), ["rooms_snapshot", twins]]);
    const select = screen.getByLabelText<HTMLSelectElement>(en.settings.moveTo);
    expect([...select.options].slice(1).map((option) => option.text)).toEqual([
      en.desks.waitingRoom,
      "Twin (11111111)",
      "Twin (22222222)",
      "Same (33333333-c)",
      "Same (33333333-d)",
    ]);
    await choose(en.settings.moveTo, "22222222-b");
    expect(select.selectedOptions[0]?.textContent).toBe("Twin (22222222)");
  });
});

describe("moving an agent", () => {
  it("asks with the numbers first, and shows what was done", async () => {
    const fake = open("#/agent/w");
    openSettings();
    answers(fake, {
      preview_room_move: done({ closing_count: 1, member_count: 1 }),
      move_agent: done({ closed_count: 4, member_count: 1 }),
    });
    await choose(en.settings.moveTo, "r2");
    expect(within(dialog()).getByRole("heading", { name: en.settings.heading("W") })).toBeTruthy();
    expect(await within(dialog()).findByText(en.roomActions.counts(1, 1))).toBeTruthy();
    await fireEvent.click(button(en.settings.apply, dialog()));
    expect(sent(fake, "preview_room_move")).toEqual([{ agent_id: "w", room_id: "r2" }]);
    expect(sent(fake, "move_agent")).toEqual([{ agent_id: "w", room_id: "r2" }]);
    expect((await screen.findAllByText(en.roomActions.moved(1, 4))).length).toBeGreaterThan(0);
  });

  it("does not offer the room the agent is already in", () => {
    open("#/agent/w");
    openSettings();
    const options = within(screen.getByLabelText(en.settings.moveTo)).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      en.settings.noChange,
      "Team",
      "Other",
    ]);
    expect(button(en.settings.apply).disabled).toBe(true);
  });

  it("offers a move to an agent without a connection, but no settings of a session", () => {
    const ext = {
      session_capabilities: { supports_session_reset: true, session_reset_modes: ["new"] },
    };
    openAgentSettings([
      ["snapshot", { agents: { a: wire("a", { state: "disconnected", ext }) } }],
      rooms(),
    ]);
    expect(screen.getByLabelText(en.settings.moveTo)).toBeTruthy();
    expect(screen.queryByRole("button", { name: en.settings.newSession })).toBeNull();
  });
});

const CAPABLE = {
  session_capabilities: {
    supports_model_switch: true,
    supports_effort_switch: true,
    supports_session_reset: true,
    session_reset_modes: ["new", "clear"],
  },
  model: "alpha-2",
  effort: "low",
  models: [
    {
      value: "alpha",
      display_name: "Alpha",
      resolved_model: "alpha-2",
      effort_levels: ["low", "high"],
    },
    { value: "beta", display_name: "Beta", effort_levels: ["low", "max"] },
  ],
};
const settingsEvents = (ext: Json = CAPABLE): Events => [agents(ext), rooms()];

describe("the numbers before a deletion", () => {
  it("are those of the last question, also when the members are the same again", async () => {
    const fake = open("#/desk/r1");
    const replies: ((outcome: Outcome) => void)[] = [];
    fake.request.mockImplementation(() => new Promise((resolve) => replies.push(resolve)));
    await fireEvent.click(button(en.roomActions.remove));
    await tick();
    fake.push(rooms({ a: "r1", b: "r2", w: "lobby" }));
    await tick();
    fake.push(rooms());
    await tick();
    expect(replies).toHaveLength(3);
    replies[0]!(done({ closing_count: 0, member_count: 2 }));
    await settle();
    expect(button(en.roomActions.deleteGo, dialog()).disabled).toBe(true);
    expect(screen.getByText(en.roomActions.counting)).toBeTruthy();
    replies[2]!(done({ closing_count: 3, member_count: 2 }));
    expect(await screen.findByText(en.roomActions.counts(2, 3))).toBeTruthy();
    expect(button(en.roomActions.deleteGo, dialog()).disabled).toBe(false);
    // A change that the page has not shown yet counts too.
    fake.push(rooms());
    dialog().querySelector<HTMLButtonElement>(".main")!.click();
    expect(sent(fake, "delete_room")).toEqual([]);
  });

  it("stand under the name that the room has now", async () => {
    const fake = open("#/desk/r1");
    await fireEvent.click(button(en.roomActions.remove));
    const named = [
      { id: "lobby", name: null },
      { id: "r1", name: "Renamed" },
    ];
    fake.push(["rooms_snapshot", { rooms: named, memberships: { a: "r1" } }]);
    await tick();
    const heading = en.roomActions.deleteHeading("Renamed");
    expect(screen.getByRole("heading", { name: heading })).toBeTruthy();
  });
});

describe("an answer that comes during the next login", () => {
  it.each(["move_agent", "delete_room"])("adds no note there: %s", async (event) => {
    let answer = (_: Outcome) => {};
    const fake = open(event === "move_agent" ? "#/agent/w" : "#/desk/r1");
    fake.request.mockImplementation((name) =>
      name === event
        ? new Promise((resolve) => (answer = resolve))
        : Promise.resolve(done({ closing_count: 0, member_count: 1 })),
    );
    if (event === "move_agent") {
      openSettings();
      await choose(en.settings.moveTo, "r2");
      await settle();
      await fireEvent.click(button(en.settings.apply, dialog()));
    } else {
      await fireEvent.click(button(en.roomActions.remove));
      await settle();
      await fireEvent.click(button(en.roomActions.deleteGo, dialog()));
    }
    expect(sent(fake, event)).toHaveLength(1);
    fake.nextLogin();
    answer(done({ closed_count: 1, member_count: 1 }));
    await settle();
    expect(fake.changes.notes).toEqual([]);
  });
});

const reset = (event: string, id: string, more: Json = {}): [string, unknown] => [
  `session_reset_${event}`,
  { agent_id: "a", mode: "new", request_id: id, origin: "operator", ...more },
];
const capable = (more: Json) => wire("a", { ext: CAPABLE, ...more });

describe("the settings of an agent", () => {
  it("offers only what the session says it can do", () => {
    openAgentSettings(settingsEvents({}));
    expect(screen.queryByLabelText(en.settings.model)).toBeNull();
    expect(screen.queryByLabelText(en.settings.effort)).toBeNull();
    expect(screen.queryByRole("button", { name: en.settings.newSession })).toBeNull();
    cleanup();
    openAgentSettings(settingsEvents({ ...CAPABLE, session_capabilities: {} }));
    expect(screen.queryByLabelText(en.settings.model)).toBeNull();
    expect(screen.queryByLabelText(en.settings.effort)).toBeNull();
  });

  it("applies the model and an effort after the pending model is reported", async () => {
    const fake = openAgentSettings();
    expect(button(en.settings.apply).disabled).toBe(true);
    await choose(en.settings.model, "beta");
    await choose(en.settings.effort, "max");
    await fireEvent.click(button(en.settings.apply));
    expect(sent(fake, "set_model")).toEqual([{ agent_id: "a", model: "beta" }]);
    expect(sent(fake, "set_effort")).toEqual([]);
    fake.push(["envelope", wire("a", { seq: 10, ext: { ...CAPABLE, pending_model: "beta" } })]);
    await settle();
    expect(sent(fake, "set_effort")).toEqual([{ agent_id: "a", effort: "max" }]);
    expect(screen.queryByRole("heading", { name: en.settings.heading("A") })).toBeNull();
  });

  const shared = {
    ...CAPABLE,
    models: [CAPABLE.models[0]!, { ...CAPABLE.models[1]!, effort_levels: ["low", "high"] }],
  };
  const someReport = (seq: number, ext: Json, more: Json = {}): Events[number] => [
    "envelope",
    wire("a", { seq, ext, ...more }),
  ];
  const changedPicture = (fake: FakeApp) => fake.push(rooms({ a: "r1", w: "r1" }));
  const applySettings = () => fireEvent.click(button(en.settings.apply, dialog()));

  it.each(["timeout", "unconfirmed"] as const)(
    "holds effort for the requested model after %s, unless the reported model is chosen",
    async (end) => {
      vi.useFakeTimers();
      const fake = openAgentSettings(settingsEvents(shared));
      if (end === "unconfirmed") answers(fake, { set_model: { kind: "unconfirmed" } });
      await choose(en.settings.model, "beta");
      await choose(en.settings.effort, "high");
      await applySettings();
      await vi.advanceTimersByTimeAsync(10_001);
      expect(button(en.settings.apply, dialog()).disabled).toBe(true);
      expect(within(dialog()).getByText(en.settings.modelWait)).toBeTruthy();
      await applySettings();
      expect(sent(fake, "set_effort")).toEqual([]);
      await choose(en.settings.model, "alpha");
      await applySettings();
      expect(sent(fake, "set_effort")).toEqual([{ agent_id: "a", effort: "high" }]);
      expect(sent(fake, "set_model")).toEqual([{ agent_id: "a", model: "beta" }]);
    },
  );

  it("does not claim acceptance of an effort that matched before it was sent", async () => {
    const fake = openAgentSettings(settingsEvents(shared));
    answers(fake, {
      preview_room_move: done({ member_count: 1, closing_count: 0 }),
      move_agent: { kind: "refused", reason: "unknown_room" },
    });
    await choose(en.settings.moveTo, "r2");
    await choose(en.settings.model, "beta");
    await choose(en.settings.effort, "high");
    await applySettings();
    fake.push(someReport(2, { ...shared, pending_model: "beta", pending_effort: "high" }));
    await settle();
    expect(sent(fake, "set_effort")).toEqual([]);
    expect(sent(fake, "move_agent")).toEqual([{ agent_id: "a", room_id: "r2" }]);
    expect(screen.queryByText(/Effort: Accepted/)).toBeNull();
    expect(screen.getByText(/Model: Accepted/)).toBeTruthy();
  });

  it("ignores the old sequence, a new name and sparse reports while waiting", async () => {
    const oldError = { kind: "model", requested: "beta", reason: "control_rejected" };
    const ext = { ...shared, switch_error: oldError };
    const fake = openAgentSettings(settingsEvents(ext));
    const pending = { ...ext, pending_model: "beta" };
    await choose(en.settings.model, "beta");
    await choose(en.settings.effort, "high");
    await applySettings();
    for (const report of [
      someReport(1, pending),
      someReport(1, pending, { display_name: "New name" }),
      someReport(2, pending, { type: "instruction_rejected" }),
    ]) {
      fake.push(report);
      await settle();
      expect(sent(fake, "set_effort")).toEqual([]);
    }
    fake.push(someReport(3, pending));
    await settle();
    expect(sent(fake, "set_effort")).toEqual([{ agent_id: "a", effort: "high" }]);
  });

  it.each(["session", "connection"])("stops before effort if the %s changes", async (kind) => {
    const fake = openAgentSettings(settingsEvents(shared));
    await choose(en.settings.model, "beta");
    await choose(en.settings.effort, "high");
    await applySettings();
    await settle();
    const pending = someReport(2, { ...shared, pending_model: "beta" }, { session_id: "s2" });
    if (kind === "session") fake.push(pending);
    else fake.reconnected([rooms(), pending]);
    await settle();
    expect(sent(fake, "set_effort")).toEqual([]);
    expect(screen.getByText(/Effort: Not sent/)).toBeTruthy();
    expect(button(en.settings.apply, dialog()).disabled).toBe(false);
    await applySettings();
    expect(sent(fake, "set_effort")).toEqual([{ agent_id: "a", effort: "high" }]);
  });

  it.each([
    ["set_model", en.settings.model, "beta", "connection"],
    ["set_effort", en.settings.effort, "high", "session"],
    ["set_permission", en.launch.sandbox, "danger-full-access", "session"],
    ["move_agent", en.settings.moveTo, "r2", "connection"],
  ])("keeps a %s draft for %s=%s across a new %s", async (event, label, value, kind) => {
    let give = (_: Outcome) => {};
    const ext = {
      ...shared,
      engine: "codex",
      session_capabilities: { ...shared.session_capabilities, supports_permission_switch: true },
    };
    const fake = openAgentSettings(settingsEvents(ext));
    fake.request.mockImplementation((name) =>
      name === event
        ? new Promise((resolve) => (give = resolve))
        : Promise.resolve(done({ member_count: 1, closing_count: 0 })),
    );
    await choose(label, value);
    await applySettings();
    expect(sent(fake, event)).toHaveLength(1);
    if (kind === "connection") fake.reconnected(settingsEvents(ext));
    else fake.push(someReport(2, ext, { session_id: "new-session" }));
    await tick();
    give(done());
    await settle();
    expect(screen.getByLabelText<HTMLSelectElement>(label).value).toBe(value);
    expect(within(dialog()).queryByText(/:\s*(Accepted|The server accepted)/)).toBeNull();
    expect(sent(fake, event)).toHaveLength(1);
  });

  it("updates the effort target when No change is selected or another model is reported", async () => {
    const fake = openAgentSettings(settingsEvents(shared));
    await choose(en.settings.effort, "high");
    await choose(en.settings.model, "beta");
    expect(screen.getByLabelText<HTMLSelectElement>(en.settings.effort).selectedIndex).toBe(2);
    const model = screen.getByLabelText<HTMLSelectElement>(en.settings.model);
    await choose(en.settings.model, model.options[0]!.value);
    fake.push(someReport(2, { ...CAPABLE, model: "beta", models: [] }));
    await settle();
    expect(screen.getByText(en.settings.effortUnknown)).toBeTruthy();
    expect(button(en.settings.apply, dialog()).disabled).toBe(true);
    fake.push(someReport(3, { ...CAPABLE, model: "beta" }));
    await settle();
    expect(screen.getByText(en.settings.effortCleared)).toBeTruthy();
    expect(button(en.settings.apply, dialog()).disabled).toBe(true);
    expect(sent(fake, "set_effort")).toEqual([]);
  });

  it("drops a failed move preview and a partial permission when reset to No change", async () => {
    const ext = {
      ...CAPABLE,
      engine: "codex",
      session_capabilities: {
        ...CAPABLE.session_capabilities,
        supports_permission_switch: true,
      },
    };
    const fake = openAgentSettings(settingsEvents(ext));
    answers(fake, { preview_room_move: { kind: "refused", reason: "unknown_room" } });
    await choose(en.settings.moveTo, "r2");
    await choose(en.launch.sandbox, "workspace-write");
    await choose(en.settings.model, "beta");
    expect(button(en.settings.apply, dialog()).disabled).toBe(true);
    for (const label of [en.settings.moveTo, en.launch.sandbox]) {
      const input = screen.getByLabelText<HTMLSelectElement>(label);
      await choose(label, input.options[0]!.value);
    }
    await applySettings();
    expect(sent(fake, "set_model")).toEqual([{ agent_id: "a", model: "beta" }]);
    expect(sent(fake, "set_permission")).toEqual([]);
    expect(sent(fake, "move_agent")).toEqual([]);
  });

  it("keeps a drafted move unsent if its preview changes during Apply", async () => {
    const fake = openAgentSettings();
    let give = (_: Outcome) => {};
    fake.request.mockImplementation((event) =>
      event === "set_model"
        ? new Promise((resolve) => (give = resolve))
        : Promise.resolve(done({ member_count: 1, closing_count: 0 })),
    );
    await choose(en.settings.moveTo, "r2");
    await choose(en.settings.model, "beta");
    await applySettings();
    await applySettings();
    expect(sent(fake, "set_model")).toHaveLength(1);
    fake.push(someReport(2, { ...CAPABLE, pending_model: "beta" }));
    await settle();
    expect(sent(fake, "preview_room_move")).toHaveLength(1);
    changedPicture(fake);
    await settle();
    expect(sent(fake, "preview_room_move")).toHaveLength(2);
    give(done());
    await settle();
    expect(sent(fake, "move_agent")).toEqual([]);
    expect(screen.getByText(/Move to: Not sent/)).toBeTruthy();
    await applySettings();
    expect(sent(fake, "move_agent")).toEqual([{ agent_id: "a", room_id: "r2" }]);
  });

  describe("after Apply or a confirmation", () => {
    const results = () =>
      dialog().querySelector<HTMLElement>("fieldset > [role=status][tabindex='-1']")!;
    const drafted = (label: string) =>
      screen.getByLabelText<HTMLSelectElement>(label).selectedOptions[0]!.textContent;
    const moved: string[] = [];
    beforeEach(() => {
      moved.length = 0;
      HTMLElement.prototype.scrollIntoView = function (this: HTMLElement) {
        moved.push(this.textContent);
      };
    });
    afterEach(() => {
      delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
    });

    it("brings the reason of a refusal into view once its row is there", async () => {
      const fake = openAgentSettings();
      answers(fake, { set_effort: { kind: "refused", reason: "agent_busy" } });
      await choose(en.settings.effort, "high");
      await applySettings();
      await settle();
      expect(document.activeElement).toBe(results());
      expect(moved.at(-1)).toContain(en.reasons.agent_busy!);
    });

    it("brings Cancel and Apply into view before the rows, which matter more", async () => {
      const fake = openAgentSettings();
      answers(fake, { set_effort: { kind: "refused", reason: "agent_busy" } });
      await choose(en.settings.effort, "high");
      await applySettings();
      await settle();
      expect(moved).toEqual([
        expect.stringMatching(`${en.matters.cancel}\\s+${en.settings.apply}`),
        expect.stringContaining(en.reasons.agent_busy!),
      ]);
    });

    it("does not move the page if a new session left no result", async () => {
      const fake = openAgentSettings();
      let give = (_: Outcome) => {};
      fake.request.mockImplementation(() => new Promise((resolve) => (give = resolve)));
      await choose(en.settings.effort, "high");
      await applySettings();
      fake.push(someReport(2, CAPABLE, { session_id: "s2" }));
      give(done());
      await settle();
      expect(document.activeElement).toBe(results());
      expect(results().textContent.trim()).toBe("");
      expect(moved).toEqual([]);
    });

    it.each(["Cancel", "Escape"])("gives the focus back to the button after %s", async (way) => {
      openAgentSettings();
      const opener = button(en.settings.newSession);
      opener.focus();
      opener.click();
      await tick();
      const confirm = dialog();
      if (way === "Cancel") await fireEvent.click(button(en.matters.cancel, confirm));
      else await fireEvent(confirm, new Event("close"));
      await settle();
      expect(confirm.isConnected).toBe(false);
      expect(document.activeElement).toBe(opener);
    });

    it.each([
      ["accepted", done()],
      ["refused", { kind: "refused", reason: "agent_busy" } as const],
    ])("leaves the button only for a session switch that was %s", async (end, outcome) => {
      const fake = openAgentSettings();
      answers(fake, { session_reset: outcome });
      const opener = button(en.settings.newSession);
      opener.focus();
      opener.click();
      await tick();
      await fireEvent.click(button(en.settings.start, dialog()));
      await settle();
      expect(document.activeElement).toBe(end === "accepted" ? results() : opener);
    });

    const movingTo = async (fake: FakeApp) => {
      let give = (_: Outcome) => {};
      fake.request.mockImplementation((event) =>
        event === "move_agent"
          ? new Promise((resolve) => (give = resolve))
          : Promise.resolve(done({ member_count: 1, closing_count: 3 })),
      );
      await choose(en.settings.moveTo, "r2");
      await settle();
      await applySettings();
      return async () => {
        give(done({ closed_count: 3, member_count: 1 }));
        await settle();
      };
    };

    it("tells what a move closed although the session changed meanwhile", async () => {
      const fake = openAgentSettings();
      const accept = await movingTo(fake);
      fake.push(someReport(2, CAPABLE, { session_id: "s2" }));
      await accept();
      expect(within(dialog()).getAllByText(en.roomActions.moved(1, 3))).toHaveLength(1);
      expect(drafted(en.settings.moveTo)).toBe("Other");
      expect(results().textContent.trim()).toBe("");
    });

    it("tells what a move closed after the conversation was left", async () => {
      const fake = openAgentSettings();
      const accept = await movingTo(fake);
      fake.router.place = { ...fake.router.place, agent: null };
      await tick();
      await accept();
      expect(screen.getAllByText(en.roomActions.moved(1, 3))).toHaveLength(1);
    });

    it("drops a move that somebody else made, and names no internal id", async () => {
      const fake = openAgentSettings();
      await choose(en.settings.moveTo, "r2");
      fake.push(rooms({ a: "r2" }));
      await tick();
      expect(drafted(en.settings.moveTo)).toBe(en.settings.noChange);
      await choose(en.settings.moveTo, "r1");
      const left = [{ id: "r2", name: "Other" }];
      fake.push(["rooms_snapshot", { rooms: left, memberships: { a: "r2" } }]);
      await tick();
      expect(drafted(en.settings.moveTo)).toBe(en.settings.roomUnknown);
      expect(button(en.settings.apply, dialog()).disabled).toBe(true);
    });

    it("keeps the name of a chosen model that is not offered now", async () => {
      const fake = openAgentSettings();
      await choose(en.settings.model, "beta");
      fake.push(["envelope", wire("a", { seq: 2, state: "disconnected" })]);
      await tick();
      expect(drafted(en.settings.model)).toBe("Beta");
    });

    it("does not say that it asks for the numbers of a move while offline", async () => {
      const fake = openAgentSettings();
      await choose(en.settings.moveTo, "r2");
      fake.link = { ...fake.link, phase: "waiting" };
      await tick();
      expect(within(dialog()).queryByText(en.roomActions.counting)).toBeNull();
      expect(within(dialog()).getByText(en.settings.offline)).toBeTruthy();
      expect(drafted(en.settings.moveTo)).toBe("Other");
    });
  });

  it("shows a change that waits, and one that failed", () => {
    open(
      "#/agent/a",
      settingsEvents({
        ...CAPABLE,
        pending_model: "beta",
        switch_error: { kind: "effort", requested: "max", reason: "control_rejected" },
      }),
    );
    expect(screen.getByText(en.settings.pending("beta"))).toBeTruthy();
    const why = en.settings.switchReasons.control_rejected!;
    expect(screen.getByText(en.settings.switchFailed("max", why))).toBeTruthy();
  });

  it("words a fallback of the engine the other way round, and says that an effort was reset", () => {
    const fallback = {
      kind: "model",
      requested: "alpha",
      reason: "sdk_fallback",
      rolled_back_to: "beta",
    };
    open("#/agent/a", settingsEvents({ ...CAPABLE, switch_error: fallback, effort_reset: true }));
    expect(screen.getByText(en.settings.fallback("alpha", "beta"))).toBeTruthy();
    expect(screen.getByText(en.settings.effortReset)).toBeTruthy();
  });

  it.each([
    ["was asked for here", true],
    ["was not asked for here", false],
  ])("keeps the end that was seen last over new connections when one %s", async (_, asked) => {
    const fake = openAgentSettings();
    if (asked) {
      await fireEvent.click(button(en.settings.newSession));
      await fireEvent.click(button(en.settings.start, dialog()));
      await settle();
    }
    const failed = en.settings.lastResetFailed(en.reasons.timeout!);
    fake.push(reset("started", "r1"), reset("completed", "r1"));
    await tick();
    expect(screen.getByText(en.settings.lastResetDone)).toBeTruthy();
    fake.push(reset("started", "x1"), reset("failed", "x1", { reason: "timeout" }));
    await tick();
    for (let connection = 0; connection < 2; connection += 1) {
      expect(screen.getByText(failed)).toBeTruthy();
      expect(screen.queryByText(en.settings.lastResetDone)).toBeNull();
      fake.reconnected(settingsEvents());
      await tick();
    }
    fake.push(reset("completed", "x2"));
    await tick();
    expect(screen.getByText(en.settings.lastResetDone)).toBeTruthy();
  });

  it("shows in the panel only the notes of that agent", async () => {
    const fake = open("#/agent/a", settingsEvents());
    fake.changes.add({ kind: "setting", agentId: "b", setting: "model" });
    await tick();
    const panel = screen.getByRole("dialog");
    const other = en.settings.uncertain("B", en.settings.model);
    expect(within(panel).queryByText(other)).toBeNull();
    expect(screen.getByText(other)).toBeTruthy();
  });

  it("says what a failed change went back to, also for a reason it does not know", () => {
    const failed = { kind: "model", requested: "beta", reason: "boom", rolled_back_to: "alpha" };
    open("#/agent/a", settingsEvents({ ...CAPABLE, switch_error: failed }));
    const said = `${en.settings.switchFailed("beta", "boom")} ${en.settings.rolledBack("alpha")}`;
    expect(screen.getByText(said)).toBeTruthy();
  });

  it("says that the result is lost when the connection was replaced after accepting", async () => {
    const fake = openAgentSettings();
    await fireEvent.click(button(en.settings.newSession));
    await fireEvent.click(button(en.settings.start, dialog()));
    await settle();
    fake.reconnected(settingsEvents());
    await tick();
    expect(screen.getAllByText(en.settings.resultLost("A"))).toHaveLength(2);
    // What ends later is told, but does not answer what was lost.
    fake.push(reset("started", "x1"), reset("completed", "x1"));
    await tick();
    expect(screen.getByText(en.settings.lastResetDone)).toBeTruthy();
    expect(screen.getAllByText(en.settings.resultLost("A"))).toHaveLength(2);
    // The note above the page stays when the conversation is closed.
    fake.router = { ...fake.router, place: { desk: null, agent: null } };
    await tick();
    expect(screen.getByText(en.settings.resultLost("A"))).toBeTruthy();
  });

  it("shows a result that arrived, also after the connection was replaced", async () => {
    const fake = openAgentSettings();
    await fireEvent.click(button(en.settings.newSession));
    await fireEvent.click(button(en.settings.start, dialog()));
    await settle();
    fake.push(reset("started", "r1"), reset("completed", "r1"));
    await settle();
    fake.reconnected(settingsEvents());
    await tick();
    expect(screen.getByText(en.settings.lastResetDone)).toBeTruthy();
    expect(screen.queryByText(en.settings.resultLost("A"))).toBeNull();
  });

  it("shows a reason that names a property of every object as it is", () => {
    const failed = { kind: "model", requested: "beta", reason: "constructor" };
    open("#/agent/a", settingsEvents({ ...CAPABLE, switch_error: failed }));
    expect(screen.getByText(en.settings.switchFailed("beta", "constructor"))).toBeTruthy();
  });

  it("reads the model again after an unknown end of a change", async () => {
    const fake = openAgentSettings();
    answers(fake, { set_model: { kind: "unconfirmed" } });
    await choose(en.settings.model, "beta");
    await fireEvent.click(button(en.settings.apply));
    await settle();
    const what = en.settings.uncertain("A", en.settings.model);
    expect(screen.getAllByText(what).length).toBeGreaterThan(0);
    expect(screen.getAllByText(en.settings.now(en.settings.model, "alpha-2"))).not.toHaveLength(0);
    expect(fake.reconnect).toHaveBeenCalledOnce();
    expect(button(en.settings.apply).disabled).toBe(true);
    expect(screen.getByText(en.launch.unconfirmed, { exact: false })).toBeTruthy();
  });

  it("does not offer a reset while another change is under way", async () => {
    const fake = openAgentSettings();
    fake.request.mockImplementation(() => new Promise(() => {}));
    await choose(en.settings.model, "beta");
    await fireEvent.click(button(en.settings.apply));
    expect(button(en.settings.newSession).matches(":disabled")).toBe(true);
  });

  it("asks before it ends a session, and says what is lost", async () => {
    const fake = openAgentSettings();
    await fireEvent.click(button(en.settings.clearSession));
    expect(within(dialog()).getByText(en.settings.clearLoses)).toBeTruthy();
    expect(within(dialog()).getByText(en.settings.resetKeeps)).toBeTruthy();
    expect(sent(fake, "session_reset")).toEqual([]);
    await fireEvent.click(button(en.matters.cancel, dialog()));
    await fireEvent.click(button(en.settings.newSession));
    expect(within(dialog()).getByText(en.settings.newLoses)).toBeTruthy();
    await fireEvent.click(button(en.settings.start, dialog()));
    expect(sent(fake, "session_reset")).toEqual([{ agent_id: "a", mode: "new" }]);
  });

  it("waits for the result of the reset, which is not the reply", async () => {
    const fake = openAgentSettings();
    fake.push(reset("started", "r0"), reset("failed", "r0", { reason: "timeout" }));
    await tick();
    const earlier = en.settings.lastResetFailed(en.reasons.timeout!);
    expect(screen.getByText(earlier)).toBeTruthy();
    await fireEvent.click(button(en.settings.newSession));
    await fireEvent.click(button(en.settings.start, dialog()));
    await settle();
    // The earlier failure is not the answer to this request.
    expect(screen.queryByText(earlier)).toBeNull();
    expect(screen.getByText(en.settings.accepted)).toBeTruthy();
    fake.push(reset("started", "r1"));
    await tick();
    expect(screen.getAllByText(en.settings.resetting).length).toBeGreaterThan(0);
    expect(button(en.settings.newSession).matches(":disabled")).toBe(true);
    fake.push(reset("completed", "r1"));
    await tick();
    expect(screen.getByText(en.settings.lastResetDone)).toBeTruthy();
    fake.push(reset("started", "r2"), reset("failed", "r2", { reason: "timeout" }));
    await tick();
    expect(screen.getByText(earlier)).toBeTruthy();
  });

  it("never says whose run it was that ended", async () => {
    const fake = openAgentSettings();
    await fireEvent.click(button(en.settings.newSession));
    await fireEvent.click(button(en.settings.start, dialog()));
    await settle();
    // Another operator's run can be told late, between the acceptance and the own run.
    fake.push(reset("started", "x1"), reset("failed", "x1", { reason: "timeout" }));
    await tick();
    expect(screen.getByText(en.settings.lastResetFailed(en.reasons.timeout!))).toBeTruthy();
    fake.push(reset("started", "r1"), reset("completed", "r1"));
    await tick();
    expect(screen.getByText(en.settings.lastResetDone)).toBeTruthy();
    fake.router = { ...fake.router, place: { desk: null, agent: null } };
    await tick();
    expect(fake.changes.resets.size).toBe(0);
  });

  it.each([
    [
      "another reset that failed",
      [reset("started", "x1"), reset("failed", "x1", { reason: "timeout" })],
    ],
    ["an ability that came back", [["envelope", wire("a")], agents(CAPABLE)]],
  ] as [string, Events][])("does not revive a question after %s", async (_, events) => {
    const fake = openAgentSettings();
    await fireEvent.click(button(en.settings.newSession));
    for (const event of events) {
      fake.push(event);
      await tick();
    }
    const start = button(en.settings.start, dialog());
    expect(start.disabled).toBe(true);
    expect(within(dialog()).getByText(en.settings.askAgain)).toBeTruthy();
    start.click();
    expect(sent(fake, "session_reset")).toEqual([]);
    await fireEvent.click(button(en.matters.cancel, dialog()));
    await fireEvent.click(button(en.settings.newSession));
    expect(button(en.settings.start, dialog()).disabled).toBe(false);
  });

  it("does not miss a reset that began and failed before the page showed it", async () => {
    const fake = openAgentSettings();
    await fireEvent.click(button(en.settings.newSession));
    const start = button(en.settings.start, dialog());
    fake.push(reset("started", "x1"), reset("failed", "x1", { reason: "timeout" }));
    start.click();
    expect(sent(fake, "session_reset")).toEqual([]);
  });

  it.each([
    ["a new session", (fake: FakeApp) => fake.push(["envelope", capable({ session_id: "s2" })])],
    [
      "a live line of another session",
      (fake: FakeApp) => fake.push(["envelope", log("a", 3, { session_id: "s2" })]),
    ],
    [
      "a cleared history of another session",
      (fake: FakeApp) =>
        fake.push(["history_cleared", { agent_id: "a", session_id: "s2", clear_watermark: at(2) }]),
    ],
    ["a reset", (fake: FakeApp) => fake.push(reset("started", "r1"))],
    ["a new connection", (fake: FakeApp) => fake.reconnected(settingsEvents())],
    ["the end of the ability", (fake: FakeApp) => fake.push(["envelope", wire("a")])],
    ["a lost connection", (fake: FakeApp) => (fake.link = { ...fake.link, phase: "waiting" })],
  ])("asks again before a reset after %s", async (_, change) => {
    const fake = openAgentSettings();
    await fireEvent.click(button(en.settings.clearSession));
    const start = button(en.settings.start, dialog());
    expect(start.disabled).toBe(false);
    expect(within(dialog()).queryByText(en.settings.askAgain)).toBeNull();
    change(fake);
    // Also before the page shows it.
    start.click();
    await tick();
    expect(sent(fake, "session_reset")).toEqual([]);
    expect(within(dialog()).getByText(en.settings.askAgain)).toBeTruthy();
    expect(button(en.settings.start, dialog()).disabled).toBe(true);
  });

  it("asks again after lines of another session and then of the first one", async () => {
    const fake = openAgentSettings();
    await fireEvent.click(button(en.settings.clearSession));
    fake.push(["envelope", log("a", 3, { session_id: "s2" })]);
    await tick();
    fake.push(["envelope", log("a", 4, { session_id: "s1" })]);
    await tick();
    button(en.settings.start, dialog()).click();
    expect(sent(fake, "session_reset")).toEqual([]);
    expect(within(dialog()).getByText(en.settings.askAgain)).toBeTruthy();
  });

  // Controls: these say nothing about the session.
  it.each([
    [
      "a replayed line of another session",
      [
        ["history_reset", { agent_id: "a", replay_id: "p1", preserve_inter_agent: false }],
        ["envelope", log("a", 3, { session_id: "s2" })],
      ],
    ],
    ["a history", [["history", { agents: { a: [log("a", 3, { session_id: "s2" })] } }]]],
    ["a line without a session id", [["envelope", log("a", 3, { session_id: null })]]],
    ["a line of the same session", [["envelope", log("a", 3)]]],
  ] as [string, Events][])("keeps the question before a reset after %s", async (_, events) => {
    const fake = openAgentSettings();
    await fireEvent.click(button(en.settings.clearSession));
    fake.push(...events);
    await tick();
    expect(within(dialog()).queryByText(en.settings.askAgain)).toBeNull();
    button(en.settings.start, dialog()).click();
    expect(sent(fake, "session_reset")).toEqual([{ agent_id: "a", mode: "clear" }]);
  });

  const over = (to: string | null) => [
    reset("started", "r1"),
    reset("completed", "r1", { to_session_id: to }),
  ];
  const unreported = () => [agents(CAPABLE), rooms()].map(([name, body]) => [name, body]) as Events;

  /** Opens the question, then lets the line of a session be seen. */
  async function seenAfterAsking(fake: FakeApp, session: string) {
    openSettings();
    await fireEvent.click(button(en.settings.clearSession));
    const start = button(en.settings.start, dialog());
    expect(start.disabled).toBe(false);
    fake.push(["envelope", log("a", 5, { session_id: session })]);
    await tick();
    start.click();
    expect(sent(fake, "session_reset")).toEqual([]);
    expect(within(dialog()).getByText(en.settings.askAgain)).toBeTruthy();
    // Opened again, it is about the session that is known now.
    await fireEvent.click(button(en.matters.cancel, dialog()));
    await fireEvent.click(button(en.settings.clearSession));
    await fireEvent.click(button(en.settings.start, dialog()));
    expect(sent(fake, "session_reset")).toEqual([{ agent_id: "a", mode: "clear" }]);
  }

  it.each(["s2", "s3"])(
    "asks again once %s is seen after a completed reset that named s2",
    async (session) => {
      const fake = open("#/agent/a", settingsEvents());
      fake.push(...over("s2"));
      await tick();
      await seenAfterAsking(fake, session);
    },
  );

  it("asks again once a session is seen where none was known", async () => {
    const events: Events = [
      ["snapshot", { agents: { a: capable({ session_id: null }) } }],
      ...unreported().slice(1),
    ];
    const fake = open("#/agent/a", events);
    await seenAfterAsking(fake, "s1");
  });

  // Control: the question may be opened and answered while no session is known.
  it("sends a reset that is asked about right after a completed one", async () => {
    const fake = openAgentSettings();
    fake.push(...over("s2"));
    await tick();
    await fireEvent.click(button(en.settings.clearSession));
    await fireEvent.click(button(en.settings.start, dialog()));
    expect(sent(fake, "session_reset")).toEqual([{ agent_id: "a", mode: "clear" }]);
  });

  it.each([["s2"], [null]])(
    "does not bind to an earlier session after a late completion that names %s",
    async (to) => {
      const fake = open("#/agent/a", settingsEvents());
      fake.push(
        ["envelope", log("a", 3, { session_id: "s3" })],
        reset("completed", "r0", { to_session_id: to }),
      );
      await tick();
      await seenAfterAsking(fake, "s3");
    },
  );

  it("sends no message while the session is being reset, and keeps the text", async () => {
    const fake = open("#/agent/a", settingsEvents());
    const words = screen.getByLabelText<HTMLTextAreaElement>(en.composer.label("A"));
    await fireEvent.input(words, { target: { value: "hello" } });
    expect(button(en.composer.send).disabled).toBe(false);
    fake.push(reset("started", "r1"));
    await tick();
    expect(button(en.composer.send).disabled).toBe(true);
    await fake.workspace.send("a");
    expect(sent(fake, "instruction")).toEqual([]);
    fake.push(reset("completed", "r1"));
    await tick();
    expect(button(en.composer.send).disabled).toBe(false);
    expect(words.value).toBe("hello");
  });

  it("says why a reset was refused", async () => {
    const fake = openAgentSettings();
    answers(fake, { session_reset: { kind: "refused", reason: "agent_busy" } });
    await fireEvent.click(button(en.settings.newSession));
    await fireEvent.click(button(en.settings.start, dialog()));
    expect(await screen.findByText(en.reasons.agent_busy!)).toBeTruthy();
    expect(screen.queryByText(en.settings.accepted)).toBeNull();
  });

  it("gives a viewer nothing to change", () => {
    const fake = new FakeApp("#/desk/r1/agent/a", EVENTS, {});
    fake.operator = false;
    render(Root, { app: fake.app });
    expect(screen.queryByText(en.settings.title)).toBeNull();
    for (const name of [en.roomActions.rename, en.roomActions.remove, en.matters.edit]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
  });
});

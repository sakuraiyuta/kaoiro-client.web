// The list of the users and their display names; see docs/specs/users.md.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import Root from "../src/ui/Root.svelte";
import { listingOf, nameProblem } from "../src/ui/users";
import { wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";

const t = en.users;
const REFRESH = en.agentConversations.refresh;
const AGENTS: Events = [["snapshot", { agents: { a: wire("a") } }]];
const READ = ["list_users", {}];
const user = (id: string, display_name: string, role = "operator") => ({
  id,
  kind: "user",
  display_name,
  role,
});
const done = (users: unknown): Outcome => ({ kind: "done", reply: { users } });
const saidOk: Outcome = {
  kind: "done",
  reply: { id: "alice", kind: "user", display_name: "Alicia" },
};
const ALICE = user("alice", "Alice");
const BOB = user("bob", "Bob", "admin");

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

function server(operator = true) {
  const app = new FakeApp("", AGENTS, { action_marker: "v1" });
  app.operator = operator;
  const waits: ((outcome: Outcome) => void)[] = [];
  app.request.mockImplementation(() => new Promise((resolve) => waits.push(resolve)));
  render(Root, { app: app.app });
  return {
    app,
    calls: app.request.mock.calls,
    /** Answers the request of the given call, in the order they were sent. */
    async answer(index: number, outcome: Outcome): Promise<void> {
      waits[index]!(outcome);
      // A change waits through a few promises of its own before the page sees the reply.
      for (let turn = 0; turn < 10; turn += 1) await Promise.resolve();
      await tick();
    },
  };
}
const opener = () => document.querySelector<HTMLButtonElement>('button[data-control="users"]');
const dialog = () => screen.queryByRole("dialog", { name: t.title });
const open = async () => {
  const menu = screen.getByRole("button", { name: en.menu });
  if (menu.getAttribute("aria-expanded") !== "true") await fireEvent.click(menu);
  await fireEvent.click(opener()!);
};
const button = (name: string) => within(dialog()!).getByRole<HTMLButtonElement>("button", { name });
const rows = () =>
  within(dialog()!)
    .queryAllByRole("listitem")
    .map((row) => row.textContent!.replace(/\s+/g, " ").trim());
/** The line about the list; the line "Saved." has its own status element. */
const status = () => within(dialog()!).getAllByRole("status")[0]!.textContent!.trim();
const savedShown = () => within(dialog()!).queryByText(t.saved, { exact: true }) !== null;
const alerts = () =>
  within(dialog()!)
    .queryAllByRole("alert")
    .map((alert) => alert.textContent!.replace(/\s+/g, " ").trim());
const field = () => within(dialog()!).queryByLabelText<HTMLInputElement>(t.field("alice"));
const save = () =>
  within(dialog()!).getByRole<HTMLButtonElement>("button", { name: en.matters.save });
const renames = () =>
  within(dialog()!).getAllByRole<HTMLButtonElement>("button", { name: t.rename });
/** Opens the editor of the first user and types a name, without sending it. */
async function typeFor(s: ReturnType<typeof server>, typed: string): Promise<void> {
  await open();
  await s.answer(0, done([ALICE]));
  await fireEvent.click(renames()[0]!);
  await fireEvent.input(field()!, { target: { value: typed } });
}

it("is offered to an operator only, and reads nothing before a press", async () => {
  const s = server(false);
  expect(opener()).toBeNull();
  s.app.operator = true;
  await tick();
  expect(opener()).not.toBeNull();
  expect(s.calls).toEqual([]);
});

it("shows the rows in the order of the server and omits what cannot be read", async () => {
  const s = server();
  await open();
  expect(status()).toBe(i18n.t.clients.loading);
  const notAUser = { ...user("dan", "Dan"), kind: "agent" };
  await s.answer(0, done([ALICE, user("carol", "Carol", "owner"), notAUser, BOB]));
  expect(rows()).toEqual(["Alice Operator alice Rename", "Bob Admin bob Rename"]);
  expect(status()).toBe(t.partial);
  expect(s.calls).toEqual([READ]);
});

it("drops a copy of a duplicate id, and says so when it is a partial list", async () => {
  const s = server();
  await open();
  await s.answer(0, done([ALICE, user("bob", "Other"), BOB]));
  expect(rows()).toEqual(["Alice Operator alice Rename"]);
  expect(status()).toBe(t.partial);
});

it("shows a name with markup as text", async () => {
  const s = server();
  await open();
  await s.answer(0, done([user("alice", "<b>Bold</b>")]));
  expect(rows()).toEqual(["<b>Bold</b> Operator alice Rename"]);
  expect(dialog()!.querySelector("b")).toBeNull();
});

it.each([
  ["a complete empty list", done([]), t.none, []],
  ["only rows that cannot be read", done([user("x", "X", "owner")]), t.partial, []],
])("shows %s in words", async (_what, outcome, words, list) => {
  const s = server();
  await open();
  await s.answer(0, outcome);
  expect(status()).toBe(words);
  expect(rows()).toEqual(list);
});

it.each([
  ["no reply", { kind: "unconfirmed" }],
  ["a refusal", { kind: "refused", reason: "forbidden" }],
  ["no array", done({})],
] as [string, Outcome][])("fails for %s, and drops the rows", async (_what, outcome) => {
  const s = server();
  await open();
  await s.answer(0, done([ALICE]));
  await fireEvent.click(button(REFRESH));
  await s.answer(1, outcome);
  expect(status()).toBe(t.failed);
  expect(rows()).toEqual([]);
  expect(s.app.reconnect).not.toHaveBeenCalled();
});

it("drops the rows with the connection and reads once on the next one", async () => {
  const s = server();
  await open();
  await s.answer(0, done([ALICE]));
  s.app.link = { ...s.app.link, phase: "waiting" };
  await tick();
  expect(status()).toBe(en.connection.waiting);
  expect(rows()).toEqual([]);
  s.app.reconnected(AGENTS);
  await tick();
  expect(s.calls).toEqual([READ, READ]);
  await s.answer(1, done([BOB]));
  expect(rows()).toEqual(["Bob Admin bob Rename"]);
});

it("drops a late reply to an older read", async () => {
  const s = server();
  await open();
  await fireEvent.click(button(REFRESH));
  await s.answer(1, done([BOB]));
  await s.answer(0, done([ALICE]));
  expect(rows()).toEqual(["Bob Admin bob Rename"]);
});

it("renames one user at a time, and reads again after the reply", async () => {
  const s = server();
  await open();
  await s.answer(0, done([ALICE, BOB]));
  await fireEvent.click(renames()[0]!);
  expect(field()!.value).toBe("Alice");
  expect(renames()[1]!.disabled).toBe(true);
  expect(save().disabled).toBe(true);
  await fireEvent.input(field()!, { target: { value: "  Alicia  " } });
  expect(save().disabled).toBe(false);
  await fireEvent.submit(save().closest("form")!);
  expect(s.calls.at(-1)).toEqual(["rename_user", { user_id: "alice", display_name: "Alicia" }]);
  await s.answer(1, saidOk);
  expect(status()).toBe("");
  expect(savedShown()).toBe(false);
  expect(s.calls.at(-1)).toEqual(READ);
  await s.answer(2, done([user("alice", "Alicia"), BOB]));
  expect(savedShown()).toBe(true);
  expect(rows()[0]).toBe("Alicia Operator alice Rename");
});

it("shows Saved. only while the read after the save works", async () => {
  const s = server();
  await typeFor(s, "Alicia");
  await fireEvent.submit(save().closest("form")!);
  await s.answer(1, saidOk);
  await s.answer(2, { kind: "unconfirmed" });
  expect(status()).toBe(t.failed);
  expect(dialog()!.textContent).not.toContain(t.saved);
});

it("drops the Saved. line with the connection", async () => {
  const s = server();
  await typeFor(s, "Alicia");
  await fireEvent.submit(save().closest("form")!);
  await s.answer(1, saidOk);
  await s.answer(2, done([user("alice", "Alicia")]));
  expect(savedShown()).toBe(true);
  s.app.link = { ...s.app.link, phase: "waiting" };
  await tick();
  expect(status()).toBe(en.connection.waiting);
  expect(savedShown()).toBe(false);
  s.app.reconnected(AGENTS);
  await tick();
  await s.answer(s.calls.length - 1, done([user("alice", "Alicia")]));
  expect(savedShown()).toBe(false);
});

it("takes the Saved. line away when the list is refreshed", async () => {
  const s = server();
  await typeFor(s, "Alicia");
  await fireEvent.submit(save().closest("form")!);
  await s.answer(1, saidOk);
  await s.answer(2, done([user("alice", "Alicia")]));
  expect(savedShown()).toBe(true);
  await fireEvent.click(button(REFRESH));
  expect(savedShown()).toBe(false);
  await s.answer(s.calls.length - 1, done([user("alice", "Alicia")]));
  expect(savedShown()).toBe(false);
});

it("keeps Refresh off during a save", async () => {
  const s = server();
  await typeFor(s, "Alicia");
  await fireEvent.submit(save().closest("form")!);
  expect(button(REFRESH).disabled).toBe(true);
  await s.answer(1, saidOk);
  expect(button(REFRESH).disabled).toBe(false);
});

it("brings the focus back to the rename button of that user after a save", async () => {
  const s = server();
  await typeFor(s, "Alicia");
  await fireEvent.submit(save().closest("form")!);
  await s.answer(1, saidOk);
  await s.answer(2, done([user("alice", "Alicia"), BOB]));
  expect(document.activeElement).toBe(renames()[0]);
});

it("brings the focus back by the id of the user after a reconnect rebuilt the list", async () => {
  const s = server();
  await typeFor(s, "Alicia");
  await fireEvent.submit(save().closest("form")!);
  s.app.link = { ...s.app.link, phase: "waiting" };
  await tick();
  s.app.reconnected(AGENTS);
  await tick();
  await s.answer(1, saidOk);
  await s.answer(s.calls.length - 1, done([user("alice", "Alicia"), BOB]));
  expect(document.activeElement).toBe(renames()[0]);
});

it("says that the user is missing once, when it is refused and gone", async () => {
  const s = server();
  await typeFor(s, "Alicia");
  await fireEvent.submit(save().closest("form")!);
  await s.answer(1, { kind: "refused", reason: "unknown_user" });
  await s.answer(2, done([BOB]));
  expect(alerts()).toEqual([t.missing]);
  expect(field()!.value).toBe("Alicia");
});

it("keeps the draft on a refusal and reads again", async () => {
  const s = server();
  await typeFor(s, "Alicia");
  await fireEvent.submit(save().closest("form")!);
  await s.answer(1, { kind: "refused", reason: "invalid_name" });
  expect(alerts()).toEqual([t.invalid]);
  expect(field()!.value).toBe("Alicia");
  expect(s.calls.at(-1)).toEqual(READ);
  await s.answer(2, done([ALICE]));
  expect(field()!.value).toBe("Alicia");
});

it("says that the user is missing when the refusal is unknown_user", async () => {
  const s = server();
  await typeFor(s, "Alicia");
  await fireEvent.submit(save().closest("form")!);
  await s.answer(1, { kind: "refused", reason: "unknown_user" });
  expect(alerts()).toEqual([t.missing]);
});

it("keeps the unsent name on an unconfirmed save, and never sends it again", async () => {
  const s = server();
  await typeFor(s, "Alicia");
  await fireEvent.submit(save().closest("form")!);
  await s.answer(1, { kind: "unconfirmed" });
  expect(field()).toBeNull();
  expect(alerts()).toEqual([t.unconfirmed]);
  expect(dialog()!.textContent).toContain(t.submitted("Alicia", "alice"));
  expect(s.app.reconnect).toHaveBeenCalledTimes(1);
  expect(s.calls.filter(([event]) => event === "rename_user")).toHaveLength(1);
  expect(renames().every((rename) => rename.disabled)).toBe(true);
  await fireEvent.click(button(REFRESH));
  expect(alerts()).toEqual([t.unconfirmed]);
  await s.answer(s.calls.length - 1, done([ALICE]));
  await fireEvent.click(button(t.dismiss));
  expect(alerts()).toEqual([]);
  expect(renames()[0]!.disabled).toBe(false);
});

it("waits during a save that loses the connection, and then shows the note", async () => {
  const s = server();
  await typeFor(s, "Alicia");
  await fireEvent.submit(save().closest("form")!);
  s.app.link = { ...s.app.link, phase: "waiting" };
  await tick();
  expect(status()).toBe(en.connection.waiting);
  await s.answer(1, { kind: "unconfirmed" });
  expect(alerts()).toEqual([t.unconfirmed]);
  expect(s.calls.filter(([event]) => event === "rename_user")).toHaveLength(1);
});

it("keeps the window open during a save: Close is off and Escape is refused", async () => {
  const s = server();
  await typeFor(s, "Alicia");
  await fireEvent.submit(save().closest("form")!);
  expect(button(en.agent.close).disabled).toBe(true);
  const cancel = new Event("cancel", { cancelable: true });
  dialog()!.dispatchEvent(cancel);
  expect(cancel.defaultPrevented).toBe(true);
  await s.answer(1, saidOk);
  expect(button(en.agent.close).disabled).toBe(false);
});

it.each([
  ["blank", "   ", null],
  ["a control character", "A\u0001", t.invalid],
  ["65 characters", "a".repeat(65), t.invalid],
  ["64 characters", "a".repeat(64), null],
  ["64 family emoji", "👨‍👩‍👧".repeat(64), null],
])("allows a name of %s only when it is right", async (_what, typed, words) => {
  const s = server();
  await typeFor(s, typed);
  expect(save().disabled).toBe(words !== null || typed.trim() === "");
  expect(alerts()).toEqual(words === null ? [] : [words]);
});

it("does not save the same name with spaces around it", async () => {
  const s = server();
  await typeFor(s, "  Alice  ");
  expect(save().disabled).toBe(true);
});

it("does not save while a refresh is in flight", async () => {
  const s = server();
  await typeFor(s, "Alicia");
  await fireEvent.click(button(REFRESH));
  expect(save().disabled).toBe(true);
  await s.answer(1, done([ALICE]));
  expect(save().disabled).toBe(false);
});

it("does not save a user who has disappeared from the list, and keeps the draft", async () => {
  const s = server();
  await typeFor(s, "Alicia");
  await fireEvent.click(button(REFRESH));
  await s.answer(1, done([BOB]));
  expect(alerts()).toEqual([t.missing]);
  expect(field()!.value).toBe("Alicia");
  expect(dialog()!.textContent).toContain(t.warning);
  expect(save().disabled).toBe(true);
});

it("keeps the draft through a refresh and a reconnect", async () => {
  const s = server();
  await typeFor(s, "Alicia");
  await fireEvent.click(button(REFRESH));
  await s.answer(1, done([ALICE]));
  expect(field()!.value).toBe("Alicia");
  s.app.link = { ...s.app.link, phase: "waiting" };
  await tick();
  expect(field()).toBeNull();
  s.app.reconnected(AGENTS);
  await tick();
  await s.answer(s.calls.length - 1, done([ALICE]));
  expect(field()!.value).toBe("Alicia");
});

it("reads the other person's new name after a reconnect, and keeps the draft", async () => {
  const s = server();
  await typeFor(s, "My draft");
  s.app.link = { ...s.app.link, phase: "waiting" };
  await tick();
  s.app.reconnected(AGENTS);
  await tick();
  await s.answer(s.calls.length - 1, done([user("alice", "Someone else's name")]));
  expect(field()!.value).toBe("My draft");
  expect(dialog()!.textContent).toContain(t.current("Someone else's name"));
});

it("moves the focus to the field, and back to the button after a cancel", async () => {
  const s = server();
  await typeFor(s, "Alicia");
  expect(document.activeElement).toBe(field());
  await fireEvent.click(button(en.matters.cancel));
  await tick();
  await tick();
  expect(document.activeElement).toBe(renames()[0]);
});

it("closes the window and forgets its draft when the role is lost, and does not reopen it", async () => {
  const s = server();
  await typeFor(s, "Alicia");
  s.app.operator = false;
  await tick();
  expect([dialog(), opener()]).toEqual([null, null]);
  s.app.operator = true;
  await tick();
  expect(dialog()).toBeNull();
  await open();
  await s.answer(s.calls.length - 1, done([ALICE]));
  expect(field()).toBeNull();
  expect(renames()[0]!.disabled).toBe(false);
});

it("reads the rows and the names as the server sends them, with no byte limit", () => {
  expect(listingOf(null)).toBeNull();
  expect(listingOf([{ ...ALICE, role: "owner" }])).toEqual({ rows: [], partial: true });
  expect(listingOf([ALICE])).toEqual({
    rows: [{ id: "alice", name: "Alice", role: "operator" }],
    partial: false,
  });
  expect(nameProblem("a".repeat(64))).toBeNull();
  expect(nameProblem("👨‍👩‍👧".repeat(64))).toBeNull();
  expect(nameProblem(" \u0001 ")).toBe("control");
  expect(nameProblem("   ")).toBe("blank");
});

import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import {
  Connection,
  type Outcome,
  type PushReply,
  type TransportHandlers,
} from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";
import { changeMedia } from "./setup";

const t = en.agentConversations;
const DISMISS = en.deskReset.close;
const CANCEL = en.matters.cancel;
const CAP = { action_marker: "v1" };
const AGENTS: Events = [["snapshot", { agents: { a: wire("a"), b: wire("b") } }]];
const OLD = "old-1234-opaque";
const NEW = "new-1234-opaque";
const talk = (conversation_id: string, participants = ["a", "b"]) => ({
  conversation_id,
  participants,
  status: "open",
  started_at: "2026-12-29T01:01:01Z",
  turns: 1,
});
const closed = { ...talk(OLD), status: "closed", close_reason: "peer_closed" };
const body = (conversations: unknown, partial = false) => ({
  conversations,
  conversations_incomplete: partial,
});
const done = (reply: Json = {}): Outcome => ({ kind: "done", reply });
const refused = (reason: string): Outcome => ({ kind: "refused", reason });
const listed = (rows: unknown = [talk(NEW), talk(OLD)], partial = false) =>
  done(body(rows, partial));
const flush = async () => {
  await Promise.resolve();
  await tick();
};
const list = () => screen.getByRole("dialog", { name: t.title });
const confirm = () => screen.getByRole("dialog", { name: t.closeConversation });
const button = (name: string, where: HTMLElement = document.body) =>
  within(where).getByRole<HTMLButtonElement>("button", { name });
const click = (name: string, where?: HTMLElement) => fireEvent.click(button(name, where));
const read = () => click(t.refresh, list());
const asking = () => click(t.closeConversation, list());
const rows = () => within(list()).queryAllByRole("listitem");
const actions = () => within(list()).queryAllByRole("button", { name: t.closeConversation });
const open = () => click(t.title);

let stop: (() => void) | undefined;
beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(() => {
  cleanup();
  stop?.();
  stop = undefined;
  vi.useRealTimers();
  changeMedia();
});

function server(operator = true) {
  const app = new FakeApp("", AGENTS, operator ? CAP : {});
  app.operator = operator;
  const waits: ((outcome: Outcome) => void)[] = [];
  app.request.mockImplementation(() => new Promise((resolve) => waits.push(resolve)));
  render(Root, { app: app.app });
  return {
    app,
    calls: app.request.mock.calls,
    async answer(index: number, outcome: Outcome): Promise<void> {
      waits[index]!(outcome);
      await flush();
    },
  };
}

it("offers neither control nor request to a viewer, even without a desk list", async () => {
  const viewer = server(false);
  expect(screen.queryByRole("button", { name: t.title })).toBeNull();
  expect(screen.queryByRole("dialog", { name: t.title })).toBeNull();
  expect(viewer.calls).toEqual([]);
  viewer.app.operator = true;
  await tick();
  await open();
  expect(viewer.calls).toEqual([["list_conversations", {}]]);
});

it("puts the opener under Actions and order on a narrow viewport", async () => {
  changeMedia("640px");
  const s = server();
  expect(screen.queryByRole("button", { name: t.title })).toBeNull();
  await click("Actions and order");
  await open();
  expect(s.calls).toEqual([["list_conversations", {}]]);
});

it("reads again while loading, keeps the latest answer, and keeps rows during a refresh", async () => {
  const s = server();
  await open();
  expect(list().textContent).toContain(t.loading);
  await read();
  expect(s.calls).toEqual([
    ["list_conversations", {}],
    ["list_conversations", {}],
  ]);
  await s.answer(1, listed([talk(NEW)]));
  await s.answer(0, listed([talk(OLD)]));
  expect(rows().map((row) => row.textContent)).toEqual([expect.stringContaining(NEW.slice(0, 8))]);
  await read();
  expect(rows()).toHaveLength(1);
  await s.answer(2, listed([]));
  expect(list().textContent).toContain(t.noOpen);
  await fireEvent.click(within(list()).getByRole("checkbox", { name: t.showClosed }));
  expect(list().textContent).toContain(t.none);
});

it("discards a pending read after dismissal, role loss, and leaving the page", async () => {
  const s = server();
  await open();
  await click(DISMISS, list());
  await s.answer(0, listed());
  await open();
  expect(list().textContent).toContain(t.loading);
  s.app.operator = false;
  await tick();
  await s.answer(1, listed());
  expect(screen.queryByRole("dialog", { name: t.title })).toBeNull();
  expect(screen.queryByRole("button", { name: t.title })).toBeNull();
  s.app.operator = true;
  await tick();
  expect(screen.queryByRole("dialog", { name: t.title })).toBeNull();
  await open();
  await s.answer(2, listed([talk(NEW)]));
  await asking();
  s.app.router.place = { ...s.app.router.place, desk: "other" };
  await tick();
  expect(screen.queryAllByRole("dialog")).toHaveLength(0);
});

it("drops an answer from before reconnect even while the next read waits", async () => {
  const s = server();
  await open();
  s.app.reconnected(AGENTS);
  await tick();
  expect(s.calls).toEqual([
    ["list_conversations", {}],
    ["list_conversations", {}],
  ]);
  await s.answer(0, listed([talk(OLD)]));
  expect(list().textContent).toContain(t.loading);
  await s.answer(1, listed([talk(NEW)]));
  expect(rows()[0]!.textContent).toContain(NEW.slice(0, 8));
});

it("discards a close answer and both dialogs when the operator role ends", async () => {
  const s = server();
  await open();
  await s.answer(0, listed([talk(OLD)]));
  await asking();
  await click(t.closeConversation, confirm());
  s.app.operator = false;
  await tick();
  expect(screen.queryAllByRole("dialog")).toHaveLength(0);
  await s.answer(1, done());
  expect(s.calls).toHaveLength(2);
});

it.each([
  ["en", "Started"],
  ["ja", "開始"],
] as const)(
  "labels the start time in %s and omits a timestamp it cannot read",
  async (locale, prefix) => {
    i18n.locale = locale;
    const words = i18n.t.agentConversations;
    const serverOf = server();
    await click(words.title);
    const valid = talk(NEW);
    await serverOf.answer(0, listed([valid, { ...talk(OLD), started_at: "unknown date" }]));
    const dialog = screen.getByRole("dialog", { name: words.title });
    const [readable, unreadable] = within(dialog).getAllByRole("listitem");
    const start = prefix + " " + i18n.moment(valid.started_at);
    expect(readable!.textContent).toContain(start);
    expect(readable!.querySelector(".started")?.textContent).toBe(start);
    expect(unreadable!.textContent).not.toContain(prefix);
    expect(unreadable!.textContent).toContain(OLD.slice(0, 8));
  },
);

it("keeps server order, resolves names and hides only closed rows", async () => {
  const s = server();
  await open();
  await s.answer(
    0,
    listed(
      [
        talk(NEW),
        talk(OLD),
        {
          ...talk("third-22-opaque", ["a", "ghost"]),
          status: "closed",
          close_reason: "desk_moved",
          started_at: "not a date",
        },
        { ...closed, conversation_id: "fourth-3-opaque" },
      ],
      true,
    ),
  );
  expect(list().textContent).toContain(t.partial);
  expect(list().textContent).toContain(t.hidden(2));
  expect(rows().map((row) => row.textContent)).toEqual([
    expect.stringContaining("A · B"),
    expect.stringContaining("A · B"),
  ]);
  expect(rows()[0]!.textContent).toContain(NEW.slice(0, 8));
  expect(rows()[1]!.textContent).toContain(OLD.slice(0, 8));
  await fireEvent.click(within(list()).getByRole("checkbox", { name: t.showClosed }));
  expect(s.calls).toHaveLength(1);
  expect(rows()[2]!.textContent).toContain("A · ghost");
  expect(rows()[2]!.textContent).not.toContain("not a date");
  expect(rows()[2]!.textContent).not.toContain(t.peerClosed);
  expect(rows()[3]!.textContent).toContain(t.peerClosed);
  expect(actions()).toHaveLength(2);
  await click(DISMISS, list());
  await open();
  expect(within(list()).getByRole<HTMLInputElement>("checkbox").checked).toBe(false);
});

it.each([
  ["record", "not a row"],
  ["id", { ...talk(OLD), conversation_id: "" }],
  ["array", { ...talk(OLD), participants: "a" }],
  ["no participants", talk(OLD, [])],
  ["participant id", talk(OLD, [""])],
  ["status", { ...talk(OLD), status: "anything" }],
  ["start time", { ...talk(OLD), started_at: 1 }],
  ["number", { ...talk(OLD), turns: "1" }],
  ["finite number", { ...talk(OLD), turns: Infinity }],
])("omits a malformed %s, even in an otherwise complete list", async (_field, invalid) => {
  const s = server();
  await open();
  await s.answer(0, listed([invalid]));
  expect(list().textContent).toContain(t.partial);
  expect(list().textContent).not.toContain(t.noOpen);
  expect(rows()).toHaveLength(0);
  expect(actions()).toHaveLength(0);
  await read();
  await s.answer(1, listed([talk(NEW), invalid]));
  expect(actions()).toHaveLength(1);
});

it("keeps one action per ID if the server repeats a row", async () => {
  const s = server();
  await open();
  await s.answer(0, listed([talk(OLD), talk(OLD, ["other"])]));
  expect(list().textContent).toContain(t.partial);
  expect(actions()).toHaveLength(1);
  await asking();
  expect(confirm().textContent).toContain("A · B");
});

it.each([done(), listed({}), refused("forbidden"), { kind: "unconfirmed" }] as Outcome[])(
  "shows a load error over the previous list for $kind",
  async (outcome) => {
    const s = server();
    await open();
    await s.answer(0, listed());
    await read();
    await s.answer(1, outcome);
    expect(within(list()).getByRole("alert").textContent).toBe(t.loadError);
    expect(rows()).toHaveLength(0);
    expect(button(t.refresh, list()).disabled).toBe(false);
    expect(s.app.reconnect).not.toHaveBeenCalled();
  },
);

it("cancels without a change and keeps the offered participants and ID through a refresh", async () => {
  const s = server();
  await open();
  await s.answer(0, listed([talk(OLD)]));
  await asking();
  await click(CANCEL, confirm());
  expect(s.calls).toEqual([["list_conversations", {}]]);
  await read();
  await asking();
  await s.answer(1, listed([talk(NEW), talk(OLD, ["b", "ghost"])]));
  expect(confirm().textContent).toContain(OLD);
  expect(confirm().textContent).toContain("A · B");
  expect(confirm().textContent).not.toContain("ghost");
  await click(t.closeConversation, confirm());
  expect(s.calls[2]).toEqual(["close_conversation", { conversation_id: OLD }]);
});

it("blocks a second press and dismissal while a close waits", async () => {
  const s = server();
  await open();
  await s.answer(0, listed([talk(NEW)]));
  await asking();
  const go = button(t.closeConversation, confirm());
  go.click();
  go.click();
  await tick();
  expect(s.calls).toEqual([
    ["list_conversations", {}],
    [
      "close_conversation",
      {
        conversation_id: NEW,
      },
    ],
  ]);
  expect(go.disabled).toBe(true);
  expect(button(CANCEL, confirm()).disabled).toBe(true);
  expect(confirm().textContent).toContain(t.closing);
  const escape = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
  document.dispatchEvent(escape);
  expect(escape.defaultPrevented).toBe(true);
  const outside = { isPrimary: true, button: 0, clientX: 800, clientY: 800 };
  await fireEvent.pointerDown(confirm(), outside);
  await fireEvent.click(confirm(), outside);
  expect(confirm()).toBeTruthy();
});

it.each([done(), refused("conversation_closed"), refused("unknown_conversation_id")])(
  "dismisses for $kind $reason and uses the fresh list",
  async (outcome) => {
    const s = server();
    await open();
    await s.answer(0, listed([talk(OLD), talk(NEW)]));
    await fireEvent.click(within(list()).getByRole("checkbox", { name: t.showClosed }));
    await fireEvent.click(actions()[0]!);
    await click(t.closeConversation, confirm());
    await s.answer(1, outcome);
    expect(screen.queryByRole("dialog", { name: t.closeConversation })).toBeNull();
    expect(s.calls[2]).toEqual(["list_conversations", {}]);
    await s.answer(2, listed([closed, talk(NEW)]));
    expect(rows()[0]!.textContent).toContain(t.peerClosed);
    expect(actions()).toHaveLength(1);
  },
);

it("shows a refusal, reads on the same connection, and retries only on a press", async () => {
  const s = server();
  await open();
  await s.answer(0, listed([talk(OLD)]));
  await asking();
  await click(t.closeConversation, confirm());
  await s.answer(1, refused("forbidden"));
  expect(within(confirm()).getByRole("alert").textContent).toBe(t.refused(en.reasons.forbidden!));
  expect(s.calls[2]).toEqual(["list_conversations", {}]);
  await s.answer(2, listed([talk(NEW)]));
  expect(s.calls).toHaveLength(3);
  await click(t.closeConversation, confirm());
  expect(s.calls[3]).toEqual(["close_conversation", { conversation_id: OLD }]);
  // An alert that stays with the same words is not announced again.
  expect(within(confirm()).queryByRole("alert")).toBeNull();
  await s.answer(3, refused("forbidden"));
  expect(within(confirm()).getByRole("alert").textContent).toBe(t.refused(en.reasons.forbidden!));
});

type Push = { event: string; answer: (reply: PushReply) => void };

async function connected() {
  vi.useFakeTimers();
  const app = new FakeApp("", AGENTS, CAP);
  const transports: { handlers: TransportHandlers; requests: Push[] }[] = [];
  const connection = new Connection({
    open: (_ticket, handlers) => {
      const requests: Push[] = [];
      transports.push({ handlers, requests });
      return {
        offer: () => "sent",
        close: () => {},
        push: (event, _payload, timeout) =>
          new Promise((resolve) => {
            const timer = setTimeout(() => resolve({ kind: "timeout" }), timeout);
            requests.push({
              event,
              answer: (reply) => {
                clearTimeout(timer);
                resolve(reply);
              },
            });
          }),
      };
    },
    fetchTicket: async () => ({ kind: "ticket", ticket: "t" }),
    onChange: (view) => {
      if (view.phase === "live" && app.link.phase !== "live") app.generation += 1;
      app.link = view;
    },
    onUnauthorized: () => {},
    random: () => 0,
  });
  vi.spyOn(app.app, "channel").mockImplementation(() => connection.channel());
  vi.spyOn(app, "change").mockImplementation((event, payload) => connection.change(event, payload));
  const finishJoining = async () => {
    await vi.advanceTimersByTimeAsync(0);
    const { handlers } = transports.at(-1)!;
    handlers.joined(CAP);
    for (const [event, payload] of AGENTS) handlers.event(event, payload);
    await vi.advanceTimersByTimeAsync(1_000);
    await flush();
  };
  stop = () => connection.stop();
  connection.start();
  await finishJoining();
  render(Root, { app: app.app });
  await open();
  const first = transports[0]!;
  first.requests[0]!.answer({ kind: "ok", reply: body([talk(OLD)]) });
  await vi.advanceTimersByTimeAsync(0);
  await asking();
  return { first, transports, finishJoining };
}

async function refusedClose() {
  const s = await connected();
  await click(t.closeConversation, confirm());
  s.first.requests[1]!.answer({ kind: "error", reply: { reason: "forbidden" } });
  await vi.advanceTimersByTimeAsync(0);
  s.first.requests[2]!.answer({ kind: "ok", reply: body([talk(OLD)]) });
  await vi.advanceTimersByTimeAsync(0);
  expect(button(t.closeConversation, confirm()).disabled).toBe(false);
  expect(within(confirm()).queryByText(t.chooseAgain)).toBeNull();
  return s;
}

it("requires a fresh choice from the moment a refused close loses its connection", async () => {
  const s = await refusedClose();
  const check = () => {
    expect(
      within(confirm())
        .getAllByRole("alert")
        .map((el) => el.textContent),
    ).toEqual([t.refused(en.reasons.forbidden!), t.chooseAgain]);
    expect(button(t.closeConversation, confirm()).disabled).toBe(true);
    expect(button(CANCEL, confirm()).disabled).toBe(false);
    expect(document.activeElement).toBe(button(CANCEL, confirm()));
  };
  button(CANCEL, confirm()).focus();
  s.first.handlers.ended();
  await flush();
  check();
  await vi.advanceTimersByTimeAsync(1_000);
  await s.finishJoining();
  const requests = s.transports[1]!.requests;
  requests[0]!.answer({ kind: "ok", reply: body([talk(NEW)]) });
  await vi.advanceTimersByTimeAsync(0);
  check();
  expect(requests.map(({ event }) => event)).toEqual(["list_conversations"]);
  await click(CANCEL, confirm());
  await asking();
  await click(t.closeConversation, confirm());
  expect(requests[1]!.event).toBe("close_conversation");
});

it("does not suggest choosing again while retrying or after an unconfirmed retry", async () => {
  const s = await refusedClose();
  await click(t.closeConversation, confirm());
  expect(within(confirm()).queryByText(t.chooseAgain)).toBeNull();
  s.first.handlers.ended();
  await vi.advanceTimersByTimeAsync(0);
  expect(within(confirm()).getByRole("alert").textContent).toBe(t.unconfirmed);
  expect(within(confirm()).queryByText(t.chooseAgain)).toBeNull();
});

it("dismisses an unsent confirmation on disconnect and reads on the next connection", async () => {
  const s = await connected();
  s.first.handlers.ended();
  await flush();
  expect(screen.queryByRole("dialog", { name: t.closeConversation })).toBeNull();
  expect(list().textContent).toContain(en.connection.waiting);
  expect(actions()).toHaveLength(0);
  expect(s.first.requests.map(({ event }) => event)).toEqual(["list_conversations"]);
  await vi.advanceTimersByTimeAsync(1_000);
  await s.finishJoining();
  expect(s.transports[1]!.requests.map(({ event }) => event)).toEqual(["list_conversations"]);
});

it.each(["timeout", "disconnect"])(
  "reports a %s and reads once on the new connection",
  async (how) => {
    const s = await connected();
    await click(t.closeConversation, confirm());
    if (how === "disconnect") {
      s.first.handlers.ended();
      await flush();
      expect(s.transports).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(1_000);
    } else {
      await vi.advanceTimersByTimeAsync(10_000);
    }
    expect(s.transports).toHaveLength(2);
    await s.finishJoining();
    expect(s.first.requests.map(({ event }) => event)).toEqual([
      "list_conversations",
      "close_conversation",
    ]);
    const second = s.transports[1]!;
    expect(second.requests.map(({ event }) => event)).toEqual(["list_conversations"]);
    second.requests[0]!.answer({ kind: "ok", reply: body([closed, talk(NEW)]) });
    await vi.advanceTimersByTimeAsync(0);
    expect(within(confirm()).getByRole("alert").textContent).toBe(t.unconfirmed);
    expect(within(confirm()).queryByText(t.chooseAgain)).toBeNull();
    expect(
      within(confirm())
        .getAllByRole("button")
        .map((item) => item.textContent?.trim()),
    ).toEqual([DISMISS]);
    await click(DISMISS, confirm());
    expect(rows()).toHaveLength(1);
    expect(rows()[0]!.textContent).toContain(NEW.slice(0, 8));
  },
);

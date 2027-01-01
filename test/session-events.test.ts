// Session events on one connection and for one submitted agent id.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { ja } from "../src/i18n/ja";
import type { Outcome } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { at, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";

const t = en.sessionEvents;
const start: Events = [
  ["snapshot", { agents: { a: wire("a"), b: wire("b") } }],
  [
    "rooms_snapshot",
    {
      rooms: [
        { id: "r1", name: "One" },
        { id: "r2", name: "Two" },
      ],
      memberships: { a: "r1", b: "r2" },
    },
  ],
];
const event = (kind: string, details?: unknown, trigger?: unknown) => ({
  kind,
  at: at(1),
  details,
  trigger,
});
const done = (events: unknown, extra: Json = {}): Outcome => ({
  kind: "done",
  reply: { events, ...extra },
});
const row = event("resume_fired");
const windowOf = () => screen.getByRole("dialog", { name: t.title });
const click = async (name: string, parent = document.body) => {
  if (name === t.title && parent === document.body) {
    const menu = screen.getByRole("button", { name: en.menu });
    if (menu.getAttribute("aria-expanded") !== "true") await fireEvent.click(menu);
  }
  await fireEvent.click(within(parent).getByRole("button", { name }));
};
const change = (id: string) =>
  fireEvent.input(screen.getByLabelText(t.id), { target: { value: id } });
const refresh = () => click(en.agentConversations.refresh, windowOf());
const rows = () =>
  within(windowOf())
    .queryAllByRole("listitem")
    .map((el) => el.textContent!);
const show = async (id = "gone") => {
  await change(id);
  await click(t.show);
};

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

function server(path = "") {
  const app = new FakeApp(path, start, { action_marker: "v1" });
  const pending: ((outcome: Outcome) => void)[] = [];
  app.request.mockImplementation((name) =>
    name === "list_session_events"
      ? new Promise((resolve) => pending.push(resolve))
      : Promise.resolve({ kind: "done", reply: {} }),
  );
  render(Root, { app: app.app });
  return {
    app,
    calls: app.request.mock.calls,
    async reply(n: number, result: Outcome) {
      pending[n]!(result);
      await tick();
    },
  };
}

it("opens over Settings without applying the draft and closes even during a read", async () => {
  const { calls, reply } = server("#/agent/a");
  await click(en.settings.title);
  const settings = screen.getByRole("dialog", { name: en.settings.heading("A") });
  const move = within(settings).getByLabelText<HTMLSelectElement>(en.settings.moveTo);
  await fireEvent.change(move, { target: { value: "r2" } });
  await click(t.title, settings);
  expect(within(windowOf()).queryByLabelText(t.id)).toBeNull();
  expect(screen.getByText("A (a)")).toBeTruthy();
  expect(calls.filter(([name]) => name === "list_session_events")).toEqual([
    ["list_session_events", { agent_id: "a" }],
  ]);
  expect(calls.some(([name]) => name === "move_agent")).toBe(false);
  await click(en.agent.close, windowOf());
  expect(move.value).toBe("r2");
  await click(t.title, settings);
  await reply(1, done([]));
  await reply(0, done([row]));
  expect(rows()).toEqual([]);
  expect(screen.getByText(t.empty)).toBeTruthy();
});

it("cannot open session events while Settings sends a move", async () => {
  const { app, calls } = server("#/agent/a");
  await click(en.settings.title);
  const settings = screen.getByRole("dialog", { name: en.settings.heading("A") });
  app.request.mockResolvedValueOnce({
    kind: "done",
    reply: { member_count: 1, closing_count: 0 },
  });
  const move = within(settings).getByLabelText(en.settings.moveTo);
  await fireEvent.change(move, { target: { value: "r2" } });
  app.request.mockImplementationOnce(() => new Promise(() => {}));
  await click(en.settings.apply, settings);
  expect(calls.at(-1)?.[0]).toBe("move_agent");
  const button = within(settings).getByRole("button", { name: t.title });
  expect(button.matches(":disabled")).toBe(true);
  await fireEvent.click(button);
  expect(screen.queryByRole("dialog", { name: t.title })).toBeNull();
  expect(calls.some(([name]) => name === "list_session_events")).toBe(false);
});

it("reads deleted and unknown ids, keeping only the latest submitted query", async () => {
  const { app, calls, reply } = server();
  app.push(["agent_deleted", { agent_id: "gone" }]);
  await click(t.title);
  expect(calls).toEqual([]);
  expect(screen.getByText(t.note).getAttribute("popover")).toBe("auto");
  await change("   ");
  expect(screen.getByRole<HTMLButtonElement>("button", { name: t.show }).disabled).toBe(true);
  await show(" gone ");
  await change("another");
  await refresh();
  await reply(1, done([row]));
  await reply(0, done([]));
  expect(rows()[0]).toContain("Resume note queued");
  await click(t.show);
  expect(rows()).toEqual([]);
  expect(screen.getByText("another")).toBeTruthy();
  await refresh();
  await show("new");
  await reply(4, done([]));
  await reply(3, done([row]));
  await reply(2, { kind: "unconfirmed" });
  expect(screen.getByText(t.empty)).toBeTruthy();
  expect(calls).toEqual(
    ["gone", "gone", "another", "another", "new"].map((agent_id) => [
      "list_session_events",
      { agent_id },
    ]),
  );
});

it("re-reads on this agent's reset and reconnect and forgets rows on loss of access", async () => {
  const { app, calls, reply } = server();
  await click(t.title);
  await show("a");
  const reset = { agent_id: "a", mode: "new", request_id: "r" };
  app.push(["session_reset_started", { ...reset, agent_id: "b" }]);
  app.push(["session_reset_failed", { ...reset, request_id: "older" }]);
  await tick();
  expect(calls).toHaveLength(1);
  app.push(["session_reset_started", reset]);
  await tick();
  await reply(1, done([]));
  expect(screen.getByText(t.empty)).toBeTruthy();
  app.push(["session_reset_completed", reset]);
  await tick();
  expect(screen.queryByText(t.empty)).toBeNull();
  await reply(2, done([row]));
  await reply(0, done([]));
  app.push(["session_reset_failed", { ...reset, request_id: "another" }]);
  await tick();
  expect(calls).toHaveLength(3);
  expect(rows()).toHaveLength(1);
  await refresh();
  app.link = { ...app.link, phase: "waiting" };
  await tick();
  expect(rows()).toEqual([]);
  expect(within(windowOf()).getByText(en.connection.waiting)).toBeTruthy();
  app.reconnected(start);
  await tick();
  await reply(4, done([row]));
  await reply(3, done([]));
  expect(rows()).toHaveLength(1);
  await refresh();
  app.operator = false;
  await tick();
  await reply(5, done([row]));
  expect(screen.queryByText(t.title)).toBeNull();
  app.operator = true;
  await tick();
  expect(screen.queryByRole("dialog", { name: t.title })).toBeNull();
  await click(t.title);
  expect(rows()).toEqual([]);
  expect(calls).toHaveLength(6);
});

it("drops visible rows offline and re-reads even on a reconnect in one tick", async () => {
  const { app, calls, reply } = server();
  await click(t.title);
  await show();
  await reply(0, done([event("compact_boundary", null, "toString")]));
  expect(rows()[0]).toMatch(/ · toString$/);
  app.reconnected(start);
  await tick();
  expect(rows()).toEqual([]);
  await reply(1, done([row]));
  expect(rows()).toHaveLength(1);
  app.link = { ...app.link, phase: "waiting" };
  await tick();
  expect(rows()).toEqual([]);
  const buttons = within(windowOf()).getAllByRole<HTMLButtonElement>("button");
  for (const name of [t.show, en.agentConversations.refresh])
    expect(buttons.find((button) => button.textContent?.trim() === name)?.disabled).toBe(true);
  expect(calls).toHaveLength(2);
  app.workspace.revoke();
  await tick();
  expect(screen.queryByRole("dialog", { name: t.title })).toBeNull();
});

it("distinguishes partial results, failure, disconnection and a complete empty list", async () => {
  const { app, reply } = server();
  await click(t.title);
  await show();
  await reply(0, done([], { events_incomplete: true }));
  expect(screen.getByText(t.partial)).toBeTruthy();
  expect(screen.queryByText(t.empty)).toBeNull();
  const failures: Outcome[] = [
    done({}),
    done([], { events_incomplete: null }),
    { kind: "refused", reason: "session_lifecycle_unavailable" },
    { kind: "unconfirmed" },
  ];
  for (const [i, value] of failures.entries()) {
    await refresh();
    expect(screen.getByText(en.clients.loading)).toBeTruthy();
    await reply(i + 1, value);
    expect(screen.getByText(t.failed)).toBeTruthy();
    expect(screen.queryByText(t.empty)).toBeNull();
    expect(screen.queryByText(t.partial)).toBeNull();
  }
  expect(app.reconnect).not.toHaveBeenCalled();
});

it("keeps all kinds in order, including duplicates, and limits triggers to compaction", async () => {
  const { reply } = server();
  await click(t.title);
  await show();
  const kinds =
    "compacting compact_boundary compact_failed resume_reserved resume_fired threshold_notice conversation_reset permission_requested permission_applied permission_failed disconnected reconnecting reconnected session_reset_started session_reset_completed compacting".split(
      " ",
    );
  await reply(
    0,
    done(
      kinds.map((kind) =>
        event(kind, kind.startsWith("permission") ? { raw: "hidden" } : null, "manual"),
      ),
      { events_incomplete: true },
    ),
  );
  expect(screen.getByText(t.partial)).toBeTruthy();
  for (const [locale, words] of [
    ["en", t],
    ["ja", ja.sessionEvents],
  ] as const) {
    i18n.locale = locale;
    await tick();
    const values = [...document.querySelectorAll("dialog li")].map((el) => el.textContent);
    expect(values).toEqual(
      kinds.map((kind) =>
        [
          new Date(at(1)).toLocaleString(locale),
          words.kinds[kind],
          kind === "compact_boundary" ? words.triggers.manual : null,
        ]
          .filter(Boolean)
          .join(" · "),
      ),
    );
  }
});

it("attributes only the six valid disconnect pairs", async () => {
  const { reply } = server();
  await click(t.title);
  await show();
  const valid = [
    "Operator / Stop",
    "Runner / Stop",
    "Agent itself / Stop",
    "Agent itself / Quota exhausted",
    "Agent itself / Crash",
    "Unplanned / Connection lost",
  ];
  const pairs = Object.entries(t.origin).flatMap(([origin, who]) =>
    Object.entries(t.reason).map(([reason, why]) => ({ origin, reason, label: who + " / " + why })),
  );
  await reply(0, done(pairs.map((pair) => event("disconnected", pair))));
  for (const [i, pair] of pairs.entries())
    expect(rows()[i]).toContain(valid.includes(pair.label) ? pair.label : t.unreadable);
});

it("shows a requester and a work title equal to their ids only once", async () => {
  const { app, reply } = server();
  app.push(["envelope", wire("b", { display_name: "b" })]);
  expect(app.link.lobby!.agents.get("b")?.displayName).toBe("b");
  await click(t.title);
  await show();
  const requested = event("session_reset_started", {
    origin: "director",
    requested_by: { kind: "agent", id: "b" },
    work_id: "job",
    work_title: "job",
  });
  await reply(0, done([requested]));
  expect(rows()[0]).toMatch(/Requested by b for job$/);
});

it("shows requester and work ids, keeping malformed and unknown rows as plain text", async () => {
  const { reply } = server();
  await click(t.title);
  await show();
  const director = { origin: "director", requested_by: { kind: "agent", id: "b" }, work_id: "w" };
  const reset = (more: Json) => event("session_reset_started", { ...director, ...more });
  await reply(
    0,
    done([
      reset({ work_title: "<em>job</em>" }),
      reset({}),
      event("session_reset_started", { origin: "operator" }),
      event("session_reset_started", { origin: "agent_self" }),
      reset({ requested_by: { kind: "user", id: "b" } }),
      reset({ work_id: "" }),
      reset({ work_title: 3 }),
      reset({ requested_by: null }),
      reset({ requested_by: { kind: "agent", id: "" } }),
      reset({ origin: "unknown" }),
      event("disconnected", false),
      null,
      event("toString"),
      event("<img>"),
      { at: "bad", kind: "compacting" },
      event("compact_boundary", null, false),
    ]),
  );
  const values = rows();
  expect(values[0]).toContain("Director / Requested by B (b) for <em>job</em> (w)");
  expect(values[1]).toContain("Requested by B (b) for w");
  expect(values[2]).toContain("Operator");
  expect(values[3]).toContain("Agent itself");
  expect(values).toHaveLength(16);
  for (const value of values.slice(4)) expect(value).toContain(t.unreadable);
  expect(values[13]).toContain("<img> · " + at(1));
  expect(values[14]).toContain("compacting · bad");
  expect(windowOf().querySelector("img,em")).toBeNull();
});

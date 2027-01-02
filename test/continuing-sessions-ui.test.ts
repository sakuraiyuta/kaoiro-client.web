import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";

const t = en.past;
const host = {
  host_id: "pc",
  personas: [{ id: "mio", name: "Mio", sprite_set: "mio" }],
  cwd_allowlist: ["/work"],
  capabilities: ["codex"],
};
const a = "pc.a";
const engine = "codex";
const agent = (more: Json = {}) => wire(a, { ext: { engine }, ...more });
const events = (more: Json = {}): Events => [
  ["snapshot", { agents: { [a]: agent(more) } }],
  ["hosts", { hosts: { pc: host } }],
  ["rooms_snapshot", { rooms: [{ id: "lobby", name: null }], memberships: {} }],
];
const report = (more: Json = {}): Events[number] => [
  "runner_sessions",
  { host_id: "pc", cwd: "/work", engine, sessions: [{ session_id: "past" }], ...more },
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

const button = (name: string, at: HTMLElement = document.body) =>
  within(at).getByRole<HTMLButtonElement>("button", { name });
const dialog = () => screen.getByRole("dialog", { name: t.older });
const confirmation = () => screen.queryByRole("dialog", { name: t.title });
const changes = (fake: FakeApp) =>
  fake.request.mock.calls.filter(([event]) => event === "resume_session" || event === "spawn");

async function open(more: Json = {}, directory: string | null = "/work") {
  const fake = new FakeApp("#/agent/pc.a", events(more), {
    restore_cwd: "v1",
    action_marker: "v1",
  });
  // The actual app derives this flag from the connection view.
  Object.defineProperty(fake, "operator", {
    get: () => fake.link.capabilities.action_marker === "v1",
  });
  fake.request.mockImplementation(async (event) => ({
    kind: "done",
    reply: event === "get_restore_cwd" && directory !== null ? { restore_cwd: directory } : {},
  }));
  render(Root, { app: fake.app });
  await fireEvent.click(button(en.settings.title));
  return fake;
}

async function pick(fake: FakeApp) {
  await fireEvent.click(button(t.older));
  fake.push(report());
  await tick();
  await fireEvent.click(within(dialog()).getByRole("radio", { name: "past" }));
  expect(changes(fake)).toEqual([]);
}

it("opens, reads the recorded scope and confirms a connected choice once", async () => {
  const fake = await open();
  await pick(fake);
  expect(fake.request.mock.calls).toEqual([
    ["get_restore_cwd", { agent_id: a }],
    ["enumerate_sessions", { host_id: "pc", engine, agent_id: a }],
  ]);
  const proceed = button(t.continue, dialog());
  proceed.click();
  proceed.click();
  await tick();
  expect(changes(fake)).toEqual([]);
  const asked = confirmation()!;
  for (const wording of [t.interruption, t.changes, t.terms, en.launch.restart.approvals])
    expect(within(asked).getByText(wording)).toBeTruthy();
  expect(within(asked).queryByText(t.engine(engine))).toBeNull();
  await fireEvent.click(button(en.matters.cancel, asked));
  expect(confirmation()).toBeNull();
  expect(changes(fake)).toEqual([]);
  await fireEvent.click(button(t.continue, dialog()));
  const send = button(t.continue, confirmation()!);
  send.click();
  send.click();
  await tick();
  expect(changes(fake)).toEqual([["resume_session", { agent_id: a, session_id: "past" }]]);
  expect(screen.queryByRole("dialog", { name: t.older })).toBeNull();
  expect(button(t.older).disabled).toBe(true);
});

it.each<[string, (fake: FakeApp) => void]>([
  [
    "the selected session becomes occupied",
    (fake) => {
      fake.push(["envelope", wire("pc.other", { session_id: "past" })]);
    },
  ],
  [
    "the agent disconnects",
    (fake) => {
      fake.push(["envelope", agent({ state: "disconnected", seq: 2 })]);
    },
  ],
  ["the client reconnects", (fake) => fake.reconnected(events())],
])("closes confirmation without sending when %s", async (_, change) => {
  const fake = await open();
  await pick(fake);
  await fireEvent.click(button(t.continue, dialog()));
  const send = button(t.continue, confirmation()!);
  change(fake);
  send.click();
  await tick();
  expect(confirmation()).toBeNull();
  expect(within(dialog()).getByText(t.changed)).toBeTruthy();
  expect(changes(fake)).toEqual([]);
  if (_ === "the selected session becomes occupied") {
    const occupied = within(dialog()).getByRole<HTMLInputElement>("radio", { name: /In use/ });
    expect([occupied.disabled, occupied.checked]).toEqual([true, false]);
  }
});

it("switches a disconnected agent with a known engine without a second dialog", async () => {
  const fake = await open({ state: "disconnected" });
  await pick(fake);
  await fireEvent.click(button(t.continue, dialog()));
  expect(confirmation()).toBeNull();
  expect(changes(fake)).toEqual([["resume_session", { agent_id: a, session_id: "past" }]]);
});

it("shows a grouped switch timeout and hides the previous reset success", async () => {
  vi.useFakeTimers();
  const fake = await open({ state: "disconnected" });
  const reset = { agent_id: a, mode: "new", request_id: "earlier", origin: "operator" };
  fake.push(["session_reset_started", reset], ["session_reset_completed", reset]);
  await tick();
  expect(screen.getByText(en.settings.lastResetDone)).toBeTruthy();

  await pick(fake);
  await fireEvent.click(button(t.continue, dialog()));
  expect(screen.queryByText(en.settings.lastResetDone)).toBeNull();
  fake.launches.skip(Symbol(), a, "Mio", "previous");
  vi.advanceTimersByTime(60_000);
  await tick();

  const group = screen.getByText(en.launch.group).closest<HTMLElement>(".note")!;
  expect(
    within(group).getByText(
      (text, node) => node?.parentElement === group && text.endsWith(t.unknown),
    ),
  ).toBeTruthy();
});

it("shows a new session's success after a finished switch", async () => {
  const fake = await open({ state: "disconnected" });
  await pick(fake);
  await fireEvent.click(button(t.continue, dialog()));
  fake.push([
    "envelope",
    agent({
      state: "idle",
      seq: 2,
      session_id: "past",
      ext: {
        engine,
        session_capabilities: { supports_session_reset: true, session_reset_modes: ["new"] },
      },
    }),
  ]);
  await tick();
  expect(screen.getAllByText(t.confirmed).length).toBeGreaterThan(0);

  await fireEvent.click(button(en.settings.newSession));
  const reset = screen.getByRole("dialog", { name: en.settings.newHeading("PC.A") });
  expect(screen.getAllByText(t.confirmed).length).toBeGreaterThan(0);
  await fireEvent.click(button(en.settings.start, reset));
  expect(fake.request).toHaveBeenCalledWith("session_reset", { agent_id: a, mode: "new" });
  await vi.waitFor(() => expect(screen.queryAllByText(t.confirmed)).toHaveLength(0));
  const run = { agent_id: a, mode: "new", request_id: "after-switch", origin: "operator" };
  fake.push(["session_reset_started", run], ["session_reset_completed", run]);
  await tick();
  expect(screen.getByText(en.settings.lastResetDone)).toBeTruthy();
});

it("keeps an unfinished switch and another agent's finished switch on reset", async () => {
  const fake = await open({
    ext: {
      engine,
      session_capabilities: { supports_session_reset: true, session_reset_modes: ["new"] },
    },
  });
  const other = "pc.b";
  fake.push(["envelope", wire(other, { state: "disconnected" })]);
  await fake.launches.switchSession(other, "pc", "older-b");
  fake.push(["envelope", wire(other, { seq: 2, state: "idle", session_id: "older-b" })]);
  await fake.launches.switchSession(a, "pc", "older-a");
  expect(fake.launches.notes.map(({ agentId, arrived }) => [agentId, arrived])).toEqual([
    [other, true],
    [a, false],
  ]);

  await fireEvent.click(button(en.settings.newSession));
  await fireEvent.click(button(en.settings.start));
  expect(fake.request).toHaveBeenCalledWith("session_reset", { agent_id: a, mode: "new" });
  await vi.waitFor(() =>
    expect(screen.queryByRole("dialog", { name: en.settings.newHeading("PC.A") })).toBeNull(),
  );
  expect(fake.launches.notes.map(({ agentId, arrived }) => [agentId, arrived])).toEqual([
    [other, true],
    [a, false],
  ]);
});

it("omits the delay hint from a switch note with a host refusal", async () => {
  const fake = await open({ state: "disconnected" });
  await pick(fake);
  await fireEvent.click(button(t.continue, dialog()));
  fake.push(["spawn_result", { agent_id: a, ok: false, reason: "already_running" }]);
  await tick();
  const [relay] = screen.getAllByText(t.passedOn);
  expect(relay?.closest(".note")?.textContent).toContain(en.launch.reports.already_running);
  expect(relay?.closest(".note")?.textContent).not.toContain("after you send the next message");
});

it("asks for the recorded engine of a disconnected agent and displays the answer", async () => {
  const fake = await open({ state: "disconnected", ext: {} });
  await fireEvent.click(button(t.older));
  expect(fake.request.mock.calls).toEqual([
    ["get_restore_cwd", { agent_id: a }],
    ["enumerate_sessions", { host_id: "pc", agent_id: a }],
  ]);
  for (const wrong of [
    { host_id: "other" },
    { cwd: "/else" },
    { engine: "" },
    { engine: undefined },
  ]) {
    fake.push(report(wrong));
    await tick();
    expect(within(dialog()).queryByRole("radio")).toBeNull();
  }
  fake.push(report());
  await tick();
  expect(within(dialog()).getByText(t.engine(engine))).toBeTruthy();
  await fireEvent.click(within(dialog()).getByRole("radio", { name: "past" }));
  await fireEvent.click(button(t.continue, dialog()));
  expect(confirmation()).toBeNull();
  expect(changes(fake)).toEqual([["resume_session", { agent_id: a, session_id: "past" }]]);
});

it("gives the missing-host reason even if the disconnected agent has no engine", async () => {
  const fake = await open({ state: "disconnected", ext: {} });
  fake.push(["hosts", { hosts: {} }]);
  await tick();
  expect(button(t.older).disabled).toBe(true);
  expect(screen.getAllByText(en.launch.noHost).length).toBeGreaterThan(0);
  expect(screen.queryByText(t.noEngine)).toBeNull();
  expect(fake.request).not.toHaveBeenCalled();
});

it("offers full ID disclosure only for the chosen summary", async () => {
  const fake = await open();
  await fireEvent.click(button(t.older));
  fake.push(
    report({
      sessions: [
        { session_id: "first-id", summary: "First saved session" },
        { session_id: "second-id", summary: "Second saved session" },
      ],
    }),
  );
  await tick();
  const list = within(dialog());
  expect(list.queryByText(t.id)).toBeNull();
  for (const summary of ["First saved session", "Second saved session"]) {
    await fireEvent.click(list.getByRole("radio", { name: summary }));
    const disclosure = list.getByText(t.id);
    expect(disclosure.closest("li")?.textContent).toContain(summary);
  }
});

it("shows no action or report to a viewer", async () => {
  const fake = new FakeApp("#/agent/pc.a", events(), {});
  fake.operator = false;
  render(Root, { app: fake.app });
  fake.push(report());
  await tick();
  expect(screen.queryByRole("button", { name: t.older })).toBeNull();
  expect(screen.queryByText(t.list)).toBeNull();
  expect(fake.request).not.toHaveBeenCalled();
});

it("explains a missing directory and never asks the host for a list", async () => {
  const fake = await open({}, null);
  await fireEvent.click(button(t.older));
  expect(within(dialog()).getByText(t.noDirectory)).toBeTruthy();
  expect(fake.request.mock.calls).toEqual([["get_restore_cwd", { agent_id: a }]]);
});

it("ignores list reports for another scope and marks a flagged empty list", async () => {
  const fake = await open();
  await fireEvent.click(button(t.older));
  for (const mismatch of [{ host_id: "other" }, { cwd: "/else" }, { engine: "muse" }]) {
    fake.push(report(mismatch));
    await tick();
    expect(within(dialog()).queryByRole("radio")).toBeNull();
    expect(within(dialog()).getByText(t.reading)).toBeTruthy();
  }
  fake.push(report({ sessions: [], truncated: true }));
  await tick();
  expect(within(dialog()).getByText(t.partial)).toBeTruthy();
  expect(within(dialog()).queryByText(t.empty)).toBeNull();
});

it("keeps summaries as plain text and times out the list separately from the request", async () => {
  vi.useFakeTimers();
  const fake = await open();
  await fireEvent.click(button(t.older));
  await vi.advanceTimersByTimeAsync(44_999);
  expect(within(dialog()).getByText(t.reading)).toBeTruthy();
  await vi.advanceTimersByTimeAsync(1);
  expect(within(dialog()).getByText(t.failure)).toBeTruthy();
  await fireEvent.click(button(t.refresh, dialog()));
  fake.push(report({ sessions: [{ session_id: "past", summary: "<b>private</b>" }] }));
  await tick();
  expect(within(dialog()).getByRole("radio", { name: "<b>private</b>" })).toBeTruthy();
  expect(dialog().querySelector("b")).toBeNull();
});

it("starts from the visible choice and invalidates the old choice when the directory changes", async () => {
  const fake = new FakeApp("#/", events(), {});
  fake.push(["hosts", { hosts: { pc: { ...host, cwd_allowlist: ["/work", "/else"] } } }]);
  render(Root, { app: fake.app });
  await fireEvent.click(button(en.launch.open));
  const start = screen.getByRole("dialog", { name: en.launch.title });
  const fields = within(start);
  const put = async (name: string, value: string) =>
    fireEvent.change(fields.getByLabelText(name), { target: { value } });
  await put(en.launch.persona, "mio");
  await put(en.launch.directory, "/work");
  await fireEvent.input(fields.getByLabelText(en.launch.prompt), {
    target: { value: "Draft to keep while choosing" },
  });
  await fireEvent.click(fields.getByRole("radio", { name: t.older }));
  const startButton = button(en.launch.go, start);
  const reason = () => document.getElementById(startButton.getAttribute("aria-describedby")!);
  expect(reason()?.textContent).toBe(en.copy.missing(t.list));
  expect(fields.queryByLabelText(en.launch.prompt)).toBeNull();
  fake.push(report());
  await tick();
  await fireEvent.click(fields.getByRole("radio", { name: "past" }));
  expect(button(en.launch.go, start).disabled).toBe(false);
  expect(startButton.hasAttribute("aria-describedby")).toBe(false);
  fake.push(["envelope", wire("pc.other", { session_id: "past" })]);
  await tick();
  expect(reason()?.textContent).toBe(en.copy.missing(t.list));
  const occupied = fields.getByRole<HTMLInputElement>("radio", { name: /In use/ });
  expect([occupied.disabled, occupied.checked, button(en.launch.go, start).disabled]).toEqual([
    true,
    false,
    true,
  ]);
  await put(en.launch.directory, "/else");
  expect(button(en.launch.go, start).disabled).toBe(true);
  fake.push(report({ cwd: "/else", sessions: [{ session_id: "elsewhere" }] }));
  await tick();
  await fireEvent.click(fields.getByRole("radio", { name: "elsewhere" }));
  expect(changes(fake)).toEqual([]);
  await fireEvent.click(button(en.launch.go, start));
  expect(changes(fake)).toEqual([
    [
      "spawn",
      expect.objectContaining({
        host_id: "pc",
        engine,
        persona: "mio",
        cwd: "/else",
        resume_session_id: "elsewhere",
      }),
    ],
  ]);
  expect(changes(fake)[0]?.[1]).not.toHaveProperty("initial_prompt");
});

it("shows the list failure when the host disappears during a resumed start", async () => {
  const fake = new FakeApp("#/", events(), {});
  render(Root, { app: fake.app });
  await fireEvent.click(button(en.launch.open));
  const start = screen.getByRole("dialog", { name: en.launch.title });
  const fields = within(start);
  await fireEvent.click(fields.getByRole("radio", { name: t.older }));
  fake.push(["hosts", { hosts: {} }]);
  await tick();
  expect(fields.getByText(t.failure)).toBeTruthy();
  expect(fields.queryByText(t.unsupported)).toBeNull();
});

it("explains an unsupported engine only when choosing an older session with a full scope", async () => {
  const fake = new FakeApp("#/", events(), {});
  fake.push([
    "hosts",
    {
      hosts: {
        pc: {
          ...host,
          capabilities: ["external"],
          engines: [{ id: "external", operations: { version: 1, spawn: true } }],
          cwd_allowlist: ["/work", "/else"],
        },
      },
    },
  ]);
  render(Root, { app: fake.app });
  await fireEvent.click(button(en.launch.open));
  const fields = within(screen.getByRole("dialog", { name: en.launch.title }));
  const older = fields.getByRole("radio", { name: t.older });
  await fireEvent.click(older);
  expect(fields.queryByText(t.unsupported)).toBeNull();
  await fireEvent.change(fields.getByLabelText(en.launch.persona), {
    target: { value: "mio" },
  });
  await fireEvent.change(fields.getByLabelText(en.launch.directory), {
    target: { value: "/work" },
  });
  const start = button(en.launch.go, screen.getByRole("dialog", { name: en.launch.title }));
  expect(document.getElementById(start.getAttribute("aria-describedby")!)?.textContent).toBe(
    t.unsupported,
  );
  expect(fields.getAllByText(t.unsupported)).toHaveLength(2);
  await fireEvent.click(fields.getByRole("radio", { name: t.newMode }));
  expect(fields.queryByText(t.unsupported)).toBeNull();
});

it("keeps a selected session on a click outside an otherwise untouched start", async () => {
  const fake = new FakeApp("#/", events(), {});
  render(Root, { app: fake.app });
  await fireEvent.click(button(en.launch.open));
  const start = screen.getByRole<HTMLDialogElement>("dialog", { name: en.launch.title });
  const outside = { isPrimary: true, button: 0, clientX: 800, clientY: 800 };
  const clickOutside = async () => {
    await fireEvent.pointerDown(start, outside);
    await fireEvent.click(start, outside);
  };
  start.close = vi.fn();
  await clickOutside();
  expect(start.close).toHaveBeenCalledOnce();
  vi.mocked(start.close).mockClear();

  const fields = within(start);
  await fireEvent.click(fields.getByRole("radio", { name: t.older }));
  fake.push(report());
  await tick();
  await fireEvent.click(fields.getByRole("radio", { name: "past" }));
  await clickOutside();
  expect(start.close).not.toHaveBeenCalled();
});

it("keeps the start open while its session mode differs from the opening one", async () => {
  const fake = new FakeApp("#/", events(), {});
  render(Root, { app: fake.app });
  await fireEvent.click(button(en.launch.open));
  const start = screen.getByRole<HTMLDialogElement>("dialog", { name: en.launch.title });
  const outside = { isPrimary: true, button: 0, clientX: 800, clientY: 800 };
  const clickOutside = async () => {
    await fireEvent.pointerDown(start, outside);
    await fireEvent.click(start, outside);
  };
  start.close = vi.fn();
  const fields = within(start);
  await fireEvent.click(fields.getByRole("radio", { name: t.older }));
  await clickOutside();
  expect(start.close).not.toHaveBeenCalled();
  // Back at the opening mode, nothing differs any more.
  await fireEvent.click(fields.getByRole("radio", { name: t.newMode }));
  await clickOutside();
  expect(start.close).toHaveBeenCalledOnce();
});

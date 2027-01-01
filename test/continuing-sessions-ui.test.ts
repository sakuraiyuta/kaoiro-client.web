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

it("explains the missing engine with Restore guidance only while it is usable", async () => {
  const fake = await open({ state: "disconnected", ext: {} });
  expect(button(t.older).disabled).toBe(true);
  expect(screen.getByText(`${t.noEngine} ${t.restoreToChoose}`)).toBeTruthy();
  fake.push(["hosts", { hosts: {} }]);
  await tick();
  expect(screen.getByText(t.noEngine)).toBeTruthy();
  expect(fake.request).not.toHaveBeenCalled();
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
  expect(fields.queryByLabelText(en.launch.prompt)).toBeNull();
  fake.push(report());
  await tick();
  await fireEvent.click(fields.getByRole("radio", { name: "past" }));
  expect(button(en.launch.go, start).disabled).toBe(false);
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

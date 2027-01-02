import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { at, child, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";

const t = en.runningWork;
const base: Events = [
  ["snapshot", { agents: { a: wire("a"), b: wire("b") } }],
  [
    "rooms_snapshot",
    {
      rooms: [{ id: "r1", name: "Desk", representative_agent_id: null }],
      memberships: { a: "r1", b: "r1" },
    },
  ],
];

beforeEach(() => {
  localStorage.clear();
  i18n.locale = "en";
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function open(tasks: Json, hash = "#/desk/r1/agent/a", operator = true): FakeApp {
  const app = new FakeApp(hash, [...base, ["task_snapshot", { tasks }]], { action_marker: "v1" });
  app.operator = operator;
  render(Root, { app: app.app });
  return app;
}

const points = (n: number) => screen.queryAllByRole("img", { name: t.points(n) });
const panel = () => within(screen.getByRole("dialog"));
const fold = () =>
  panel()
    .getByText(/^Running work/)
    .closest("details")!;
const dots = (n: number) => points(n)[0]?.querySelectorAll(".point").length;

function several(n: number) {
  return Object.fromEntries(
    Array.from({ length: n }, (_, i) => [String(i), child("a", String(i))]),
  );
}

it.each([
  [0, undefined],
  [1, 1],
  [8, 8],
  [9, 8],
])("shows the seat count for %i roots", (count, expected) => {
  open({ a: several(count) }, "#/desk/r1");
  expect(dots(count)).toBe(expected);
  if (count > 8) expect(points(count)[0]?.textContent?.trim()).toBe(String(count));
  if (count !== 0 && count <= 8) expect(points(count)[0]?.textContent?.trim()).toBe("");
  expect(points(0)).toHaveLength(0);
});

it("starts closed and keeps an opened fold open if the list goes away", async () => {
  const unsafe = "<em data-probe>do not render tags</em>";
  const app = open({
    a: {
      task: child("a", "task", {
        description: unsafe,
        subagent_type: "reviewer",
        last_tool_name: "Read",
      }),
      report: child("a", "report", { task_type: "local_workflow", description: "" }),
      command: child("a", "command", { task_type: "local_bash" }),
    },
  });
  expect(panel().getByText(unsafe).querySelector("[data-probe]")).toBeNull();
  expect(panel().getByText(t.missing)).toBeDefined();
  expect(panel().getByText(t.list(3))).toBeDefined();
  expect(panel().getByRole("img", { name: t.points(2) })).toBeDefined();
  expect(fold().open).toBe(false);
  fold().open = true;
  await fireEvent(fold(), new Event("toggle"));
  app.push(["task_snapshot", { tasks: {} }]);
  await tick();
  expect(panel().queryByText(/^Running work/)).toBeNull();
  app.push(["envelope", child("a", "returns")]);
  await tick();
  expect(fold().open).toBe(true);
  expect(app.router.page.isOpen("running:a")).toBe(true);
  cleanup();
  expect(app.router.page.isOpen("running:a")).toBe(false);
});

it("reveals a pending command at ten seconds without a new report", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(at(0)));
  const app = open({
    a: {
      command: child("a", "command", { task_type: "local_bash" }),
    },
  });
  vi.advanceTimersByTime(9_999);
  await tick();
  expect(panel().queryByText(/^Running work/)).toBeNull();
  vi.advanceTimersByTime(1);
  await tick();
  expect(panel().getByText(t.list(1))).toBeDefined();
  expect(panel().getByText("10 s")).toBeDefined();
  expect(panel().queryByRole("img", { name: /child tasks/ })).toBeNull();
  app.push([
    "envelope",
    child(
      "a",
      "command",
      {
        task_type: "local_bash",
        kind: "updated",
        usage: { duration_ms: 0 },
      },
      at(10),
    ),
  ]);
  await tick();
  expect(panel().getByText("10 s")).toBeDefined();
  app.push(["envelope", child("a", "command", { kind: "completed", status: "completed" })]);
  await tick();
  expect(panel().queryByText(/^Running work/)).toBeNull();
});

it("puts an unreadable start first and shows zero elapsed for a future start", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(at(10)));
  const command = { task_type: "local_bash" };
  open({
    a: {
      future: child("a", "future", command, at(11)),
      old: child("a", "old", command),
      unreadable: child("a", "unreadable", command, "unknown"),
    },
  });
  expect(
    within(fold())
      .getAllByRole("listitem")
      .map((row) => row.querySelector("strong")?.textContent),
  ).toEqual(["unreadable", "old", "future"]);
  expect(panel().getByText("0 s")).toBeDefined();
});

it("hides a retained list or indicator from a viewer or stale connection", async () => {
  const app = open({ a: several(1) }, "#/desk/r1/agent/a", false);
  expect(points(1)).toHaveLength(0);
  expect(panel().queryByText(/^Running work/)).toBeNull();
  app.operator = true;
  await tick();
  expect(panel().getByText(t.list(1))).toBeDefined();
  app.link = { ...app.link, phase: "waiting", staleSince: Date.now() };
  await tick();
  expect(points(1)).toHaveLength(0);
  expect(panel().queryByText(/^Running work/)).toBeNull();
  app.link = { ...app.link, phase: "live", staleSince: null };
  await tick();
  expect(panel().getByText(t.list(1))).toBeDefined();
  app.operator = false;
  await tick();
  expect(points(1)).toHaveLength(0);
  expect(panel().queryByText(/^Running work/)).toBeNull();
});

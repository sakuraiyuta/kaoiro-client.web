import { describe, expect, it, vi } from "vitest";
import { applyEvent, emptyLobby } from "../src/protocol/lobby";
import { taskCount } from "../src/protocol/tasks";
import type { Json, LobbyState } from "../src/protocol/types";
import { at, child, wire } from "./envelope";

const liveTask = (state: LobbyState, task: Json) => applyEvent(state, "envelope", task);
const snapshot = (state: LobbyState, tasks: Json) => applyEvent(state, "task_snapshot", { tasks });
const listed = () =>
  applyEvent(emptyLobby(), "snapshot", {
    agents: { a: wire("a"), b: wire("b") },
  });

describe("running work reports", () => {
  it("replaces the set with the snapshot and changes neither the parent nor its session", () => {
    const initial = listed();
    const event = child("a", "same");
    expect(liveTask(initial, event)).toBe(initial);

    let view = snapshot(initial, { a: { same: event }, b: { same: child("b", "same") } });
    expect(view.tasks?.get("a")?.size).toBe(1);
    expect(view.tasks?.get("b")?.size).toBe(1);
    expect(view.agents).toBe(initial.agents);
    expect(view.sessions).toBe(initial.sessions);
    expect(view.transcripts.size).toBe(0);

    view = liveTask(view, child("a", "same", { description: "a second start" }));
    view = liveTask(
      view,
      child(
        "a",
        "same",
        {
          kind: "updated",
          description: "progress",
          last_tool_name: "Read",
        },
        at(3),
      ),
    );
    expect(Array.from(view.tasks!.get("a")!.values())).toMatchObject([
      { description: "progress", lastTool: "Read", start: Date.parse(at(0)) },
    ]);
    view = liveTask(view, child("a", "same", { kind: "completed", status: "failed" }));
    expect(view.tasks?.has("a")).toBe(false);
    expect(view.tasks?.get("b")?.size).toBe(1);

    view = snapshot(view, {});
    expect(view.tasks?.size).toBe(0);
  });

  it("keeps good rows and later updates when one snapshot contains bad rows", () => {
    const view = snapshot(listed(), { a: { old: child("a", "old") } });
    const next = snapshot(view, {
      a: {
        good: child("a", "good"),
        wrongOuterId: child("b", "wrongOuterId"),
        wrongInnerId: child("a", "wrongInnerId", { agent_id: "b" }),
        wrongTaskKey: child("a", "wrongTaskId"),
        malformed: false,
      },
      b: ["broken section"],
    });
    expect([...next.tasks!.get("a")!.keys()]).toEqual(["good"]);
    expect(next.tasks?.has("b")).toBe(false);
    expect(next.dropped).toBe(view.dropped + 5);
    const live = liveTask(next, child("a", "new"));
    expect([...live.tasks!.get("a")!.keys()]).toEqual(["good", "new"]);
  });

  it("counts a malformed snapshot container without replacing the previous list", () => {
    const view = snapshot(listed(), { a: { old: child("a", "old") } });
    const bad = applyEvent(view, "task_snapshot", { tasks: [] });
    expect(bad.tasks).toBe(view.tasks);
    expect(bad.dropped).toBe(view.dropped + 1);
    expect([...liveTask(bad, child("a", "new")).tasks!.get("a")!.keys()]).toEqual(["old", "new"]);
  });

  it("drops a mismatched live payload independently of the snapshot keys", () => {
    const view = snapshot(listed(), {});
    const next = liveTask(view, child("a", "bad", { agent_id: "b" }));
    expect(next.tasks?.size).toBe(0);
    expect(next.dropped).toBe(view.dropped + 1);
  });

  it("discards work when the parent leaves or is deleted", () => {
    const makeTasks = { a: { task: child("a", "task") }, b: { task: child("b", "task") } };
    let view = snapshot(listed(), makeTasks);
    const away = wire("a", { state: "disconnected" });
    view = applyEvent(view, "envelope", away);
    expect(view.tasks?.has("a")).toBe(false);
    expect(liveTask(view, child("a", "after")).tasks?.has("a")).toBe(false);
    expect(snapshot(view, makeTasks).tasks?.has("a")).toBe(false);
    expect(view.tasks?.has("b")).toBe(true);
    view = applyEvent(view, "envelope", wire("a"));
    expect(liveTask(view, child("a", "fresh")).tasks?.get("a")?.has("fresh")).toBe(true);

    view = applyEvent(view, "agent_deleted", { agent_id: "b" });
    expect(view.tasks?.has("b")).toBe(false);
    expect(liveTask(view, child("b", "after")).tasks?.has("b")).toBe(false);
  });

  it("keeps list work apart from counted work and ignores the retired checklist", () => {
    const types = [
      "local_agent",
      "local_workflow",
      "local_bash",
      "monitor_ws",
      "monitor_mcp",
      "mcp_task",
      "dream",
      "a-new-task-type",
    ];
    const work = Object.fromEntries(
      types.map((type) => [type, child("a", type, { task_type: type })]),
    );
    const view = snapshot(listed(), {
      a: {
        ...work,
        hidden: child("a", "hidden", { skip_transcript: true }),
        tasklist: child("a", "tasklist", { task_type: "tasklist", kind: "updated" }),
      },
    });
    const tasks = view.tasks?.get("a");
    expect([...tasks!.keys()]).toEqual(types);
    expect(taskCount(tasks)).toBe(3);
    const hidden = liveTask(view, child("a", "local_agent", { skip_transcript: true }));
    expect(hidden.tasks?.get("a")?.has("local_agent")).toBe(false);
  });

  it("works back to the start of a command in a snapshot update", () => {
    const second = Date.parse(at(15));
    vi.spyOn(Date, "now").mockReturnValue(second);
    try {
      const command = { task_type: "local_bash" };
      const tasks = snapshot(listed(), {
        a: {
          late: child(
            "a",
            "late",
            { ...command, kind: "updated", usage: { duration_ms: 9_500 } },
            at(15),
          ),
          future: child("a", "future", command, at(16)),
          broken: child("a", "broken", command, "unknown"),
          wrong: child(
            "a",
            "wrong",
            { ...command, kind: "updated", usage: { duration_ms: -5 } },
            at(15),
          ),
        },
      }).tasks!.get("a")!;
      expect(tasks.get("late")).toMatchObject({ start: second - 9_500, showAt: second + 500 });
      expect(tasks.get("future")).toMatchObject({ showAt: 0 });
      expect(tasks.get("broken")).toMatchObject({ start: NaN, showAt: 0 });
      expect(tasks.get("wrong")).toMatchObject({ start: second, showAt: second + 10_000 });
    } finally {
      vi.restoreAllMocks();
    }
  });
});

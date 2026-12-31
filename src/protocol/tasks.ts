import type { ConnectionView } from "./connection";
import { isRecord, parseEnvelope } from "./parse";
import type { Envelope, LobbyState, RunningTask, TaskGroups } from "./types";

const COMMAND_DELAY = 10_000;
const OUT_OF_COUNT = new Set(["local_bash", "monitor_ws", "monitor_mcp", "mcp_task", "dream"]);
const ENDED = new Set(["completed", "failed", "stopped"]);

function words(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function report(envelope: Envelope) {
  const p = envelope.payload;
  const { task_id: id, task_type: type, kind, status } = p;
  if (
    envelope.type !== "task" ||
    p.agent_id !== envelope.agentId ||
    typeof id !== "string" ||
    id === "" ||
    typeof type !== "string" ||
    type === ""
  )
    return null;
  if ((id === "tasklist") !== (type === "tasklist")) return null;
  if (kind === "completed" && typeof status === "string" && ENDED.has(status)) {
    return { id, task: null };
  }
  if ((kind !== "started" && kind !== "updated") || status !== "running") {
    return null;
  }
  if (id === "tasklist" || p.skip_transcript === true) return { id, task: null };

  const at = Date.parse(envelope.ts);
  const elapsed = kind === "updated" && isRecord(p.usage) ? p.usage.duration_ms : 0;
  const duration =
    typeof elapsed === "number" && Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : 0;
  return {
    id,
    task: {
      type,
      start: new Date(at - duration).getTime(),
      description: words(p.description),
      name: words(
        type === "local_agent"
          ? p.subagent_type
          : type === "local_workflow"
            ? p.workflow_name
            : null,
      ),
      lastTool: type === "local_agent" ? words(p.last_tool_name) : "",
    },
  };
}

function active(
  task: Omit<RunningTask, "showAt">,
  previous: RunningTask | undefined,
  at: number,
  keepStart: boolean,
): RunningTask {
  const visible = previous !== undefined && previous.showAt <= at;
  const age = at - task.start;
  const showAt =
    task.type === "local_bash" && !visible && age >= 0 && age < COMMAND_DELAY
      ? task.start + COMMAND_DELAY
      : 0;
  return { ...task, start: visible && keepStart ? previous.start : task.start, showAt };
}

export function readTasks(
  state: LobbyState,
  data: unknown,
): { tasks: TaskGroups; dropped: number } | null {
  if (!isRecord(data)) return null;
  const groups = new Map<string, ReadonlyMap<string, RunningTask>>();
  const at = Date.now();
  let dropped = 0;
  for (const [agentId, rows] of Object.entries(data)) {
    if (!isRecord(rows)) {
      dropped++;
      continue;
    }
    const tasks = new Map<string, RunningTask>();
    for (const [id, value] of Object.entries(rows)) {
      const envelope = parseEnvelope(value);
      const change = envelope?.agentId === agentId ? report(envelope) : null;
      if (change?.id !== id) {
        dropped++;
        continue;
      }
      if (change.task !== null) tasks.set(id, active(change.task, undefined, at, false));
    }
    if (tasks.size !== 0 && state.agents.get(agentId)?.state !== "disconnected") {
      groups.set(agentId, tasks);
    }
  }
  return { tasks: groups, dropped };
}

export function taskEvent(state: LobbyState, envelope: Envelope): LobbyState | null {
  const groups = state.tasks;
  const id = envelope.agentId;
  if (groups === null || state.agents.get(id)?.state === "disconnected") return state;
  const change = report(envelope);
  if (change === null) return null;
  const tasks = new Map(groups.get(id));
  if (change.task === null) {
    if (!tasks.delete(change.id)) return state;
  } else {
    const previous = tasks.get(change.id);
    const keepStart = envelope.payload.kind === "updated";
    tasks.set(change.id, active(change.task, previous, Date.now(), keepStart));
  }
  const result = new Map(groups);
  if (tasks.size === 0) result.delete(id);
  else result.set(id, tasks);
  return { ...state, tasks: result };
}

export function withoutTasks(state: LobbyState): LobbyState {
  return state.tasks === null ? state : { ...state, tasks: null };
}

export function taskCount(tasks: ReadonlyMap<string, RunningTask> | undefined): number {
  let count = 0;
  for (const task of tasks?.values() ?? []) if (!OUT_OF_COUNT.has(task.type)) count++;
  return count;
}

/** What is allowed to be visible on the current page. */
export function tasksFor(link: ConnectionView, operator: boolean, agentId: string) {
  if (operator && link.phase === "live") return link.lobby?.tasks?.get(agentId);
}

import { expect, it, vi } from "vitest";
import { Launches } from "../src/launches.svelte";
import type { Outcome } from "../src/protocol/connection";
import { parseHost } from "../src/protocol/parse";
import { sessionList, sessionOwners, validSession } from "../src/protocol/sessions";
import type { Json } from "../src/protocol/types";
import { firstDraft } from "../src/ui/launch";
import { wire } from "./envelope";
import { state } from "./fake-app.svelte";

const pc = "pc.with.dots";
const id = pc + ".a";
const wireAgent = (session_id: string, agentState = "idle") =>
  wire(id, { session_id, state: agentState });

it("parses a scoped report, bounds the summary and sorts readable dates first", () => {
  const report = sessionList({
    host_id: pc,
    cwd: "/project",
    engine: "codex",
    truncated: true,
    sessions: [
      { session_id: "no-time", summary: "  hello\n  " + "猫".repeat(102) },
      { session_id: "earlier", mtime: "2026-02-01T12:00:00Z" },
      { session_id: "later", mtime: "2026-02-01T20:00:00Z" },
    ],
  })!;
  expect(report).toMatchObject({
    host: pc,
    directory: "/project",
    engine: "codex",
    truncated: true,
  });
  expect(report.rows?.map((row) => row.id)).toEqual(["later", "earlier", "no-time"]);
  expect(report.rows?.[2]?.summary).toEqual("hello " + "猫".repeat(94));
  expect(
    sessionList({ host_id: pc, cwd: "/", engine: "codex", sessions: [false] })?.rows,
  ).toBeNull();
  expect(sessionList({ host_id: pc, cwd: "/", sessions: [] })).toBeNull();
  expect(validSession("older-session")).toBe(true);
  expect(validSession("older-session\n")).toBe(false);
});

it("checks occupied IDs only for connected agents on that runner", () => {
  const lobby = state([
    [
      "snapshot",
      {
        agents: {
          [id]: wireAgent("here"),
          [pc + ".b"]: wire(pc + ".b", { state: "disconnected", session_id: "past" }),
          [pc + ".other.c"]: wire(pc + ".other.c", { session_id: "elsewhere" }),
        },
      },
    ],
  ]);
  expect([...sessionOwners(lobby, pc).keys()]).toEqual(["here"]);
  expect([...sessionOwners(lobby, pc + ".other").keys()]).toEqual(["elsewhere"]);
});

it("lets an external engine continue only with all three version 1 operations", () => {
  const operations = { version: 1, spawn: true, enumerate_sessions: true, resume: true };
  for (const key of ["version", "spawn", "enumerate_sessions", "resume"]) {
    const host = parseHost({
      host_id: pc,
      capabilities: ["external"],
      engines: [{ id: "external", operations: { ...operations, [key]: false } }],
    });
    expect(host?.engines[0]?.continuesSessions).toBeUndefined();
  }
  const host = parseHost({
    host_id: pc,
    capabilities: ["external"],
    engines: [{ id: "external", operations }],
  });
  expect(host?.engines[0]?.continuesSessions).toBe(true);
});

function setup(agentState = "idle") {
  let lobby = state([["snapshot", { agents: { [id]: wireAgent("current", agentState) } }]]);
  const change = vi.fn<(event: string, payload: Json) => Promise<Outcome>>(async () => ({
    kind: "done",
    reply: {},
  }));
  const launches = new Launches(change, () => ({ phase: "live", lobby }));
  function push(name: string, value: Json) {
    lobby = state([[name, value]], lobby);
    launches.observe();
  }
  return { launches, change, push };
}

it("starts once with the selected ID and leaves the prompt out", async () => {
  const { launches, change } = setup();
  const draft = { ...firstDraft(null, "lobby", () => null), host: pc, prompt: "Draft only" };
  expect(await launches.start(draft, "current")).toEqual({
    kind: "refused",
    reason: "already_running",
  });
  expect(change).not.toHaveBeenCalled();
  await launches.start(draft, "past");
  expect(change).toHaveBeenCalledTimes(1);
  const [event, payload] = change.mock.calls[0]!;
  expect(event).toBe("spawn");
  expect(payload.resume_session_id).toBe("past");
  expect(payload).not.toHaveProperty("initial_prompt");
  launches.end();
});

it("keeps a switch pending across a host failure and a return with a different ID", async () => {
  const { launches, push, change } = setup();
  await launches.switchSession(id, pc, "past");
  expect(change.mock.calls).toEqual([["resume_session", { agent_id: id, session_id: "past" }]]);
  push("spawn_result", { agent_id: id, ok: false, reason: "already_running" });
  expect(launches.notes[0]?.report?.reason).toBe("already_running");
  expect(launches.waitOf(id)).toBe("switch");
  push("envelope", wireAgent("past"));
  expect(launches.waitOf(id)).toBe("switch");
  push("envelope", wireAgent("current", "disconnected"));
  push("envelope", wire(id, { session_id: null }));
  expect(launches.waitOf(id)).toBe("switch");
  push("envelope", wireAgent("wrong"));
  expect(launches.notes[0]?.arrived).toBe(false);
  expect(launches.waitOf(id)).toBe("switch");
  await launches.ask("restart", id, pc);
  expect(change.mock.calls).toHaveLength(1);
  push("envelope", wireAgent("past"));
  expect(launches.waitOf(id)).toBeNull();
  expect(launches.notes[0]?.arrived).toBe(true);
  launches.end();
});

it("unblocks at 60 seconds without a matching session from a disconnected agent", async () => {
  vi.useFakeTimers();
  const { launches, push } = setup("disconnected");
  try {
    await launches.switchSession(id, pc, "past");
    push("envelope", wireAgent("wrong"));
    vi.advanceTimersByTime(59_999);
    expect(launches.waitOf(id)).toBe("switch");
    vi.advanceTimersByTime(1);
    expect(launches.waitOf(id)).toBeNull();
    expect(launches.notes[0]).toMatchObject({ quiet: true, arrived: false });
  } finally {
    launches.end();
    vi.useRealTimers();
  }
});

it("dismisses a grouped switch only when the agent reports its selected session", async () => {
  const { launches, push } = setup("disconnected");
  try {
    await launches.switchSession(id, pc, "past");
    const group = Symbol();
    launches.skip(group, id, "Mio", "previous");
    push("envelope", wireAgent("wrong"));
    expect(launches.notes[0]).toMatchObject({ group, action: "switch" });
    push("envelope", wireAgent("past"));
    expect(launches.notes).toEqual([]);
    expect(launches.waitOf(id)).toBeNull();
  } finally {
    launches.end();
  }
});

import type { DeliveryView } from "./delivery-policy";
import type { SessionList } from "./sessions";

/** The parts of the kaoiro protocol this client reads. See docs/specs/connection.md. */

import type { Panels } from "./panels";

export type Json = Record<string, unknown>;

/** The id of the waiting room. */
export const LOBBY = "lobby";

/** A kind of file that can be attached. */
export type Kind = "image" | "text" | "pdf" | "office";

export interface Persona {
  id: string;
  name: string;
  spriteSet: string;
  /** The envelope had no persona ID, so the client made one for display. */
  placeholder?: true;
}

export interface Envelope {
  agentId: string;
  sessionId: string | null;
  persona: Persona;
  displayName: string;
  ts: string;
  seq: number;
  type: string;
  state: string;
  payload: Json;
  ext: Json;
}

export interface Room {
  id: string;
  /** Absent when the server could not tell us, null when nobody leads. */
  lead?: string | null;
  /** Null for a lobby that was never named. */
  name: string | null;
}

export interface Rooms {
  rooms: readonly Room[];
  memberships: ReadonlyMap<string, string>;
  incomplete: boolean;
}

export interface Matter {
  id: string;
  roomId: string;
  roomName: string | null;
  title: string;
  goal: string | null;
  openedAt: string;
  closedAt: string | null;
}

/** "Unknown" is never shown as "none". */
export type Matters =
  | { kind: "unknown" }
  | { kind: "unavailable" }
  /** Incomplete if a row was left out, so that a room without one here may have one. */
  | { kind: "known"; open: readonly Matter[]; incomplete: boolean };

/** A step on the way of an agent. Its texts are those of the agent, not Markdown. */
export interface SheetStep {
  name: string;
  state: "done" | "active" | "planned";
  note: string | null;
}

/** The latest report of an agent. Its texts are those of the agent, not Markdown. */
export interface SheetRow {
  agentId: string;
  /** The name it had when it reported. */
  displayName: string;
  reportedAt: string;
  revision: number;
  reached: string;
  next: string | null;
  course: readonly SheetStep[];
}

/** The state sheet of a room; see "What is kept" in docs/specs/state-sheets.md. */
export type Sheet =
  | { kind: "ready"; target: string; rows: readonly SheetRow[]; panels?: Panels }
  | { kind: "unconfirmed" }
  | { kind: "unavailable" };

/** A room that can be asked for, and what came of asking. */
export interface AskedRoom {
  /** The open matter under which it was asked for; null for none. */
  matterId: string | null;
  /** The open request, or null once it has ended. */
  requestId: string | null;
  sheet: Sheet;
}

export interface Sheets {
  /** The server said that no sheet is available, and has not sent a reset since. */
  unavailable: boolean;
  rooms: ReadonlyMap<string, AskedRoom>;
}

/** How far the hand-over of an answer or of a question back has come. */
export type Delivery = "kept" | "handed_over" | "accepted" | "impossible" | "not_needed";

/** The texts of a question are Markdown of an agent. */
export interface QuestionContent {
  order: boolean;
  decision: string;
  background: string;
  recommendation: string;
  /** Whether the agent has stopped for the answer. */
  waiting: boolean;
  meanwhile: string;
  neededBy: string | null;
  costOfChange: string | null;
  options: readonly { label: string; description: string }[];
}

/** One question back of the operator, and the reply to it if there is one. */
export interface QuestionExchange {
  text: string;
  reply: string | null;
  delivery: Delivery;
}

/** A question that holds no call of a tool open; see docs/specs/later-questions.md. */
export interface OperatorQuestion {
  id: string;
  agentId: string;
  /** The room of the agent when it asked. */
  roomId: string;
  roomName: string | null;
  revision: number;
  askedAt: string;
  matter: string | null | undefined;
  content: QuestionContent;
  state: "open" | "answered" | "withdrawn" | "closed";
  finalAt: string | null;
  withdrawReason: string | null;
  answer: {
    order: number[] | null;
    option: number | null;
    comment: string | null;
    at: string;
  } | null;
  delivery: Delivery | null;
  exchanges: readonly QuestionExchange[];
}

export type QuestionList =
  | { kind: "unknown" }
  | { kind: "unavailable" }
  | {
      kind: "known";
      rows: ReadonlyMap<string, OperatorQuestion>;
      /** A question of the whole list was left out. */
      incomplete: boolean;
      /** The ids that changes have removed since that list. */
      removed: ReadonlySet<string>;
    };

export interface StatusLine {
  seq: number;
  updatedAt: string;
  /** Null when the agent cleared its line. */
  head: string | null;
  truncated: boolean;
}

export interface Marker {
  id: string;
  reason: string;
  updatedAt: string;
}

export type OperatorRequest = "permission" | "question" | "permission_recovery";

export interface PermissionRecovery {
  engine: "codex" | "grok";
  switchAxes?: unknown;
  gate?: unknown;
}

export interface AgentMarkers {
  markers: readonly Marker[];
  requests: readonly OperatorRequest[];
  recovery?: PermissionRecovery;
}

export interface DirectoryEntry {
  persona: Persona;
  displayName: string;
}

export interface LaunchModel {
  value: string;
  name: string;
  efforts: readonly string[];
}

/** An engine that a host can start. */
export interface LaunchEngine {
  id: string;
  models: readonly LaunchModel[];
  /** Whether the operator chooses it at the start. Null if the host says nothing. */
  sandbox: boolean | null;
  approval: boolean | null;
  /** Whether the host can be asked to read the models. */
  readable: boolean;
  /** External engine that offers both listing and resuming sessions. */
  continuesSessions?: true;
}

/** A computer that is connected and can start agents. */
export interface Host {
  id: string;
  personas: readonly Persona[];
  directories: readonly string[];
  engines: readonly LaunchEngine[];
}

export interface Hosts {
  hosts: ReadonlyMap<string, Host>;
  incomplete: boolean;
}

/** What became of a request to read the models of an engine, whoever made it. */
export interface ModelRead {
  requestId: string;
  failure: string | null;
}

/** What a host reported about starting an agent. */
export interface HostReport {
  ok: boolean;
  reason: string | null;
  /** When it arrived here. */
  at: number;
}

/** One session reset of an agent that was announced on this connection. */
export interface ResetRun {
  id: string;
  mode: string;
  /** Who asked: `operator`, `agent_self` or `director`; null if the start was not seen. */
  origin: string | null;
  /** Null while it runs; no failure means that it succeeded. */
  end: { failure: string | null } | null;
}

export interface RunningTask {
  type: string;
  description: string;
  name: string;
  lastTool: string;
  start: number;
  /** The earliest time the row is shown. Zero means immediately. */
  showAt: number;
}

export type TaskGroups = ReadonlyMap<string, ReadonlyMap<string, RunningTask>>;

/** An earlier status line of an agent. */
export interface StatusEntry {
  seq: number;
  updatedAt: string;
  /** Null when the line was cleared. */
  text: string | null;
}

/** How many status lines are kept of each agent. */
export interface StatusLimit {
  number: number;
  min: number;
  max: number;
}

/** Which build of kaoiro runs an agent, as its host told it. */
export interface AgentBuild {
  version: string;
  branch: string | null;
  revision: string;
}

/** The end of a turn that a face may still show; `at` is the `performance.now()` of its arrival. */
export interface KeptEnd {
  state: "done" | "error";
  at: number;
}

export interface LobbyState {
  /** The running work on this connection, or null before the snapshot. */
  tasks: TaskGroups | null;
  agents: ReadonlyMap<string, Envelope>;
  /** By agent; see docs/specs/faces-after-a-turn.md. A new connection starts with none. */
  ends: ReadonlyMap<string, KeptEnd>;
  agentsIncomplete: boolean;
  /** Every agent the server has known, or null before it arrived. */
  directory: ReadonlyMap<string, DirectoryEntry> | null;
  directoryIncomplete: boolean;
  rooms: Rooms | null;
  matters: Matters;
  /** Stays unknown without the capability. */
  questions: QuestionList;
  /** Empty without sheets on this server, and once the connection has ended. */
  sheets: Sheets;
  statusLines: ReadonlyMap<string, StatusLine> | null;
  /** An agent without a line may have one: the whole list was cut or has not arrived. */
  statusLinesIncomplete: boolean;
  /** Only for operators. Each event brings a new object, also one with the same number. */
  statusLimit: StatusLimit | null;
  /** Only for operators, and only of agents that are connected. */
  builds: ReadonlyMap<string, AgentBuild>;
  deliveryPolicies: ReadonlyMap<string, DeliveryView | null>;
  markers: ReadonlyMap<string, AgentMarkers> | null;
  /** The whole list has not arrived; an agent without a row may have marks. */
  markersIncomplete: boolean;
  transcripts: ReadonlyMap<string, readonly Envelope[]>;
  historyReceived: boolean;
  historyIncomplete: boolean;
  clearWatermarks: ReadonlyMap<string, string>;
  /**
   * The session each agent was last seen in, by its reports, its transcript lines and
   * the events that name it; null if it had none. Replayed lines are not counted.
   */
  sessions: ReadonlyMap<string, string | null>;
  sessionList: SessionList | null;
  /** The replays of history that are running: the id of each, by agent. */
  replays: ReadonlyMap<string, unknown>;
  /**
   * What an agent takes, as long as what it said still holds. Once ended, only a new
   * word of the agent starts it again. See "What an agent takes" in the spec.
   */
  takes: ReadonlyMap<string, ReadonlySet<Kind>>;
  /** Session resets by agent, the oldest first. Only one runs at a time. */
  resetRuns: ReadonlyMap<string, readonly ResetRun[]>;
  /** The hosts that are connected, or null before the list arrived. */
  hosts: Hosts | null;
  /** The last result of reading models. */
  modelRead: ModelRead | null;
  /** The last report of a host for each agent, whoever asked for the start. */
  reports: ReadonlyMap<string, HostReport>;
  /** The agents that were deleted on this connection. An id is never given again. */
  deleted: ReadonlySet<string>;
  /** Events and rows that were dropped because they were malformed. */
  dropped: number;
}

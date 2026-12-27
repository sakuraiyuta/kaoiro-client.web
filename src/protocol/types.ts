/** The parts of the kaoiro protocol this client reads. See docs/specs/connection.md. */

export type Json = Record<string, unknown>;

/** A kind of file that can be attached. */
export type Kind = "image" | "text" | "pdf" | "office";

export interface Persona {
  id: string;
  name: string;
  spriteSet: string;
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
  { kind: "unknown" } | { kind: "unavailable" } | { kind: "known"; open: readonly Matter[] };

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

export interface AgentMarkers {
  markers: readonly Marker[];
  requests: readonly OperatorRequest[];
}

export interface DirectoryEntry {
  persona: Persona;
  displayName: string;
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

export interface LobbyState {
  agents: ReadonlyMap<string, Envelope>;
  agentsIncomplete: boolean;
  /** Every agent the server has known, or null before it arrived. */
  directory: ReadonlyMap<string, DirectoryEntry> | null;
  rooms: Rooms | null;
  matters: Matters;
  statusLines: ReadonlyMap<string, StatusLine> | null;
  /** An agent without a line may have one: the whole list was cut or has not arrived. */
  statusLinesIncomplete: boolean;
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
  /** The replays of history that are running: the id of each, by agent. */
  replays: ReadonlyMap<string, unknown>;
  /**
   * What an agent said it takes, from the last envelope of this connection that named
   * it, with a session id. Another session ends it. See `takesOf`.
   */
  takes: ReadonlyMap<string, { sessionId: string; takes: ReadonlySet<Kind> }>;
  /** Session resets by agent, the oldest first. Only one runs at a time. */
  resetRuns: ReadonlyMap<string, readonly ResetRun[]>;
  /** Events and rows that were dropped because they were malformed. */
  dropped: number;
}

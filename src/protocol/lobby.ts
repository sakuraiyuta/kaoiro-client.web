import { namedTakes } from "./attach";
import { deliveryPolicy, withDeliveryPolicy } from "./delivery-policy";
import {
  isRecord,
  list,
  parseBuild,
  parseDirectoryEntry,
  parseEnvelope,
  parseHost,
  parseMarkers,
  parseMatter,
  parseReport,
  parseRoom,
  parseStatusLimit,
  parseStatusLine,
} from "./parse";
import { QUESTION_REDUCERS } from "./questions";
import { sessionList } from "./sessions";
import { noSheets, SHEET_REDUCERS } from "./sheets";
import { readTasks, taskEvent } from "./tasks";
import type { Envelope, Json, LobbyState, ResetRun, StatusLine } from "./types";

/** The newest entries kept for each agent. The server keeps 200. */
export const MAX_TRANSCRIPT = 1_000;

/** Reports that name nothing of the agent itself, so they end nothing of its own session. */
const SPARSE_TYPES = new Set([
  "attach_rejected",
  "instruction_rejected",
  "permission_request",
  "question_request",
]);

/** Types that hold the latest state of an agent. */
const STATE_TYPES = new Set([
  "state_change",
  "permission_request",
  "question_request",
  "attach_rejected",
  "instruction_rejected",
]);

/** Types shown in the transcript of an agent. */
const TRANSCRIPT_TYPES = new Set([
  "log",
  "result",
  "inter_agent_message",
  "session_boundary",
  "instruction_rejected",
]);

export function emptyLobby(): LobbyState {
  return {
    agents: new Map(),
    tasks: null,
    ends: new Map(),
    agentsIncomplete: false,
    directory: null,
    directoryIncomplete: false,
    rooms: null,
    matters: { kind: "unknown" },
    questions: { kind: "unknown" },
    sheets: noSheets(),
    statusLines: null,
    statusLinesIncomplete: true,
    statusLimit: null,
    builds: new Map(),
    deliveryPolicies: new Map(),
    markers: null,
    markersIncomplete: true,
    transcripts: new Map(),
    historyReceived: false,
    historyIncomplete: false,
    clearWatermarks: new Map(),
    sessions: new Map(),
    sessionList: null,
    replays: new Map(),
    takes: new Map(),
    resetRuns: new Map(),
    hosts: null,
    modelRead: null,
    reports: new Map(),
    deleted: new Set(),
    dropped: 0,
  };
}

export type Reducer = (state: LobbyState, payload: Json) => LobbyState | null;

/** Applies one server event. Unknown events change nothing, malformed ones are counted. */
export function applyEvent(state: LobbyState, event: string, payload: unknown): LobbyState {
  const reducer = Object.hasOwn(REDUCERS, event) ? REDUCERS[event] : undefined;
  if (reducer === undefined) return state;
  const next = isRecord(payload) ? reducer(state, payload) : null;
  if (next === null) return { ...state, dropped: state.dropped + 1 };
  return withoutPassedEnds(withoutDeleted(next));
}

/** A kept end stays while its agent does nothing but wait for input, with no request. */
function withoutPassedEnds(state: LobbyState): LobbyState {
  let ends = state.ends;
  for (const [id, end] of ends) {
    const agent = state.agents.get(id);
    const waits = agent?.state === end.state || agent?.state === "waiting_input";
    if (!waits || carriesRequest(state, agent)) ends = without(ends, id);
  }
  return ends === state.ends ? state : { ...state, ends };
}

const BY_AGENT = [
  "agents",
  "tasks",
  "ends",
  "directory",
  "statusLines",
  "builds",
  "deliveryPolicies",
  "markers",
  "transcripts",
  "clearWatermarks",
  "resetRuns",
  "reports",
  "sessions",
  "replays",
  "takes",
] as const;

/**
 * A deletion is the last word about an agent: an id is never given again, so whatever names it
 * afterwards was on its way before.
 */
function withoutDeleted(state: LobbyState): LobbyState {
  let next = state;
  for (const id of state.deleted) {
    for (const name of BY_AGENT) {
      const rows: ReadonlyMap<string, unknown> | null = next[name];
      if (rows?.has(id)) next = { ...next, [name]: without(rows, id) };
    }
  }
  return next;
}

const REDUCERS: Record<string, Reducer> = {
  ...SHEET_REDUCERS,
  ...QUESTION_REDUCERS,

  delivery_policy_changed(state, payload) {
    const { agent_id: id } = payload;
    return typeof id === "string"
      ? withDeliveryPolicy(state, id, deliveryPolicy(payload.delivery_policy))
      : null;
  },

  snapshot(state, payload) {
    if (!isRecord(payload.agents)) return null;
    const { rows, dropped } = parseMap(payload.agents, parseEnvelope);
    return {
      ...[...rows.values()].reduce(reported, state),
      agents: named(rows, state.directory),
      agentsIncomplete: payload.snapshot_incomplete === true,
      dropped: state.dropped + dropped,
    };
  },

  task_snapshot(state, payload) {
    const report = readTasks(state, payload.tasks);
    if (report === null) return null;
    return { ...state, tasks: report.tasks, dropped: state.dropped + report.dropped };
  },

  envelope(state, payload) {
    const envelope = parseEnvelope(payload);
    if (envelope === null) return null;
    if (envelope.type === "task") return taskEvent(state, envelope);
    let next = state;
    if (STATE_TYPES.has(envelope.type)) {
      next = reported(next, envelope);
      const before = state.agents.get(envelope.agentId);
      const end = envelope.state;
      // Only this event tells that a turn has ended just now.
      if ((end === "done" || end === "error") && end !== before?.state) {
        const kept = { state: end, at: performance.now() } as const;
        next = { ...next, ends: new Map(next.ends).set(envelope.agentId, kept) };
      }
      // What the server says about an agent that went away has no name of its own.
      const nameless = !payload.display_name && before !== undefined;
      const kept = nameless ? { ...envelope, displayName: before.displayName } : envelope;
      next = {
        ...next,
        agents: named(new Map(next.agents).set(envelope.agentId, kept), next.directory),
      };
    } else if (envelope.sessionId !== null && !next.replays.has(envelope.agentId)) {
      // A line without a session id says nothing; a replayed one is from the past.
      next = seen(next, envelope.agentId, envelope.sessionId);
    }
    if (TRANSCRIPT_TYPES.has(envelope.type)) {
      for (const pane of panesOf(envelope)) {
        if (!hidden(next, pane, envelope)) next = addToPane(next, pane, envelope);
      }
    }
    return next;
  },

  history(state, payload) {
    if (!isRecord(payload.agents)) return null;
    const clearWatermarks = new Map<string, string>();
    if (isRecord(payload.clear_watermarks)) {
      for (const [pane, ts] of Object.entries(payload.clear_watermarks)) {
        if (typeof ts === "string") clearWatermarks.set(pane, ts);
      }
    }
    let dropped = 0;
    const transcripts = new Map<string, readonly Envelope[]>();
    for (const [pane, rows] of Object.entries(payload.agents)) {
      const parsed = list(rows).map(parseEnvelope);
      const entries = parsed.filter((row) => row !== null);
      dropped += parsed.length - entries.length;
      transcripts.set(pane, entries.reduce(insert, []));
    }
    return {
      ...state,
      transcripts,
      clearWatermarks,
      historyReceived: true,
      historyIncomplete: payload.history_incomplete === true,
      dropped: state.dropped + dropped,
    };
  },

  history_replay_envelope(state, payload) {
    const envelope = parseEnvelope(payload.envelope);
    if (envelope === null || typeof payload.pane_agent_id !== "string") return null;
    return addToPane(state, payload.pane_agent_id, envelope);
  },

  /**
   * The wrapper sends the whole transcript again after this, as live envelopes until
   * the replay with this id is complete.
   */
  history_reset(state, payload) {
    const { agent_id: agentId, replay_id: replayId } = payload;
    if (typeof agentId !== "string") return null;
    const next =
      typeof replayId === "string"
        ? { ...state, replays: new Map(state.replays).set(agentId, replayId) }
        : state;
    return withPane(next, agentId, () => []);
  },

  history_replay_complete(state, payload) {
    const { agent_id: agentId, replay_id: replayId } = payload;
    if (typeof agentId !== "string") return null;
    // Only the completion of the latest replay ends it.
    if (state.replays.get(agentId) !== replayId) return state;
    return { ...state, replays: without(state.replays, agentId) };
  },

  history_cleared(state, payload) {
    const { agent_id: agentId, session_id: sessionId, clear_watermark: watermark } = payload;
    if (typeof agentId !== "string" || typeof sessionId !== "string") return null;
    const next = withWatermark(seen(state, agentId, sessionId), agentId, watermark);
    return withPane(next, agentId, (rows) =>
      rows.filter((row) => row.sessionId === sessionId && !hidden(next, agentId, row)),
    );
  },

  session_reset_started(state, payload) {
    const { origin } = payload;
    return withRun(state, payload, (runs, run) => [
      // One at a time: another one whose end was not seen is over.
      ...runs.filter(({ id, end }) => id !== run.id && end !== null),
      { ...run, origin: typeof origin === "string" ? origin : null },
    ]);
  },

  session_reset_failed(state, payload) {
    const failure = typeof payload.reason === "string" ? payload.reason : "unknown_error";
    return withRunEnd(state, payload, failure);
  },

  session_reset_completed(state, payload) {
    const agentId = payload.agent_id;
    let next = withRunEnd(state, payload, null);
    if (next === null || typeof agentId !== "string") return next;
    // The new wrapper is not heard yet: what came before belongs to the old one. The session
    // that the reset names is where it went, not where the agent is now.
    next = {
      ...next,
      sessions: without(next.sessions, agentId),
      takes: without(next.takes, agentId),
      replays: without(next.replays, agentId),
    };
    if (payload.mode !== "clear") return next;
    // Only the divider of this very reset remains. It arrives before this event.
    return withPane(withWatermark(next, agentId, payload.clear_watermark), agentId, (rows) =>
      rows.filter(
        (row) =>
          row.type === "session_boundary" &&
          row.payload.mode === "clear" &&
          row.payload.request_id === payload.request_id,
      ),
    );
  },

  agent_deleted(state, payload) {
    const agentId = payload.agent_id;
    if (typeof agentId !== "string") return null;
    return { ...state, deleted: new Set(state.deleted).add(agentId) };
  },

  hosts(state, payload) {
    if (!isRecord(payload.hosts)) return null;
    // The row of a host does not have to repeat its own key.
    const named = Object.fromEntries(
      Object.entries(payload.hosts).map(([id, row]) => [
        id,
        isRecord(row) ? { ...row, host_id: id } : row,
      ]),
    );
    const { rows, dropped } = parseMap(named, parseHost);
    return {
      ...state,
      hosts: { hosts: rows, incomplete: payload.hosts_incomplete === true },
      dropped: state.dropped + dropped,
    };
  },

  catalog_result(state, { request_id: requestId, ok, reason }) {
    if (typeof requestId !== "string" || typeof ok !== "boolean") return null;
    const failure = ok ? null : typeof reason === "string" ? reason : "unknown_error";
    return { ...state, modelRead: { requestId, failure } };
  },

  runner_sessions(state, payload) {
    const report = sessionList(payload);
    return report === null ? null : { ...state, sessionList: report };
  },

  spawn_result(state, payload) {
    const report = parseReport(payload);
    if (report === null || typeof payload.agent_id !== "string") return null;
    return { ...state, reports: new Map(state.reports).set(payload.agent_id, report) };
  },

  directory(state, payload) {
    if (!isRecord(payload.entries)) return null;
    const { rows, dropped } = parseMap(payload.entries, parseDirectoryEntry);
    const agents = named(state.agents, rows);
    const directoryIncomplete = payload.directory_incomplete === true;
    const total = state.dropped + dropped;
    return { ...state, agents, directory: rows, directoryIncomplete, dropped: total };
  },

  rooms_snapshot(state, payload) {
    if (!Array.isArray(payload.rooms) || !isRecord(payload.memberships)) return null;
    const rooms = payload.rooms.flatMap((row) => parseRoom(row) ?? []);
    const { rows: memberships, dropped } = parseMap(payload.memberships, (roomId) =>
      typeof roomId === "string" && roomId !== "" ? roomId : null,
    );
    const unread = dropped + payload.rooms.length - rooms.length;
    // With a row that cannot be read, the list does not tell whom it leaves out.
    const incomplete = payload.snapshot_incomplete === true || unread > 0;
    return {
      ...state,
      rooms: { rooms, memberships, incomplete },
      dropped: state.dropped + unread,
    };
  },

  matters_snapshot(state, payload) {
    if (payload.unavailable === true) return { ...state, matters: { kind: "unavailable" } };
    if (!Array.isArray(payload.matters)) return null;
    const open = payload.matters.flatMap((row) => parseMatter(row) ?? []);
    const dropped = payload.matters.length - open.length;
    return {
      ...state,
      matters: { kind: "known", open, incomplete: dropped > 0 },
      dropped: state.dropped + dropped,
    };
  },

  status_line_snapshot(state, payload) {
    if (!isRecord(payload.agents)) return null;
    const { rows, dropped } = parseMap(payload.agents, parseStatusLine);
    // A live line can arrive between the join and this snapshot.
    for (const [agentId, line] of state.statusLines ?? []) putNewer(rows, agentId, line);
    return {
      ...state,
      statusLines: rows,
      statusLinesIncomplete: payload.snapshot_incomplete === true,
      dropped: state.dropped + dropped,
    };
  },

  status_line(state, payload) {
    const line = parseStatusLine(payload);
    if (line === null || typeof payload.agent_id !== "string") return null;
    const statusLines = new Map(state.statusLines);
    putNewer(statusLines, payload.agent_id, line);
    return { ...state, statusLines };
  },

  status_line_settings(state, payload) {
    const statusLimit = parseStatusLimit(payload);
    return statusLimit && { ...state, statusLimit };
  },

  /** The whole list, or a change of one agent. */
  wrapper_build_info(state, payload) {
    if (isRecord(payload.builds)) {
      const { rows: builds, dropped } = parseMap(payload.builds, parseBuild);
      return { ...state, builds, dropped: state.dropped + dropped };
    }
    const agentId = payload.agent_id;
    if (typeof agentId !== "string") return null;
    if (payload.cleared === true) return { ...state, builds: without(state.builds, agentId) };
    const build = parseBuild(payload);
    return build && { ...state, builds: new Map(state.builds).set(agentId, build) };
  },

  action_marker_snapshot(state, payload) {
    if (!isRecord(payload.agents)) return null;
    const requests = isRecord(payload.requests) ? payload.requests : {};
    const ids = new Set([...Object.keys(payload.agents), ...Object.keys(requests)]);
    const agents = payload.agents;
    return {
      ...state,
      markers: new Map(
        [...ids].map((id) => [id, parseMarkers(own(agents, id), own(requests, id))]),
      ),
      markersIncomplete: false,
    };
  },

  action_marker_changed(state, payload) {
    if (typeof payload.agent_id !== "string") return null;
    const row = parseMarkers(payload.markers, payload.requests);
    return { ...state, markers: new Map(state.markers).set(payload.agent_id, row) };
  },
};

/**
 * Whether the wrapper offers the question dialog. Some envelopes do not name the
 * capabilities; then the server lists the question only if the wrapper offered it before.
 */
export function takesAnswers(lobby: LobbyState, { agentId, ext }: Envelope): boolean {
  if (!Object.hasOwn(ext, "session_capabilities")) {
    return lobby.markers?.get(agentId)?.requests.includes("question") === true;
  }
  const capabilities = ext.session_capabilities;
  return isRecord(capabilities) && capabilities.supports_user_input_dialog === true;
}

/**
 * Whether a connected agent asks for a permission or an answer, by the rule of the list of
 * what waits (src/ui/waiting.ts).
 */
export function carriesRequest(lobby: LobbyState, agent: Envelope): boolean {
  const { pending_permission: permission, pending_question: question } = agent.ext;
  if (agent.state === "disconnected") return false;
  return permission != null || (question != null && takesAnswers(lobby, agent));
}

/** Another session than the one last seen ends what the agent said it takes. */
function seen(state: LobbyState, agentId: string, sessionId: string | null): LobbyState {
  if (state.sessions.get(agentId) === sessionId) return state;
  return {
    ...state,
    sessions: new Map(state.sessions).set(agentId, sessionId),
    takes: without(state.takes, agentId),
  };
}

/**
 * Takes a report of the state of an agent into what is known of it. It can say what the
 * agent takes; if it does not and is of no sparse kind, or has no session id, that ends.
 */
function reported(state: LobbyState, envelope: Envelope): LobbyState {
  const { agentId, sessionId, type } = envelope;
  const seed = envelope.ext.delivery_policy;
  let next = seen(state, agentId, sessionId);
  if (seed !== undefined && !next.deliveryPolicies.has(agentId))
    next = withDeliveryPolicy(next, agentId, deliveryPolicy(seed));
  // A replay that the agent did not finish before it went away cannot end any more.
  if (envelope.state === "disconnected") {
    next = { ...next, replays: without(next.replays, agentId) };
    if (next.tasks?.has(agentId)) next = { ...next, tasks: without(next.tasks, agentId) };
  }
  const said = namedTakes(envelope);
  if (said !== undefined) return { ...next, takes: new Map(next.takes).set(agentId, said) };
  if (SPARSE_TYPES.has(type) && sessionId !== null) return next;
  return { ...next, takes: without(next.takes, agentId) };
}

/** The agents by the names in the directory, which has those given before this connection. */
function named(
  agents: ReadonlyMap<string, Envelope>,
  directory: LobbyState["directory"],
): ReadonlyMap<string, Envelope> {
  return new Map(
    [...agents].map(([id, agent]) => {
      const name = directory?.get(id)?.displayName ?? agent.displayName;
      return [id, name === agent.displayName ? agent : { ...agent, displayName: name }];
    }),
  );
}

/** A message between agents belongs to both of them. */
function panesOf(envelope: Envelope): string[] {
  if (envelope.type !== "inter_agent_message") return [envelope.agentId];
  const to = envelope.payload.to;
  const panes = new Set([envelope.agentId]);
  if (typeof to === "string" && to !== "") panes.add(to);
  // Notices of the server have no pane of their own.
  panes.delete("server");
  return [...panes];
}

/**
 * Whether a live message was cleared for this agent. Rows of the history or a replay
 * were selected by the server, in an order that their times do not show.
 */
function hidden(state: LobbyState, pane: string, entry: Envelope): boolean {
  if (entry.type !== "inter_agent_message") return false;
  const watermark = state.clearWatermarks.get(pane);
  return watermark !== undefined && entry.ts <= watermark;
}

function addToPane(state: LobbyState, pane: string, entry: Envelope): LobbyState {
  return withPane(state, pane, (rows) => insert(rows, entry));
}

function withPane(
  state: LobbyState,
  pane: string,
  change: (rows: readonly Envelope[]) => readonly Envelope[],
): LobbyState {
  // The server sends the history before any other event about transcripts, and it
  // contains everything until then.
  if (!state.historyReceived) return state;
  const rows = state.transcripts.get(pane) ?? [];
  const changed = change(rows);
  if (changed === rows) return state;
  return { ...state, transcripts: new Map(state.transcripts).set(pane, changed) };
}

function withWatermark(state: LobbyState, agentId: string, ts: unknown): LobbyState {
  if (typeof ts !== "string") return state;
  const clearWatermarks = new Map(state.clearWatermarks);
  raise(clearWatermarks, agentId, ts);
  return { ...state, clearWatermarks };
}

const RUNS_KEPT = 8;

function withRun(
  state: LobbyState,
  { agent_id: agentId, request_id: id, mode }: Json,
  change: (runs: readonly ResetRun[], run: ResetRun) => readonly ResetRun[],
): LobbyState | null {
  if (typeof agentId !== "string" || typeof id !== "string") return null;
  const run = { id, mode: typeof mode === "string" ? mode : "", origin: null, end: null };
  const runs = change(state.resetRuns.get(agentId) ?? [], run).slice(-RUNS_KEPT);
  return { ...state, resetRuns: new Map(state.resetRuns).set(agentId, runs) };
}

function withRunEnd(state: LobbyState, payload: Json, failure: string | null): LobbyState | null {
  return withRun(state, payload, (runs, run) =>
    runs.some(({ id }) => id === run.id)
      ? runs.map((other) => (other.id === run.id ? { ...other, end: { failure } } : other))
      : // Its start was not seen. It ended before the one that runs now began.
        [
          ...runs.filter(({ end }) => end !== null),
          { ...run, end: { failure } },
          ...runs.filter(({ end }) => end === null),
        ],
  );
}

/** Whether a session reset of the agent is known to run. The server refuses messages then. */
export function isResetting(lobby: LobbyState | null, agentId: string): boolean {
  return lobby?.resetRuns.get(agentId)?.some(({ end }) => end === null) === true;
}

/**
 * Two rows are the same entry when all of this is equal. The server can write
 * several notices with one timestamp; receiver and conversation tell them apart.
 */
export function entryKey(entry: Envelope): string {
  const notice = entry.agentId === "server" && entry.type === "inter_agent_message";
  return JSON.stringify([
    entry.agentId,
    entry.sessionId,
    entry.ts,
    entry.seq,
    entry.type,
    notice ? entry.payload.to : null,
    notice ? entry.payload.conversation_id : null,
  ]);
}

/** The order of the entries of a conversation. */
export function compare(a: Envelope, b: Envelope): number {
  if (a.ts !== b.ts) return a.ts < b.ts ? -1 : 1;
  return a.seq - b.seq;
}

function insert(rows: readonly Envelope[], entry: Envelope): readonly Envelope[] {
  let at = rows.length;
  while (at > 0 && compare(rows[at - 1]!, entry) > 0) at -= 1;
  const key = entryKey(entry);
  for (let i = at - 1; i >= 0 && compare(rows[i]!, entry) === 0; i -= 1) {
    if (entryKey(rows[i]!) === key) return rows;
  }
  return [...rows.slice(0, at), entry, ...rows.slice(at)].slice(-MAX_TRANSCRIPT);
}

function parseMap<T>(value: Json, parse: (row: unknown) => T | null) {
  const rows = new Map<string, T>();
  let dropped = 0;
  for (const [key, raw] of Object.entries(value)) {
    const row = parse(raw);
    if (row === null) dropped += 1;
    else rows.set(key, row);
  }
  return { rows, dropped };
}

function own(value: Json, key: string): unknown {
  return Object.hasOwn(value, key) ? value[key] : undefined;
}

function putNewer(lines: Map<string, StatusLine>, agentId: string, line: StatusLine): void {
  const held = lines.get(agentId);
  if (held === undefined || isNewer(line, held)) lines.set(agentId, line);
}

type Written = Pick<StatusLine, "updatedAt" | "seq">;
export function isNewer(line: Written, held: Written): boolean {
  return (
    line.updatedAt > held.updatedAt || (line.updatedAt === held.updatedAt && line.seq > held.seq)
  );
}

function raise(watermarks: Map<string, string>, agentId: string, ts: string): void {
  const held = watermarks.get(agentId);
  if (held === undefined || held < ts) watermarks.set(agentId, ts);
}

function without<T>(map: ReadonlyMap<string, T>, key: string): ReadonlyMap<string, T> {
  const next = new Map(map);
  next.delete(key);
  return next;
}

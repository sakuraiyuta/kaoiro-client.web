import type { Channel, ConnectionView, Outcome } from "./protocol/connection";
import { isRecord } from "./protocol/parse";
import type { Json, LobbyState, Persona, ResetRun } from "./protocol/types";
import { LOBBY, isPresent, nameOf } from "./ui/desks";

/** What a reset of a desk is about, as three lists of ids in ascending order. */
export interface Targets {
  members: readonly string[];
  /** The open conversations among agents of the desk alone. */
  conversations: readonly string[];
  /** Its connected agents. */
  agents: readonly string[];
}

/**
 * Who is at which desk, for a list of the desks that is whole, and without the deleted agents:
 * after a deletion the server sends no new list. Neither does it after a start in the waiting
 * room, so that is where an agent with a state is that the list leaves out. An id that only a
 * conversation names stays unknown, unlike in `deskOf`.
 */
function placesOf({ rooms, agents, deleted }: LobbyState): ReadonlyMap<string, string> {
  const started = [...agents.keys()].map((id) => [id, LOBBY] as const);
  const all = [...started, ...(rooms?.memberships ?? [])];
  return new Map(all.filter(([id]) => !deleted.has(id)));
}

/** The ids of all desks and the desk of every agent, or null if that list is not whole. */
export function desksOf(lobby: LobbyState | null): string | null {
  if (lobby?.rooms == null || lobby.rooms.incomplete) return null;
  const desks = lobby.rooms.rooms.map(({ id }) => id);
  return JSON.stringify([desks.sort(), [...placesOf(lobby)].sort()]);
}

interface OpenRow {
  conversation_id: string;
  participants: string[];
}
const isOpen = (row: unknown) => isRecord(row) && row.status === "open";
/** Whether it can be told who takes part, and the conversation be named. */
const isReadable = (row: unknown): row is OpenRow =>
  isRecord(row) &&
  typeof row.conversation_id === "string" &&
  Array.isArray(row.participants) &&
  row.participants.every((id) => typeof id === "string");

/** Null if it is not known for sure, as in the room cleanup of the bundled dashboard. */
export function targetsOf(roomId: string, lobby: LobbyState | null, reply: Json): Targets | null {
  const rooms = lobby?.rooms;
  const { conversations, conversations_incomplete: isCut } = reply;
  if (isCut === true || !Array.isArray(conversations)) return null;
  if (lobby === null || rooms == null || rooms.incomplete || lobby.agentsIncomplete) return null;
  const desks = new Set(rooms.rooms.map(({ id }) => id));
  const places = placesOf(lobby);
  const isPlaced = (id: string) => desks.has(places.get(id) ?? "");
  const isHere = (id: string) => places.get(id) === roomId;
  const open = conversations.filter(isOpen);
  if (!open.every(isReadable)) return null;
  const isUnsure = open.some(
    ({ participants }) => participants.length === 0 || !participants.every(isPlaced),
  );
  if (!desks.has(roomId) || isUnsure || ![...lobby.agents.keys()].every(isPlaced)) return null;
  const agents = [...lobby.agents.values()].filter((a) => isPresent(a) && isHere(a.agentId));
  return {
    members: [...places.keys()].filter(isHere).sort(),
    conversations: open
      .filter(({ participants }) => participants.every(isHere))
      .map((row) => row.conversation_id)
      .sort(),
    agents: agents.map(({ agentId }) => agentId).sort(),
  };
}

/** Why the dialog has no footing any more. */
export type Stop = "connection" | "role" | "desks" | "agents";

/** What became of the request for an agent. */
export type Answer =
  { kind: "waiting" | "ok" | "unknown" | "away" } | { kind: "refused"; reason: string };

/** Refusals of a reset that say that nothing happened. */
const NOT_RESET = new Set([
  "agent_busy",
  "unsupported_session_reset",
  "invalid_mode",
  "unknown_agent",
  "missing_agent_id",
  "invalid_agent_id",
  "payload_too_large",
  "invalid_payload",
  "forbidden",
]);

function answerOf(outcome: Outcome): Answer {
  if (outcome.kind === "done") return { kind: "ok" };
  if (outcome.kind === "refused" && NOT_RESET.has(outcome.reason)) {
    return { kind: "refused", reason: outcome.reason };
  }
  return { kind: "unknown" };
}

/** One connected agent of the desk. */
export class ResetRow {
  readonly agentId: string;
  readonly name: string;
  readonly persona: Persona | null;
  taken = $state(true);
  /** Null until its turn. */
  answer = $state.raw<Answer | null>(null);
  /** The resets that were there when the request was sent, and the one seen since. */
  before: ReadonlySet<string> = new Set();
  run = $state.raw<ResetRun | null>(null);

  constructor(lobby: LobbyState, agentId: string) {
    this.agentId = agentId;
    this.name = nameOf(lobby, agentId);
    this.persona = lobby.agents.get(agentId)?.persona ?? null;
  }
}

export interface ResetPorts {
  link: () => ConnectionView;
  channel: () => Channel | null;
  operator: () => boolean;
  /** The agents of the desk in the order of its seats. */
  seats: () => readonly string[];
  afterReset?: (agentId: string) => (() => void) | undefined;
}

/**
 * One reset of a desk: the targets are worked out when the dialog opens and again when the
 * person confirms, then one request at a time is made. See docs/specs/resetting-a-desk.md.
 */
export class DeskReset {
  phase = $state.raw<"asking" | "none" | "ready" | "running" | "over">("asking");
  targets = $state.raw<Targets | null>(null);
  rows = $state.raw<readonly ResetRow[]>([]);
  closed = $state(0);
  unconfirmed = $state(0);
  /** Why the run ended before its last request. */
  stopped = $state.raw<Stop | null>(null);
  readonly #roomId: string;
  readonly #ports: ResetPorts;
  /** The connection on which the dialog was opened. All requests are bound to it. */
  readonly #channel: Channel | null;
  #timedOut = false;
  #ended = false;

  constructor(roomId: string, ports: ResetPorts) {
    this.#roomId = roomId;
    this.#ports = ports;
    this.#channel = ports.channel();
  }

  live(): boolean {
    return this.#ports.link().phase === "live" && this.#channel?.current() === true;
  }

  /** What takes the footing away now, for the page and around each request. */
  stop(): Stop | null {
    const { lobby } = this.#ports.link();
    if (!this.live()) return "connection";
    if (!this.#ports.operator()) return "role";
    if (lobby?.rooms == null) return "desks";
    return lobby.agentsIncomplete ? "agents" : null;
  }

  readonly canReset = $derived.by(
    () =>
      this.phase === "ready" &&
      this.stop() === null &&
      (this.targets!.conversations.length > 0 || this.rows.some(({ taken }) => taken)),
  );

  async load(): Promise<void> {
    const desks = desksOf(this.#ports.link().lobby);
    const targets = await this.#targets();
    if (this.#ended) return;
    const { lobby } = this.#ports.link();
    if (targets === null || lobby === null || desks === null || desks !== desksOf(lobby)) {
      this.phase = "none";
      return;
    }
    const seats = this.#ports.seats();
    this.rows = [...targets.agents]
      .sort((a, b) => seats.indexOf(a) - seats.indexOf(b))
      .map((agentId) => new ResetRow(lobby, agentId));
    this.targets = targets;
    this.phase = "ready";
  }

  /** The conversations first, then the taken agents, both by id. Nothing is sent twice. */
  async run(): Promise<void> {
    if (!this.canReset) return;
    this.phase = "running";
    const first = this.targets!;
    const second = await this.#targets();
    if (this.#ended) return;
    if (JSON.stringify(second) !== JSON.stringify(first)) {
      this.phase = "none";
      return;
    }
    const taken = this.rows.filter(({ taken }) => taken);
    const steps = [
      ...first.conversations.map((id) => () => this.#close(id)),
      ...taken.sort((a, b) => (a.agentId < b.agentId ? -1 : 1)).map((r) => () => this.#reset(r)),
    ];
    for (const step of steps) {
      // This is also the look at the footing that follows the answer before it.
      this.stopped = this.stop();
      if (this.stopped !== null) break;
      const outcome = await step();
      if (this.#ended) return;
      if (outcome?.kind === "refused" && outcome.reason === "forbidden") {
        this.stopped = "role";
        break;
      }
    }
    // The look that follows the last answer.
    this.stopped ??= this.stop();
    this.phase = "over";
  }

  /** Follows the resets of the rows for as long as the connection lasts. */
  observe(): void {
    if (!this.live()) return;
    const runs = this.#ports.link().lobby?.resetRuns;
    for (const row of this.rows) {
      if (row.answer === null) continue;
      const since = runs
        ?.get(row.agentId)
        ?.findLast(({ id, mode }) => mode === "clear" && !row.before.has(id));
      row.run = since ?? null;
    }
  }

  /** Whether closing the result has to read everything again: a request had no answer. */
  reconnectDue(): boolean {
    return this.phase === "over" && this.#timedOut && this.live();
  }

  /** The dialog is gone. Nothing more is sent. */
  end(): void {
    this.#ended = true;
  }

  async #request(event: string, payload: Json): Promise<Outcome> {
    const none: Outcome = { kind: "refused", reason: "not_connected" };
    return (await this.#channel?.request(event, payload)) ?? none;
  }

  async #targets(): Promise<Targets | null> {
    const outcome = await this.#request("list_conversations", { scope: "room_cleanup" });
    const { lobby } = this.#ports.link();
    return outcome.kind === "done" ? targetsOf(this.#roomId, lobby, outcome.reply) : null;
  }

  async #close(id: string): Promise<Outcome> {
    const outcome = await this.#request("close_conversation", { conversation_id: id });
    if (outcome.kind === "done") this.closed += 1;
    else this.unconfirmed += 1;
    this.#timedOut ||= outcome.kind === "unconfirmed";
    return outcome;
  }

  async #reset(row: ResetRow): Promise<Outcome | null> {
    const lobby = this.#ports.link().lobby;
    if (!isPresent(lobby?.agents.get(row.agentId))) {
      row.answer = { kind: "away" };
      return null;
    }
    row.before = new Set(lobby?.resetRuns.get(row.agentId)?.map(({ id }) => id));
    row.answer = { kind: "waiting" };
    const body = { agent_id: row.agentId, mode: "clear" };
    const retire = this.#ports.afterReset?.(row.agentId);
    const outcome = await this.#request("session_reset", body);
    retire?.();
    row.answer = answerOf(outcome);
    this.#timedOut ||= outcome.kind === "unconfirmed";
    return outcome;
  }
}

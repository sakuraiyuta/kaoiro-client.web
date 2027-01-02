import type { Channel, ConnectionView, Outcome } from "./protocol/connection";
import { isRecord } from "./protocol/parse";
import type { Json, LobbyState, Persona, ResetRun } from "./protocol/types";
import { LOBBY, isPresent, listedName, nameOf } from "./ui/desks";

/** What a reset of a desk is about, as three lists of ids in ascending order. */
export interface Targets {
  members: readonly string[];
  /** The open conversations among agents of the desk alone. */
  conversations: readonly string[];
  /** Its connected agents. */
  agents: readonly string[];
  /** Only of all desks: the connected agents whose desk is not known. */
  leftOut?: readonly string[];
  /** Only of all desks: the open conversations of the reply that stay open. */
  stay?: readonly string[];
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

/**
 * Null if it is not known for sure, as in the room cleanup of the bundled dashboard. Without
 * a room it is about all desks, and what has no known desk is left out instead.
 */
export function targetsOf(
  roomId: string | null,
  lobby: LobbyState | null,
  reply: Json,
): Targets | null {
  const rooms = lobby?.rooms;
  const { conversations, conversations_incomplete: isCut } = reply;
  if (isCut === true || !Array.isArray(conversations)) return null;
  if (lobby === null || rooms == null || rooms.incomplete || lobby.agentsIncomplete) return null;
  const desks = new Set(rooms.rooms.map(({ id }) => id));
  const places = placesOf(lobby);
  const isPlaced = (id: string) => desks.has(places.get(id) ?? "");
  const isHere = (id: string) => (roomId === null ? isPlaced(id) : places.get(id) === roomId);
  const open = conversations.filter(isOpen);
  if (!open.every(isReadable)) return null;
  const sure = open.filter(
    (row) => row.participants.length > 0 && row.participants.every(isPlaced),
  );
  const isSure = sure.length === open.length && [...lobby.agents.keys()].every(isPlaced);
  if (roomId !== null && (!desks.has(roomId) || !isSure)) return null;
  const present = [...lobby.agents.values()].filter(isPresent).map(({ agentId }) => agentId);
  const targets = {
    members: [...places.keys()].filter(isHere).sort(),
    conversations: sure
      .filter(({ participants }) => participants.every(isHere))
      .map((row) => row.conversation_id)
      .sort(),
    agents: present.filter(isHere).sort(),
  };
  if (roomId !== null) return targets;
  const leftOut = present.filter((id) => !isPlaced(id)).sort();
  const stay = open.filter((row) => !sure.includes(row)).map((row) => row.conversation_id);
  return { ...targets, leftOut, stay };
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
  /** Its desk when the dialog opened. */
  readonly roomId: string;
  readonly persona: Persona | null;
  taken = $state(true);
  /** Null until its turn. */
  answer = $state.raw<Answer | null>(null);
  /** The resets that were there when the request was sent, and the one seen since. */
  before: ReadonlySet<string> = new Set();
  run = $state.raw<ResetRun | null>(null);

  constructor(lobby: LobbyState, agentId: string) {
    this.agentId = agentId;
    this.roomId = placesOf(lobby).get(agentId)!;
    this.persona = lobby.agents.get(agentId)?.persona ?? null;
  }
}

export interface ResetPorts {
  link: () => ConnectionView;
  channel: () => Channel | null;
  operator: () => boolean;
  /** The agents in the order of the page: of the desk, or desk by desk. */
  seats: () => readonly string[];
  afterReset?: (agentId: string) => (() => void) | undefined;
}

/**
 * One reset of a desk, or of all desks (docs/specs/resetting-all-desks.md): the targets are worked out when the dialog opens and again when the
 * person confirms, then one request at a time is made. See docs/specs/resetting-a-desk.md.
 */
export class DeskReset {
  phase = $state.raw<"asking" | "none" | "ready" | "running" | "over">("asking");
  targets = $state.raw<Targets | null>(null);
  deskCount = $state(0);
  rows = $state.raw<readonly ResetRow[]>([]);
  /** The names by which the dialog first showed its agents, also those without a row. */
  names = $state.raw<ReadonlyMap<string, string>>(new Map());
  /** A row got another name before the run. The choice was made by the old one. */
  renamed = $state(false);
  closed = $state(0);
  unconfirmed = $state(0);
  /** Only of all desks: what came up after the dialog opened, by id, and is left as it is. */
  since = $state.raw<{ conversations: number; agents: readonly string[] } | null>(null);
  /** Why the run ended before its last request. */
  stopped = $state.raw<Stop | null>(null);
  /** Null for all desks. */
  readonly #roomId: string | null;
  readonly #ports: ResetPorts;
  /** The connection on which the dialog was opened. All requests are bound to it. */
  readonly #channel: Channel | null;
  /** The second look is over, and the requests go out. */
  #begun = false;
  #timedOut = false;
  #ended = false;

  constructor(roomId: string | null, ports: ResetPorts) {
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
    if (lobby?.rooms == null || lobby.rooms.incomplete) return "desks";
    return lobby.agentsIncomplete ? "agents" : null;
  }

  readonly canReset = $derived.by(
    () =>
      this.phase === "ready" &&
      this.stop() === null &&
      !this.renamed &&
      !this.#hasNewName() &&
      (this.targets!.conversations.length > 0 || this.rows.some(({ taken }) => taken)),
  );

  async load(): Promise<void> {
    const desks = desksOf(this.#ports.link().lobby);
    const targets = await this.#targets();
    if (this.#ended) return;
    const { lobby } = this.#ports.link();
    // Who sits where does not matter for all desks.
    const isMoved = this.#roomId !== null && (desks === null || desks !== desksOf(lobby));
    if (targets === null || lobby === null || isMoved) {
      this.phase = "none";
      return;
    }
    const seats = this.#ports.seats();
    // One that the page has no seat for yet comes last.
    const at = (id: string) => (seats.includes(id) ? seats.indexOf(id) : seats.length);
    this.rows = [...targets.agents]
      .sort((a, b) => at(a) - at(b))
      .map((agentId) => new ResetRow(lobby, agentId));
    this.#name([...targets.agents, ...(targets.leftOut ?? [])], lobby);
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
    const isSame = JSON.stringify(second) === JSON.stringify(first);
    if (second === null || (this.#roomId !== null && !isSame)) {
      this.phase = "none";
      return;
    }
    // Looked at here as well, since an effect can come later.
    this.renamed ||= this.#hasNewName();
    if (this.renamed) {
      this.phase = "ready";
      return;
    }
    this.#begun = true;
    const conversations = this.#inBoth(first, second);
    const taken = this.rows.filter(
      ({ taken, agentId }) => taken && second.agents.includes(agentId),
    );
    const steps = [
      ...conversations.map((id) => () => this.#close(id)),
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

  /**
   * Keeps what both looks have, and says of the rest what became of it. For one desk both are
   * the same.
   */
  #inBoth(first: Targets, second: Targets): readonly string[] {
    const conversations = first.conversations.filter((id) => second.conversations.includes(id));
    const { lobby } = this.#ports.link();
    this.targets = { ...first, conversations };
    for (const row of this.rows) {
      const isAway = row.taken && !isPresent(lobby?.agents.get(row.agentId));
      if (isAway) row.answer = { kind: "away" };
    }
    if (this.#roomId !== null) return conversations;
    // Also what would have been left out anyway.
    const talks = ({ conversations, stay = [] }: Targets) => [...conversations, ...stay];
    const everybody = ({ agents, leftOut = [] }: Targets) => [...agents, ...leftOut];
    const isNew = (before: readonly string[]) => (id: string) => !before.includes(id);
    const agents = everybody(second).filter(isNew(everybody(first)));
    if (lobby !== null) this.#name(agents, lobby);
    this.since = {
      conversations: talks(second).filter(isNew(talks(first))).length,
      agents,
    };
    return conversations;
  }

  #name(ids: readonly string[], lobby: LobbyState): void {
    this.names = new Map([...this.names, ...ids.map((id) => [id, nameOf(lobby, id)] as const)]);
  }

  /** Whether a row is called otherwise now. A name that no list has is no new one. */
  #hasNewName(): boolean {
    const { lobby } = this.#ports.link();
    return this.rows.some(({ agentId }) => {
      const now = lobby && listedName(lobby, agentId);
      return now !== null && now !== this.names.get(agentId);
    });
  }

  /** Follows the names until the run, and the resets of the rows, while the connection lasts. */
  observe(): void {
    if (!this.live()) return;
    if (!this.#begun && this.#hasNewName()) this.renamed = true;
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
    const targets = outcome.kind === "done" ? targetsOf(this.#roomId, lobby, outcome.reply) : null;
    if (this.#roomId === null && this.targets === null && targets !== null) {
      this.deskCount = lobby?.rooms?.rooms.filter(({ id }) => id !== LOBBY).length ?? 0;
    }
    return targets;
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

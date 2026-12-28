import type { ConnectionView, Outcome } from "./protocol/connection";
import { isResetting } from "./protocol/lobby";
import { isRecord, list } from "./protocol/parse";
import type { Envelope, Json, LobbyState, Persona } from "./protocol/types";
import { byName, isPresent, nameOf } from "./ui/desks";
import { resetModes } from "./ui/settings";

/** Why the run sends nothing more. */
export type Stop = "connection" | "role" | "desk" | "unanswered";

/** Why one request is not made. */
export type Skip = "moved" | "away" | "unable" | "reset" | "session" | "busy";

export type Result =
  | { kind: "waiting" | "done" | "gone" | "unknown" | "unreached" }
  | { kind: "refused"; reason: string }
  | { kind: "skipped"; why: Skip };

/** Why there is nothing to confirm. */
export type Failure =
  { kind: "refused"; reason: string } | { kind: "unanswered" | "incomplete" | "cut" | "connection" };

/** The states in which the server accepts a reset. */
const READY = new Set(["idle", "waiting_input"]);

/** A conversation that was among agents of the desk when everything was fixed. */
export class ResetConversation {
  readonly id: string;
  readonly participants: readonly string[];
  readonly names: string;
  result = $state.raw<Result | null>(null);

  constructor(lobby: LobbyState, id: string, participants: readonly string[]) {
    this.id = id;
    this.participants = participants;
    this.names = participants.map((agentId) => nameOf(lobby, agentId)).join(", ");
  }
}

/** One connected agent of the desk, as it was when everything was fixed. */
export class ResetRow {
  readonly agentId: string;
  readonly name: string;
  readonly persona: Persona;
  /** What bars it from being taken in this dialog, for good. */
  readonly barred: "unable" | "reset" | null;
  readonly #runs: ReadonlySet<string>;
  readonly #session: string | null;
  taken = $state(false);
  /** A reset that began later, or another session. What was seen once is not undone. */
  seen = $state.raw<"reset" | "session" | null>(null);
  result = $state.raw<Result | null>(null);

  constructor(lobby: LobbyState, agent: Envelope) {
    const { agentId } = agent;
    this.agentId = agentId;
    this.name = nameOf(lobby, agentId);
    this.persona = agent.persona;
    const offers = resetModes(agent).includes("new");
    this.barred = !offers ? "unable" : isResetting(lobby, agentId) ? "reset" : null;
    this.#runs = new Set(lobby.resetRuns.get(agentId)?.map(({ id }) => id));
    this.#session = lobby.sessions.get(agentId) ?? null;
    this.taken = this.barred === null && READY.has(agent.state);
  }

  look(lobby: LobbyState): void {
    if (this.seen !== null) return;
    if (lobby.resetRuns.get(this.agentId)?.some(({ id }) => !this.#runs.has(id))) {
      this.seen = "reset";
    } else if ((lobby.sessions.get(this.agentId) ?? null) !== this.#session) {
      this.seen = "session";
    }
  }
}

export interface ResetPorts {
  link: () => ConnectionView;
  /** Counts the connections that went live. */
  generation: () => number;
  operator: () => boolean;
  lead: () => string | null;
  read: (event: string, payload: Json) => Promise<Outcome>;
  close: (conversationId: string) => Promise<Outcome>;
  /** Null if nothing was sent, because an own reset of the agent is still open. */
  reset: (agentId: string) => Promise<Outcome | null>;
}

/**
 * One reset of a desk: what it is about is fixed once, then one request at a time is
 * made. See docs/specs/resetting-a-desk.md.
 */
export class DeskReset {
  phase = $state.raw<"asking" | "failed" | "ready" | "running" | "over">("asking");
  failure = $state.raw<Failure | null>(null);
  /** Why the run ended before its last request. */
  stopped = $state.raw<Stop | null>(null);
  conversations: readonly ResetConversation[] = [];
  rows = $state.raw<readonly ResetRow[]>([]);
  /** Conversations that reach beyond the desk, and agents of it that are not connected. */
  crossing = 0;
  away = 0;
  readonly roomId: string;
  readonly #ports: ResetPorts;
  readonly #opened: number;
  #ended = false;

  constructor(roomId: string, ports: ResetPorts) {
    this.roomId = roomId;
    this.#ports = ports;
    this.#opened = ports.generation();
  }

  readonly canReset = $derived.by(
    () =>
      this.phase === "ready" &&
      this.stop() !== "connection" &&
      (this.conversations.length > 0 || this.rows.some(({ taken }) => taken)),
  );

  /*
   * A request is made only if all of it is known to be so, in what the server told
   * last. These three say what is not, for the page and right before a request.
   */

  stop(): Stop | null {
    const { phase, lobby } = this.#ports.link();
    if (phase !== "live" || this.#ports.generation() !== this.#opened) return "connection";
    if (!this.#ports.operator()) return "role";
    return lobby?.rooms?.rooms.some(({ id }) => id === this.roomId) ? null : "desk";
  }

  skipConversation({ participants }: ResetConversation): Skip | null {
    const { lobby } = this.#ports.link();
    return participants.every((id) => this.#isHere(lobby, id)) ? null : "moved";
  }

  skipRow(row: ResetRow): Skip | null {
    const { lobby } = this.#ports.link();
    if (!this.#isHere(lobby, row.agentId)) return "moved";
    const agent = lobby?.agents.get(row.agentId);
    if (agent === undefined || !isPresent(agent)) return "away";
    if (!resetModes(agent).includes("new")) return "unable";
    if (row.barred === "reset" || row.seen !== null) return row.seen ?? "reset";
    return READY.has(agent.state) ? null : "busy";
  }

  #isHere(lobby: LobbyState | null, agentId: string): boolean {
    return lobby?.rooms?.memberships.get(agentId) === this.roomId;
  }

  /** Follows the connection and its lists. */
  observe(): void {
    const { lobby } = this.#ports.link();
    if (lobby !== null) for (const row of this.rows) row.look(lobby);
  }

  /** Asks for the conversations. When the reply arrives, everything is fixed. */
  async load(): Promise<void> {
    const outcome = await this.#ports.read("list_conversations", { scope: "room_cleanup" });
    if (this.#ended) return;
    this.failure = this.#fix(outcome);
    this.phase = this.failure === null ? "ready" : "failed";
  }

  #fix(outcome: Outcome): Failure | null {
    if (this.stop() === "connection") return { kind: "connection" };
    if (outcome.kind === "refused") return { kind: "refused", reason: outcome.reason };
    if (outcome.kind !== "done") return { kind: "unanswered" };
    const { conversations, conversations_incomplete: isCut } = outcome.reply;
    if (isCut === true || !Array.isArray(conversations)) return { kind: "incomplete" };
    const { lobby } = this.#ports.link();
    const rooms = lobby?.rooms;
    if (lobby === null || !rooms || rooms.incomplete || lobby.agentsIncomplete) {
      return { kind: "cut" };
    }
    if (this.stop() === "desk") return { kind: "cut" };

    const here = (id: string) => this.#isHere(lobby, id);
    const open = conversations.flatMap((row) => {
      if (!isRecord(row) || row.status !== "open" || typeof row.conversation_id !== "string") {
        return [];
      }
      const all = list(row.participants);
      const participants = all.filter((id): id is string => typeof id === "string");
      const isWhole = participants.length > 0 && participants.length === all.length;
      return isWhole ? [{ id: row.conversation_id, participants }] : [];
    });
    const inside = open.filter(({ participants }) => participants.every(here));
    this.conversations = inside.map(
      ({ id, participants }) => new ResetConversation(lobby, id, participants),
    );
    this.crossing = open.filter(
      ({ participants }) => participants.some(here) && !participants.every(here),
    ).length;

    const members = [...rooms.memberships.keys()].filter(
      (id) => here(id) && !lobby.deleted.has(id),
    );
    const agents = members.flatMap((id) => {
      const agent = lobby.agents.get(id);
      return agent !== undefined && isPresent(agent) ? [agent] : [];
    });
    this.away = members.length - agents.length;
    const lead = this.#ports.lead();
    const rank = ({ agentId }: Envelope) => (agentId === lead ? 0 : 1);
    this.rows = agents
      .sort((a, b) => rank(a) - rank(b) || byName(a, b))
      .map((agent) => new ResetRow(lobby, agent));
    return null;
  }

  /** The conversations first, then the taken rows. Nothing is made a second time. */
  async run(): Promise<void> {
    if (!this.canReset) return;
    this.phase = "running";
    const steps = [
      ...this.conversations.map((item) => ({
        item,
        skip: () => this.skipConversation(item),
        send: () => this.#ports.close(item.id),
      })),
      ...this.rows
        .filter(({ taken }) => taken)
        .map((item) => ({
          item,
          skip: () => this.skipRow(item),
          send: () => this.#ports.reset(item.agentId),
        })),
    ];
    for (const { item, skip, send } of steps) {
      this.stopped = this.stop();
      if (this.stopped !== null) break;
      this.observe();
      const why = skip();
      if (why !== null) {
        item.result = { kind: "skipped", why };
        continue;
      }
      item.result = { kind: "waiting" };
      const outcome = await send();
      if (this.#ended) return;
      item.result = resultOf(outcome);
      if (item.result.kind === "unknown") this.stopped = "unanswered";
      else if (item.result.kind === "refused" && item.result.reason === "forbidden") {
        this.stopped = "role";
      }
      if (this.stopped !== null) break;
    }
    for (const { item } of steps) item.result ??= { kind: "unreached" };
    this.phase = "over";
  }

  /** The dialog is gone. Nothing more is sent. */
  end(): void {
    this.#ended = true;
  }
}

/** Refusals that say the conversation is closed already. */
const GONE = new Set(["conversation_closed", "unknown_conversation_id"]);

function resultOf(outcome: Outcome | null): Result {
  if (outcome === null) return { kind: "skipped", why: "reset" };
  if (outcome.kind === "unconfirmed") return { kind: "unknown" };
  if (outcome.kind === "done") return { kind: "done" };
  const { reason } = outcome;
  return GONE.has(reason) ? { kind: "gone" } : { kind: "refused", reason };
}

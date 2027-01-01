import { deliveryPolicy, withDeliveryPolicy } from "./delivery-policy";
import { applyEvent, emptyLobby } from "./lobby";
import { isRecord, parseEnvelope } from "./parse";
import { withoutQuestions } from "./questions";
import { withoutSessionList } from "./sessions";
import { askSheets, hasSheets, sheetNotTaken, withoutSheets, type SheetRead } from "./sheets";
import { withoutTasks } from "./tasks";
import type { Envelope, Json, LobbyState } from "./types";
import { randomUUID } from "./uuid";

/** Delays before the next attempt, in milliseconds. The last one repeats. */
const DELAYS = [1_000, 2_000, 5_000, 10_000, 30_000];
/** A connection that lived this long starts again with the first delay. */
const STABLE_MS = 30_000;
const ATTEMPT_TIMEOUT_MS = 20_000;
/** How long the rest of the start is waited for: any part of it may never come. */
const START_WAIT_MS = 1_000;
export const REQUEST_TIMEOUT_MS = 10_000;

export type TicketResult =
  { kind: "ticket"; ticket: string; user?: string } | { kind: "unauthorized" } | { kind: "failed" };

export function retryDelay(failures: number, random = Math.random): number {
  return DELAYS[Math.min(failures, DELAYS.length - 1)]! * (1 + 0.3 * random());
}

/** "full" if the frame would leave more than the limit waiting; nothing was sent. */
export type Offered = "sent" | "full" | "gone";

/** One transport with one joined channel. It is used once and never reconnects. */
export interface Transport {
  /** A server reply comes in a task of its own: what waits for it runs before the next task. */
  push(event: string, payload: Json, timeoutMs: number): Promise<PushReply>;
  /** Sends binary data, to which there is no answer. */
  offer(event: string, data: Uint8Array, limit: number): Offered;
  close(): void;
}

export type PushReply =
  { kind: "ok"; reply: unknown } | { kind: "error"; reply: unknown } | { kind: "timeout" };

export interface TransportHandlers {
  joined(reply: unknown): void;
  /** Each event comes in a task of its own: never within a call of the transport or of a handler. */
  event(name: string, payload: unknown): void;
  /** The join was refused or the transport ended. Called at most once. */
  ended(): void;
}

export type OpenTransport = (ticket: string, handlers: TransportHandlers) => Transport;

/** Errors with which the server says that a change may have happened. */
const UNCERTAIN_REASONS = new Set([
  "matter_change_unconfirmed",
  "question_change_unconfirmed",
  "room_change_unconfirmed",
]);

// A room write may reach disk before the server fails to sync it.
const ROOM_WRITES = new Set([
  "create_room",
  "rename_room",
  "delete_room",
  "move_agent",
  "set_room_representative",
]);

/** The server gives the same reason when it failed half way. */
const STATUS_WRITES = new Set(["clear_status_line", "set_status_line_retention"]);

/** After any other refusal of a deletion, parts of the agent may be gone. */
const DELETION_REFUSALS = new Set([
  "forbidden",
  "invalid_agent_id",
  "missing_agent_id",
  "unknown_agent",
  "not_disconnected",
]);

/** See "Requests" in docs/specs/connection.md. */
export type Outcome =
  { kind: "done"; reply: Json } | { kind: "refused"; reason: string } | { kind: "unconfirmed" };

/** The connection that was live when it was asked for, and never another one. */
export interface Channel {
  current(): boolean;
  request(event: string, payload: Json): Promise<Outcome>;
  offer(event: string, data: Uint8Array, limit: number): Offered;
}

export type Phase = "connecting" | "live" | "waiting" | "stopped";

export interface ConnectionView {
  phase: Phase;
  /** The last live state. It stays while a new connection is made. */
  lobby: LobbyState | null;
  /** When `lobby` stopped being current; null while live. */
  staleSince: number | null;
  capabilities: Readonly<Json>;
}

interface Attempt {
  abort: AbortController;
  transport: Transport | null;
  lobby: LobbyState;
  capabilities: Json;
  joined: boolean;
  hasSnapshot: boolean;
  /** Only the rest of the start is waited for. */
  settling: boolean;
  timer: ReturnType<typeof setTimeout>;
  liveSince: number | null;
  /** Settles the requests that are open when the attempt ends. */
  pending: Set<() => void>;
}

/** Whether the rest of the start is there: the rooms, and what the reply to the join promised. */
const hasStart = ({ capabilities: offered, lobby }: Attempt): boolean =>
  lobby.rooms !== null &&
  (offered.action_marker !== "v1" || lobby.historyReceived) &&
  (offered.matters !== "v1" || lobby.matters.kind !== "unknown") &&
  (offered.operator_questions !== "v1" || lobby.questions.kind !== "unknown");

export interface ConnectionOptions {
  open: OpenTransport;
  fetchTicket: (signal: AbortSignal) => Promise<TicketResult>;
  /** Returns true when this ticket must discard the previous login's view. */
  onTicket?: (result: Extract<TicketResult, { kind: "ticket" }>) => boolean;
  onChange: (view: ConnectionView, live?: Envelope) => void;
  onUnauthorized: () => void;
  onDemotion?: () => void;
  random?: () => number;
}

/** Owns the life of the connection. Every attempt has a new ticket, transport and state. */
export class Connection {
  #options: ConnectionOptions;
  #attempt: Attempt | null = null;
  #retry: ReturnType<typeof setTimeout> | undefined;
  #failures = 0;
  #view: ConnectionView = {
    phase: "stopped",
    lobby: null,
    staleSince: null,
    capabilities: {},
  };

  constructor(options: ConnectionOptions) {
    this.#options = options;
  }

  get view(): ConnectionView {
    return this.#view;
  }

  start(): void {
    if (this.#view.phase === "stopped") this.#connect();
  }

  /** Ends the connection for good and forgets the state. */
  stop(): void {
    this.#drop();
    this.#failures = 0;
    this.#publish({ phase: "stopped", lobby: null, staleSince: null, capabilities: {} });
  }

  /** Tries now instead of waiting for the delay, for example when the network is back. */
  retryNow(): void {
    if (this.#view.phase === "waiting") this.#connect();
  }

  /** Replaces a connection that may be dead without knowing it. */
  replace(): void {
    if (this.#view.phase !== "stopped") this.#connect();
  }

  /** The server says that the role is gone: nothing that is kept stays, and all is read again. */
  revoke(): void {
    if (this.#view.phase === "stopped") return;
    this.#options.onDemotion?.();
    this.#drop();
    this.#publish({ phase: "connecting", lobby: null, staleSince: null, capabilities: {} });
    this.#connect();
  }

  /** For requests that belong together and must not move to a new connection. */
  channel(): Channel | null {
    const attempt = this.#attempt;
    if (this.#view.phase !== "live" || attempt?.transport == null) return null;
    const { transport } = attempt;
    const current = () => this.#attempt === attempt;
    return {
      current,
      request: (event, payload) =>
        current()
          ? this.request(event, payload)
          : Promise.resolve({ kind: "refused", reason: "not_connected" }),
      offer: (event, data, limit) => (current() ? transport.offer(event, data, limit) : "gone"),
    };
  }

  async readDeliveryPolicy(agentId: string, owns: () => boolean): Promise<boolean> {
    const attempt = this.#attempt;
    const outcome = await this.request("get_delivery_policy", { agent_id: agentId });
    if (attempt === null || attempt !== this.#attempt || !owns()) return false;
    if (outcome.kind !== "done" || outcome.reply.agent_id !== agentId) return false;
    const view = deliveryPolicy(outcome.reply.delivery_policy);
    if (view === null) return false;
    attempt.lobby = withDeliveryPolicy(attempt.lobby, agentId, view);
    this.#publish({ lobby: attempt.lobby });
    return true;
  }

  async request(event: string, payload: Json): Promise<Outcome> {
    const attempt = this.#attempt;
    if (this.#view.phase !== "live" || attempt?.transport == null) {
      return { kind: "refused", reason: "not_connected" };
    }
    const reply = attempt.transport.push(event, { ...payload, version: "0" }, REQUEST_TIMEOUT_MS);
    let settle = () => {};
    const ended = new Promise<PushReply>((resolve) => {
      settle = () => resolve({ kind: "timeout" });
    });
    attempt.pending.add(settle);
    const result = await Promise.race([reply, ended]);
    attempt.pending.delete(settle);
    if (result.kind === "timeout") return { kind: "unconfirmed" };
    const body = isRecord(result.reply) ? result.reply : {};
    if (event === "set_room_representative") {
      if (attempt !== this.#attempt) return { kind: "unconfirmed" };
      if (result.kind === "error" && body.reason === "forbidden") this.revoke();
      if (
        result.kind === "ok" &&
        (body.room_id !== payload.room_id || body.representative_agent_id !== payload.agent_id)
      )
        return { kind: "unconfirmed" };
    }
    if (result.kind === "ok") {
      // The one reply that says what the server also pushes. Nothing may be offered in between.
      if (event === "delete_agent") this.#apply(attempt, "agent_deleted", payload);
      return { kind: "done", reply: body };
    }
    const reason = typeof body.reason === "string" ? body.reason : "unknown_error";
    // A start that got this far without a confirmed desk was not passed on to the host.
    const uncertain =
      (event !== "spawn" && UNCERTAIN_REASONS.has(reason)) ||
      (reason === "rooms_unavailable" && ROOM_WRITES.has(event)) ||
      (event === "set_permission" && reason === "persistence_failed") ||
      (event === "set_delivery_policy" &&
        (reason === "policy_unknown" || reason === "persistence_failed")) ||
      (reason === "status_line_unavailable" && STATUS_WRITES.has(event)) ||
      (event === "clear_action_marker" && reason === "action_marker_unavailable") ||
      (event === "delete_agent" && !DELETION_REFUSALS.has(reason));
    return uncertain ? { kind: "unconfirmed" } : { kind: "refused", reason };
  }

  /**
   * Sends a request that changes something. If its outcome is not known, everything is
   * read again on a new connection, once for all changes of the affected one.
   */
  async change(event: string, payload: Json): Promise<Outcome> {
    const attempt = this.#attempt;
    const outcome = await this.request(event, payload);
    if (outcome.kind === "unconfirmed" && this.#attempt === attempt) this.replace();
    return outcome;
  }

  #connect(): void {
    this.#drop();
    const attempt: Attempt = {
      abort: new AbortController(),
      transport: null,
      lobby: emptyLobby(),
      capabilities: {},
      joined: false,
      hasSnapshot: false,
      settling: false,
      timer: setTimeout(() => this.#fail(attempt), ATTEMPT_TIMEOUT_MS),
      liveSince: null,
      pending: new Set(),
    };
    this.#attempt = attempt;
    this.#publish({ phase: "connecting" });
    void this.#options
      .fetchTicket(attempt.abort.signal)
      .catch((): TicketResult => ({ kind: "failed" }))
      .then((result) => {
        if (this.#attempt !== attempt) return;
        if (result.kind === "ticket") {
          if (this.#options.onTicket?.(result)) {
            this.#publish({ lobby: null, staleSince: null, capabilities: {} });
          }
          if (this.#attempt === attempt) this.#open(attempt, result.ticket);
        } else if (result.kind === "failed") this.#fail(attempt);
        else {
          this.stop();
          this.#options.onUnauthorized();
        }
      });
  }

  #open(attempt: Attempt, ticket: string): void {
    const current = () => this.#attempt === attempt;
    const handlers: TransportHandlers = {
      joined: (reply) => {
        if (!current()) return;
        attempt.joined = true;
        attempt.capabilities = isRecord(reply) ? reply : {};
        if (attempt.capabilities.action_marker !== "v1") this.#options.onDemotion?.();
        this.#dropRevoked(attempt.capabilities);
        this.#settle(attempt);
      },
      event: (name, payload) => this.#apply(attempt, name, payload),
      ended: () => {
        if (current()) this.#fail(attempt);
      },
    };
    try {
      attempt.transport = this.#options.open(ticket, handlers);
    } catch {
      this.#fail(attempt);
    }
  }

  #apply(attempt: Attempt, name: string, payload: unknown): void {
    if (this.#attempt !== attempt) return;
    // Ignore even a change of target from a server that did not offer panels.
    if (name === "panel_changed" && !isRecord(payload)) return;
    if (attempt.capabilities.panels !== "v1") {
      if (name === "panel_changed") return;
      if (name === "state_sheet_snapshot" && isRecord(payload))
        payload = { ...payload, panels: undefined };
    }
    const before = attempt.lobby;
    attempt.lobby = applyEvent(before, name, payload);
    // A malformed snapshot leaves the agents as they were and does not count.
    if (name === "snapshot" && attempt.lobby.agents !== before.agents) {
      attempt.hasSnapshot = true;
    }
    if (attempt.liveSince !== null) {
      // History may not have arrived yet, so a live result need not be in the transcript.
      const live = name === "envelope" ? parseEnvelope(payload) : null;
      this.#show(attempt, {}, live ?? undefined);
    } else this.#settle(attempt);
  }

  /** Goes live with the whole start, so that the page changes once, or without what does not come. */
  #settle(attempt: Attempt): void {
    if (!attempt.joined || !attempt.hasSnapshot) return;
    if (hasStart(attempt)) this.#live(attempt);
    else if (!attempt.settling) {
      attempt.settling = true;
      clearTimeout(attempt.timer);
      attempt.timer = setTimeout(() => this.#live(attempt), START_WAIT_MS);
    }
  }

  /** The state of a role that this person no longer has must not stay on the screen. */
  #dropRevoked(capabilities: Json): void {
    const revoked = Object.keys(this.#view.capabilities).some(
      (name) => !Object.hasOwn(capabilities, name),
    );
    if (revoked) this.#publish({ lobby: null, staleSince: null, capabilities: {} });
  }

  #live(attempt: Attempt): void {
    clearTimeout(attempt.timer);
    attempt.liveSince = Date.now();
    this.#show(attempt, { phase: "live", staleSince: null, capabilities: attempt.capabilities });
  }

  /**
   * Publishes the state of a live attempt, and asks for the sheets of the rooms that have
   * come to be asked for; see "Asking" in docs/specs/state-sheets.md.
   */
  #show(attempt: Attempt, change: Partial<ConnectionView> = {}, live?: Envelope): void {
    // Without the capability nothing of the questions is kept, also from before the join.
    if (attempt.capabilities.operator_questions !== "v1") {
      attempt.lobby = withoutQuestions(attempt.lobby);
    }
    if (attempt.capabilities.action_marker !== "v1") {
      attempt.lobby = withoutTasks(attempt.lobby);
      attempt.lobby = withoutSessionList(attempt.lobby);
      if (attempt.lobby.deliveryPolicies.size > 0)
        attempt.lobby = { ...attempt.lobby, deliveryPolicies: new Map() };
    }
    const { lobby, reads } = hasSheets(attempt.capabilities)
      ? askSheets(attempt.lobby, randomUUID)
      : // Without sheets nothing of them is kept, also what came before the join.
        { lobby: withoutSheets(attempt.lobby), reads: [] };
    attempt.lobby = lobby;
    this.#publish({ ...change, lobby }, live);
    for (const read of reads) void this.#readSheet(attempt, read);
  }

  /** Reading changes nothing on the server, so no failure makes a new connection. */
  async #readSheet(attempt: Attempt, read: SheetRead): Promise<void> {
    const outcome = await this.request("read_state_sheet", read);
    if (outcome.kind === "done" || this.#attempt !== attempt) return;
    const lobby = sheetNotTaken(attempt.lobby, read, outcome.kind === "refused");
    if (lobby === attempt.lobby) return;
    attempt.lobby = lobby;
    this.#publish({ lobby });
  }

  #fail(attempt: Attempt): void {
    const { liveSince } = attempt;
    if (liveSince !== null && Date.now() - liveSince >= STABLE_MS) this.#failures = 0;
    this.#drop();
    const delay = retryDelay(this.#failures++, this.#options.random);
    this.#retry = setTimeout(() => this.#connect(), delay);
    this.#publish({ phase: "waiting" });
  }

  /** Gives up the current attempt. Its later events are ignored. */
  #drop(): void {
    clearTimeout(this.#retry);
    const attempt = this.#attempt;
    this.#attempt = null;
    if (attempt === null) return;
    clearTimeout(attempt.timer);
    attempt.abort.abort();
    for (const settle of attempt.pending) settle();
    attempt.transport?.close();
    // Drop private data: the server can end the connection on role loss without saying so.
    attempt.lobby = withoutTasks(withoutSessionList(withoutSheets(attempt.lobby)));
    if (attempt.liveSince !== null) {
      // The rest of the state stays on the page with its age.
      this.#view = { ...this.#view, lobby: attempt.lobby, staleSince: Date.now() };
    }
  }

  #publish(change: Partial<ConnectionView>, live?: Envelope): void {
    this.#view = { ...this.#view, ...change };
    this.#options.onChange(this.#view, live);
  }
}

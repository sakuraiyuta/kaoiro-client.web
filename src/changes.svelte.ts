import { SvelteMap, SvelteSet } from "svelte/reactivity";
import type { ConnectionView, Outcome } from "./protocol/connection";
import { isResetting } from "./protocol/lobby";
import { revisionOf } from "./protocol/parse";
import type { Json, ResetRun } from "./protocol/types";

/** What the person is told after a change, until they close the note. */
export type Note =
  | { kind: "matter"; roomId: string; tried: string | null }
  | { kind: "lead"; desk: string; choice: string | null }
  | { kind: "room" }
  | { kind: "membership"; agentId: string | null }
  | { kind: "setting"; agentId: string; setting: "model" | "effort" | "session" | "permission" }
  /** A session reset that was accepted and whose result did not arrive. */
  | { kind: "reset"; agentId: string }
  | { kind: "delivery"; agentId: string }
  | { kind: "name"; agentId: string; tried: string }
  /** One that did not happen, or null as the reason if that is not known. */
  | { kind: "deletion"; agentId: string; name: string; reason: string | null }
  | { kind: "deleted"; agentId: string; name: string }
  | { kind: "moved"; agentId: string | null; closed: number; members: number };

/** An agent whose deletion the person is asked about, by the name that is shown for it. */
export interface Doomed {
  agentId: string;
  name: string;
  /** The connection on which the server named it before any list did; see `deletable`. */
  toldOn: number | null;
}

/** The note with the numbers that the server reports after a move or a deletion. */
export function movedNote(agentId: string | null, reply: Json): Note {
  const count = (value: unknown) => (typeof value === "number" ? value : 0);
  return {
    kind: "moved",
    agentId,
    closed: count(reply.closed_count),
    members: count(reply.member_count),
  };
}

/** A session reset that this person asked for. */
export interface OwnReset {
  mode: string;
  /** After "accepted" comes "ended" as soon as a run that may be this one ended. */
  state: "sending" | "accepted" | "refused" | "ended";
  /** Why it was refused. */
  reason: string | null;
}

type Change = (event: string, payload: Json) => Promise<Outcome>;

/** The changes to teams and agents of one login, and the notes about them. */
export class Changes {
  notes = $state.raw<readonly Note[]>([]);
  /** The deletion that is being asked about. */
  doomed = $state.raw<Doomed | null>(null);
  /** The desk whose reset is open, or null for all. There is one at a time, however asked for. */
  deskReset = $state.raw<{ roomId: string | null } | null>(null);
  earlierLogs = $state.raw<{
    agentId: string;
    name: string;
    session: string;
    result?: "sending" | Outcome;
  } | null>(null);
  /** The last own reset of each agent. */
  readonly resets = new SvelteMap<string, OwnReset>();
  /**
   * How the last run of each agent that ended while this person was connected ended,
   * whoever asked for it. A new connection knows no earlier runs.
   */
  readonly lastEnds = new SvelteMap<string, { id: string; failure: string | null }>();
  /** Runs that cannot be the own reset: they began before it was asked for or were over. */
  #earlier = new Map<string, ReadonlySet<string>>();
  /** What waits for its reply for which agent, whatever form it was sent from. */
  readonly #waiting = new SvelteSet<string>();
  #permissions = new SvelteMap<
    string,
    {
      generation: number;
      session: string | null;
      revision: number | null;
    }
  >();
  /** Deletions that wait for their reply. */
  readonly #deleting = new SvelteSet<string>();
  /** Agents that the server does not know, as long as this connection lasts. */
  readonly #unknown = new SvelteSet<string>();
  /** Agents that are known to be deleted. An id is never given again. */
  #gone = new Set<string>();
  #change: Change;
  #link: () => Pick<ConnectionView, "phase" | "lobby">;
  #ended = false;

  /** `change` sends once, and reads everything again if the outcome is not known. */
  constructor(change: Change, link: () => Pick<ConnectionView, "phase" | "lobby">) {
    this.#change = change;
    this.#link = link;
  }

  /** Sends a request that changes something, once, and keeps a note without an answer. */
  async send(event: string, payload: Json, note?: Note): Promise<Outcome> {
    const outcome = await this.#change(event, payload);
    if (outcome.kind === "unconfirmed" && note) this.add(note);
    return outcome;
  }

  isWaiting(what: "name" | "permission", agentId: string): boolean {
    return this.#waiting.has(`${what} ${agentId}`);
  }

  /**
   * Like `send`. Nothing is sent, and the result is null, while an earlier one of this kind
   * waits and once the agent is gone.
   */
  once(
    what: "name" | "permission",
    event: string,
    payload: Json & { agent_id: string },
    note: Note,
  ): Promise<Outcome> | null {
    const { agent_id: agentId } = payload;
    if (this.isWaiting(what, agentId) || this.#isGone(agentId)) return null;
    this.#waiting.add(`${what} ${agentId}`);
    return this.send(event, payload, note).finally(() =>
      this.#waiting.delete(`${what} ${agentId}`),
    );
  }

  #session(agentId: string) {
    return this.#link().lobby?.sessions.get(agentId) ?? null;
  }

  permissionRevision(agentId: string, generation: number): number | null {
    const record = this.#permissions.get(agentId);
    return record?.generation === generation && record.session === this.#session(agentId)
      ? record.revision
      : null;
  }

  async permission(agentId: string, patch: Json, generation: () => number) {
    const before = generation();
    const session = this.#session(agentId);
    const saved = this.#permissions.get(agentId);
    const record =
      saved?.generation === before && saved.session === session
        ? saved
        : { generation: before, session, revision: null };
    const mode = typeof patch.mode === "string";
    const sent = this.once(
      "permission",
      mode ? "set_permission_mode" : "set_permission",
      { ...patch, agent_id: agentId },
      { kind: "setting", agentId, setting: "permission" },
    );
    if (sent === null) return null;
    this.#permissions.set(agentId, record);
    const outcome = await sent;
    const revision = !mode && outcome.kind === "done" ? revisionOf(outcome.reply.revision) : null;
    if (
      revision !== null &&
      revision > (record.revision ?? -1) &&
      this.#permissions.get(agentId) === record &&
      generation() === before &&
      this.#link().phase === "live" &&
      this.#session(agentId) === session
    ) {
      this.#permissions.set(agentId, { ...record, revision });
    }
    return outcome;
  }

  rename(agentId: string, tried: string): Promise<Outcome> | null {
    const body = { agent_id: agentId, display_name: tried };
    return this.once("name", "rename_agent", body, { kind: "name", agentId, tried });
  }

  canDelete(agentId: string): boolean {
    const isOpen = this.#deleting.has(agentId) || this.#unknown.has(agentId);
    return this.#link().phase === "live" && !isOpen;
  }

  sessionToKeep(agentId: string): string | null {
    const { phase, lobby } = this.#link();
    const session = lobby?.agents.get(agentId)?.sessionId;
    return phase === "live" &&
      lobby?.historyReceived &&
      session &&
      lobby.sessions.get(agentId) === session &&
      !lobby.deleted.has(agentId) &&
      !isResetting(lobby, agentId) &&
      !lobby.replays.has(agentId) &&
      !this.#isPending(agentId) &&
      !this.#deleting.has(agentId)
      ? session
      : null;
  }

  askToClearLogs(agentId: string, name: string): void {
    const session = this.sessionToKeep(agentId);
    if (session && !this.earlierLogs && !this.#ended) this.earlierLogs = { agentId, name, session };
  }

  async clearEarlierLogs(): Promise<void> {
    const asked = this.earlierLogs;
    if (!asked || asked.result || this.sessionToKeep(asked.agentId) !== asked.session) return;
    const sending = { ...asked, result: "sending" } as const;
    this.earlierLogs = sending;
    const result = await this.send("clear_history", { agent_id: asked.agentId });
    if (this.earlierLogs === sending) this.earlierLogs = { ...asked, result };
  }

  askToReset(roomId: string | null): void {
    if (!this.#ended) this.deskReset ??= { roomId };
  }

  closeReset(): void {
    this.deskReset = null;
  }

  askToDelete(doomed: Doomed | null): void {
    if (doomed !== null) this.#forget(doomed.agentId);
    this.doomed = doomed;
  }

  /** The agent is another one than the person was asked about. Nothing was sent. */
  dropDeletion(): void {
    if (this.doomed === null) return;
    const { agentId, name } = this.doomed;
    this.doomed = null;
    if (this.#isGone(agentId)) this.deleted(agentId, name);
    else this.add({ kind: "deletion", agentId, name, reason: "changed" });
  }

  #forget(agentId: string): void {
    const isOld = (note: Note) => note.kind === "deletion" && note.agentId === agentId;
    this.notes = this.notes.filter((note) => !isOld(note));
  }

  /** Deletes an agent for good. The note keeps the name, which goes with it. */
  async delete(agentId: string, name: string): Promise<void> {
    if (!this.canDelete(agentId)) return;
    this.doomed = null;
    this.#forget(agentId);
    this.#deleting.add(agentId);
    const outcome = await this.#change("delete_agent", { agent_id: agentId });
    this.#deleting.delete(agentId);
    // Whoever deleted it: that is the last word, also if the own reply says something else.
    if (outcome.kind === "done" || this.#isGone(agentId)) return this.deleted(agentId, name);
    const reason = outcome.kind === "refused" ? outcome.reason : null;
    if (reason === "unknown_agent") this.#unknown.add(agentId);
    this.add({ kind: "deletion", agentId, name, reason });
  }

  /** The person was looking at this agent, or asked for its deletion. */
  deleted(agentId: string, name: string): void {
    this.#gone.add(agentId);
    this.#settle();
    const isTold = this.notes.some((note) => note.kind === "deleted" && note.agentId === agentId);
    if (!isTold) this.add({ kind: "deleted", agentId, name });
  }

  #isGone(agentId: string): boolean {
    return this.#gone.has(agentId);
  }

  /** Nothing is said about a change of an agent that is gone. */
  #settle(): void {
    if (!this.notes.some((note) => this.#isVoid(note))) return;
    this.notes = this.notes.flatMap((note): Note[] => {
      if (!this.#isVoid(note)) return [note];
      return note.kind === "deletion"
        ? [{ kind: "deleted", agentId: note.agentId, name: note.name }]
        : [];
    });
  }

  #isVoid(note: Note): boolean {
    const isAbout = "agentId" in note && note.agentId !== null && this.#isGone(note.agentId);
    return isAbout && note.kind !== "deleted";
  }

  /**
   * Asks for a new session. The reply says only that it was accepted. Null if nothing was
   * sent, because an earlier one is not over.
   */
  async reset(agentId: string, mode: string): Promise<Outcome | null> {
    if (this.#isPending(agentId)) return null;
    const before = this.#runs(agentId).map(({ id }) => id);
    const own = { mode, reason: null };
    this.resets.set(agentId, { ...own, state: "sending" });
    const body = { agent_id: agentId, mode };
    const note = { kind: "setting", agentId, setting: "session" } as const;
    const outcome = await this.send("session_reset", body, note);
    if (this.#ended) return outcome;
    if (outcome.kind === "unconfirmed") this.resets.delete(agentId);
    else if (outcome.kind === "refused") {
      this.resets.set(agentId, { ...own, state: "refused", reason: outcome.reason });
    } else {
      const over = this.#runs(agentId).filter(({ end }) => end !== null);
      this.#earlier.set(agentId, new Set([...before, ...over.map(({ id }) => id)]));
      this.resets.set(agentId, { ...own, state: "accepted" });
      this.observe();
    }
    return outcome;
  }

  /**
   * Follows the accepted resets. Called whenever the connection or its state changed. The
   * server names no request when it accepts, so a run is never said to be the own one.
   * One that may be it and ended is enough not to call the result lost.
   */
  observe(): void {
    const { phase, lobby } = this.#link();
    const live = phase === "live";
    const asked = this.earlierLogs;
    if (asked && !asked.result && this.sessionToKeep(asked.agentId) !== asked.session)
      this.earlierLogs = null;
    for (const agentId of lobby?.deleted ?? []) this.#gone.add(agentId);
    this.#settle();
    if (!live) this.#unknown.clear();
    for (const [id, record] of this.#permissions) {
      if (!live || record.session !== this.#session(id) || this.#isGone(id))
        this.#permissions.delete(id);
    }
    for (const [agentId, runs] of lobby?.resetRuns ?? []) {
      const last = runs.findLast(({ end }) => end !== null);
      if (last?.end == null || this.lastEnds.get(agentId)?.id === last.id) continue;
      this.lastEnds.set(agentId, { id: last.id, failure: last.end.failure });
    }
    for (const [agentId, own] of [...this.resets]) {
      if (own.state !== "accepted") continue;
      const ended = this.#runs(agentId).some(
        ({ id, origin, mode, end }) =>
          !this.#earlier.get(agentId)?.has(id) &&
          origin === "operator" &&
          mode === own.mode &&
          end !== null,
      );
      if (ended) this.resets.set(agentId, { ...own, state: "ended" });
      else if (!live) {
        this.resets.delete(agentId);
        this.add({ kind: "reset", agentId });
      }
    }
  }

  /** The person saw how the reset ended. One without an end stays. */
  forgetReset(agentId: string): void {
    if (!this.#isPending(agentId)) this.resets.delete(agentId);
  }

  add(note: Note): void {
    if (!this.#ended && !this.#isVoid(note)) this.notes = [...this.notes, note];
  }

  dismiss(note: Note): void {
    this.notes = this.notes.filter((other) => other !== note);
  }

  end(): void {
    this.#ended = true;
    this.notes = [];
    this.doomed = null;
    this.deskReset = null;
    this.earlierLogs = null;
    this.resets.clear();
    this.lastEnds.clear();
    this.#permissions.clear();
  }

  #isPending(agentId: string): boolean {
    const state = this.resets.get(agentId)?.state;
    return state === "sending" || state === "accepted";
  }

  #runs(agentId: string): readonly ResetRun[] {
    return this.#link().lobby?.resetRuns.get(agentId) ?? [];
  }
}

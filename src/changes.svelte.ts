import { SvelteMap, SvelteSet } from "svelte/reactivity";
import type { ConnectionView, Outcome } from "./protocol/connection";
import type { Json, ResetRun } from "./protocol/types";

/** What the person is told after a change, until they close the note. */
export type Note =
  | { kind: "matter"; roomId: string; tried: string | null }
  | { kind: "room" }
  | { kind: "membership"; agentId: string | null }
  | { kind: "setting"; agentId: string; setting: "model" | "effort" | "session" }
  /** A session reset that was accepted and whose result did not arrive. */
  | { kind: "reset"; agentId: string }
  | { kind: "moved"; agentId: string | null; closed: number; members: number };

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
  state: "sending" | "accepted" | "refused" | "done" | "failed";
  /** Why it was refused or failed. */
  reason: string | null;
  /** The run that it became, once its start arrived. */
  runId: string | null;
}

type Change = (event: string, payload: Json) => Promise<Outcome>;

/** The changes to teams and agents of one login, and the notes about them. */
export class Changes {
  notes = $state.raw<readonly Note[]>([]);
  /** The last own reset of each agent. */
  readonly resets = new SvelteMap<string, OwnReset>();
  readonly ownRuns = new SvelteSet<string>();
  /** Runs that were there before the server accepted the own reset. */
  #earlier = new Map<string, ReadonlySet<string>>();
  #change: Change;
  #link: () => Pick<ConnectionView, "phase" | "lobby">;
  #ended = false;

  /** `change` sends once, and reads everything again if the outcome is not known. */
  constructor(change: Change, link: () => Pick<ConnectionView, "phase" | "lobby">) {
    this.#change = change;
    this.#link = link;
  }

  /** Sends a request that changes something, once, and keeps a note without an answer. */
  async send(event: string, payload: Json, note: Note): Promise<Outcome> {
    const outcome = await this.#change(event, payload);
    if (outcome.kind === "unconfirmed") this.add(note);
    return outcome;
  }

  /** Asks for a new session. The reply says only that it was accepted. */
  async reset(agentId: string, mode: string): Promise<void> {
    if (this.#isPending(agentId)) return;
    const before = this.#runs(agentId).map(({ id }) => id);
    const own = { mode, reason: null, runId: null };
    this.resets.set(agentId, { ...own, state: "sending" });
    const body = { agent_id: agentId, mode };
    const note = { kind: "setting", agentId, setting: "session" } as const;
    const outcome = await this.send("session_reset", body, note);
    if (this.#ended) return;
    if (outcome.kind === "unconfirmed") this.resets.delete(agentId);
    else if (outcome.kind === "refused") {
      this.resets.set(agentId, { ...own, state: "refused", reason: outcome.reason });
    } else {
      // The server runs one reset of an agent at a time and accepted this one, so a run
      // that is over by now is not it, and the next one that a person started is.
      const over = this.#runs(agentId).filter(({ end }) => end !== null);
      this.#earlier.set(agentId, new Set([...before, ...over.map(({ id }) => id)]));
      this.resets.set(agentId, { ...own, state: "accepted" });
      this.observe();
    }
  }

  /** Follows the accepted resets. Called whenever the connection or its state changed. */
  observe(): void {
    const live = this.#link().phase === "live";
    for (const [agentId, own] of [...this.resets]) {
      if (own.state !== "accepted") continue;
      const run = this.#runs(agentId).find(({ id, origin, mode }) =>
        own.runId === null
          ? !this.#earlier.get(agentId)?.has(id) && origin === "operator" && mode === own.mode
          : id === own.runId,
      );
      if (!live || (run === undefined && own.runId !== null)) {
        // What comes later on another connection cannot be told from the reset of someone else.
        this.resets.delete(agentId);
        this.add({ kind: "reset", agentId });
        continue;
      }
      if (run === undefined) continue;
      this.ownRuns.add(run.id);
      if (run.end !== null) {
        const { failure } = run.end;
        const state = failure === null ? "done" : "failed";
        this.resets.set(agentId, { ...own, runId: run.id, state, reason: failure });
      } else if (own.runId === null) {
        this.resets.set(agentId, { ...own, runId: run.id });
      }
    }
  }

  /** The person saw how the reset ended. One without an end stays. */
  forgetReset(agentId: string): void {
    if (!this.#isPending(agentId)) this.resets.delete(agentId);
  }

  add(note: Note): void {
    if (!this.#ended) this.notes = [...this.notes, note];
  }

  dismiss(note: Note): void {
    this.notes = this.notes.filter((other) => other !== note);
  }

  end(): void {
    this.#ended = true;
    this.notes = [];
    this.resets.clear();
    this.ownRuns.clear();
  }

  #isPending(agentId: string): boolean {
    const state = this.resets.get(agentId)?.state;
    return state === "sending" || state === "accepted";
  }

  #runs(agentId: string): readonly ResetRun[] {
    return this.#link().lobby?.resetRuns.get(agentId) ?? [];
  }
}

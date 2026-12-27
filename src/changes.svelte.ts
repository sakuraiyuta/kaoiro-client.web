import type { Outcome } from "./protocol/connection";
import type { Json } from "./protocol/types";

/** What the person is told after a change, until they close the note. */
export type Note =
  | { kind: "matter"; roomId: string; tried: string | null }
  | { kind: "room" }
  | { kind: "membership"; agentId: string | null }
  | { kind: "setting"; agentId: string; setting: "model" | "effort" | "session" }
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

/** The changes to teams and agents of one login, and the notes about them. */
export class Changes {
  notes = $state.raw<readonly Note[]>([]);
  #request: (event: string, payload: Json) => Promise<Outcome>;
  #reconnect: () => void;
  #ended = false;

  constructor(request: (event: string, payload: Json) => Promise<Outcome>, reconnect: () => void) {
    this.#request = request;
    this.#reconnect = reconnect;
  }

  /**
   * Sends a request that changes something, once. Without an answer the client
   * connects again to read what the server has, and keeps a note.
   */
  async send(event: string, payload: Json, note: Note): Promise<Outcome> {
    const outcome = await this.#request(event, payload);
    if (outcome.kind === "unconfirmed" && !this.#ended) {
      this.add(note);
      this.#reconnect();
    }
    return outcome;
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
  }
}

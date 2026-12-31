import { untrack } from "svelte";
import { SvelteMap } from "svelte/reactivity";
import type { Channel, ConnectionView } from "./protocol/connection";
import { randomUUID } from "./protocol/uuid";

/** The host gives up earlier, so its own reason comes first. */
export const READ_TIMEOUT_MS = 45_000;

/** An engine at a host. */
export interface Place {
  host: string;
  engine: string;
}

interface Read {
  /** The request that waits, with the connection on which its result counts. */
  waiting: { id: string; channel: Channel; timer: ReturnType<typeof setTimeout> } | null;
  /** Why the last one failed. */
  failure: string | null;
}

export interface ReadPorts {
  readonly link: Pick<ConnectionView, "phase" | "lobby">;
  /** Counts the connections that went live. */
  readonly generation: number;
  readonly operator: boolean;
  channel(): Channel | null;
}

/**
 * Asks hosts to read the models of their engines, for as long as one dialog is open. The models
 * arrive in the list of the hosts; no choice depends on what is known here. See "The models of an
 * engine" in docs/specs/starting-agents.md.
 */
export class ModelReads {
  readonly #reads = new SvelteMap<string, Read>();
  /** What was asked for without the person on the connection `#on`. */
  readonly #asked = new Set<string>();
  #on = 0;
  #ports: ReadPorts;

  constructor(ports: ReadPorts) {
    this.#ports = ports;
  }

  waits(at: Place): boolean {
    return this.#reads.get(keyOf(at))?.waiting != null;
  }

  failure(at: Place): string | null {
    return this.#reads.get(keyOf(at))?.failure ?? null;
  }

  canAsk(at: Place): boolean {
    return this.#ports.link.phase === "live" && this.#ports.operator && !this.waits(at);
  }

  /** Follows the connection, and asks once on each for the places that are chosen now. */
  observe(places: readonly Place[]): void {
    const { link, generation, operator } = this.#ports;
    const result = link.lobby?.modelRead ?? null;
    untrack(() => {
      for (const [key, { waiting }] of this.#reads) {
        if (waiting === null) continue;
        if (!waiting.channel.current()) this.#finish(key, waiting.id, "not_connected");
        else if (result !== null) this.#finish(key, result.requestId, result.failure);
      }
      if (link.phase !== "live" || !operator) return;
      if (generation !== this.#on) this.#asked.clear();
      this.#on = generation;
      for (const at of places) {
        if (this.#asked.has(keyOf(at))) continue;
        this.#asked.add(keyOf(at));
        void this.ask(at, false);
      }
    });
  }

  async ask(at: Place, force: boolean): Promise<void> {
    const channel = this.#ports.channel();
    if (channel === null || !this.canAsk(at)) return;
    const key = keyOf(at);
    const id = randomUUID();
    const timer = setTimeout(() => this.#finish(key, id, "timeout"), READ_TIMEOUT_MS);
    this.#reads.set(key, { waiting: { id, channel, timer }, failure: null });
    const outcome = await channel.request("refresh_engine_catalog", {
      host_id: at.host,
      engine: at.engine,
      request_id: id,
      ...(force ? { force } : {}),
    });
    if (outcome.kind === "refused") this.#finish(key, id, outcome.reason);
    if (outcome.kind === "unconfirmed") {
      this.#finish(key, id, channel.current() ? "timeout" : "not_connected");
    }
  }

  #finish(key: string, id: string, failure: string | null): void {
    const waiting = this.#reads.get(key)?.waiting;
    if (waiting?.id !== id) return;
    clearTimeout(waiting.timer);
    this.#reads.set(key, { waiting: null, failure });
  }

  /** The dialog is gone. */
  end(): void {
    for (const { waiting } of this.#reads.values()) clearTimeout(waiting?.timer);
    this.#reads.clear();
  }
}

const keyOf = ({ host, engine }: Place) => JSON.stringify([host, engine]);

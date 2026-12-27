import { SvelteMap } from "svelte/reactivity";
import type { PersonaImages } from "./personas.svelte";
import type { Outcome } from "./protocol/connection";
import type { Json } from "./protocol/types";

export type SendState =
  { kind: "sending" | "passed_on" | "unconfirmed" } | { kind: "refused"; reason: string };

/** What one login works on: images and unsent text. Nothing of it outlives the login. */
export class Workspace {
  readonly images: PersonaImages;
  /** Unsent messages by agent. */
  readonly drafts = new SvelteMap<string, string>();
  /** How the last message to an agent went. */
  readonly sends = new SvelteMap<string, SendState>();
  #request: (event: string, payload: Json) => Promise<Outcome>;
  #isLive: () => boolean;
  #ended = false;

  constructor(
    images: PersonaImages,
    request: (event: string, payload: Json) => Promise<Outcome>,
    isLive: () => boolean,
  ) {
    this.images = images;
    this.#request = request;
    this.#isLive = isLive;
  }

  /** Whether sending now would send something: live, with a text, and none on its way. */
  canSend(agentId: string): boolean {
    const text = this.drafts.get(agentId)?.trim() ?? "";
    return this.#isLive() && text !== "" && this.sends.get(agentId)?.kind !== "sending";
  }

  /**
   * Sends the draft for an agent. The draft stays until the server passed it on, and
   * is never sent again by itself.
   */
  async send(agentId: string): Promise<void> {
    if (!this.canSend(agentId)) return;
    const text = this.drafts.get(agentId)!.trim();
    this.sends.set(agentId, { kind: "sending" });
    const outcome = await this.#request("instruction", { agent_id: agentId, text });
    if (this.#ended) return;
    if (outcome.kind === "refused") {
      this.sends.set(agentId, { kind: "refused", reason: outcome.reason });
    } else if (outcome.kind === "unconfirmed") {
      this.sends.set(agentId, { kind: "unconfirmed" });
    } else {
      this.sends.set(agentId, { kind: "passed_on" });
      // What the person typed meanwhile is a new message.
      if (this.drafts.get(agentId)?.trim() === text) this.drafts.delete(agentId);
    }
  }

  write(agentId: string, text: string): void {
    if (text === "") this.drafts.delete(agentId);
    else this.drafts.set(agentId, text);
    const kind = this.sends.get(agentId)?.kind;
    if (kind === "passed_on" || kind === "refused") this.sends.delete(agentId);
  }

  end(): void {
    this.#ended = true;
    this.images.release();
    this.drafts.clear();
    this.sends.clear();
  }
}

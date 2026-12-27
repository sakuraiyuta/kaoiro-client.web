import { SvelteMap, SvelteSet } from "svelte/reactivity";
import type { PersonaImages } from "./personas.svelte";
import type { ConnectionView, Outcome } from "./protocol/connection";
import { isResetting } from "./protocol/lobby";
import type { Json } from "./protocol/types";
import {
  canAllow,
  cardKey,
  cardStatus,
  requestKey,
  waitingKey,
  type AnswerDraft,
  type Card,
  type Waiting,
} from "./ui/waiting";

export type SendState =
  { kind: "sending" | "passed_on" | "unconfirmed" } | { kind: "refused"; reason: string };

/** How an answer went, and the content (`cardKey`) that was answered. */
export interface Reply {
  content: string;
  state: SendState;
}

type Mark = Waiting & { kind: "mark" };

/** A mark that was not cleared, or perhaps was. */
export interface MarkNote {
  mark: Mark;
  /** Why the server refused, or null if the outcome is not known. */
  refused: string | null;
}

type Request = (event: string, payload: Json) => Promise<Outcome>;

/** What one login works on: images and unsent text. Nothing of it outlives the login. */
export class Workspace {
  readonly images: PersonaImages;
  /** Unsent messages by agent. */
  readonly drafts = new SvelteMap<string, string>();
  /** How the last message to an agent went. */
  readonly sends = new SvelteMap<string, SendState>();
  /** The open card. It keeps the request that it was opened for. */
  card = $state.raw<Card | null>(null);
  /** Unsent answers to questions by card. */
  readonly answers = new SvelteMap<string, AnswerDraft>();
  /** Unsent words about a permission by card. */
  readonly remarks = new SvelteMap<string, string>();
  /** The last answer to each request, by `requestKey`. */
  readonly replies = new SvelteMap<string, Reply>();
  /** Errors the person has looked at. */
  readonly seenErrors = new SvelteSet<string>();
  /** Marks whose removal is on its way or was accepted. No mark gets an old id again. */
  readonly clearing = new SvelteSet<string>();
  /** Told to the person until they close it, also when the mark is gone. */
  readonly markNotes = new SvelteMap<string, MarkNote>();
  #request: Request;
  #link: () => Pick<ConnectionView, "phase" | "lobby">;
  #change: Request;
  #ended = false;

  /** `change` is a request that reads everything again if its outcome is not known. */
  constructor(
    images: PersonaImages,
    request: Request,
    link: () => Pick<ConnectionView, "phase" | "lobby">,
    change: Request,
  ) {
    this.images = images;
    this.#request = request;
    this.#link = link;
    this.#change = change;
  }

  get #live(): boolean {
    return this.#link().phase === "live";
  }

  /**
   * Whether sending now would send something: live, with a text, none on its way, and an
   * agent whose session is not being reset.
   */
  canSend(agentId: string): boolean {
    const text = this.drafts.get(agentId)?.trim() ?? "";
    const busy = this.sends.get(agentId)?.kind === "sending";
    return this.#live && text !== "" && !busy && !isResetting(this.#link().lobby, agentId);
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
    this.sends.set(agentId, stateOf(outcome));
    // What the person typed meanwhile is a new message.
    if (outcome.kind === "done" && this.drafts.get(agentId)?.trim() === text) {
      this.drafts.delete(agentId);
    }
  }

  write(agentId: string, text: string): void {
    if (text === "") this.drafts.delete(agentId);
    else this.drafts.set(agentId, text);
    const kind = this.sends.get(agentId)?.kind;
    if (kind === "passed_on" || kind === "refused") this.sends.delete(agentId);
  }

  /** Answers a question; null declines to answer. */
  answer(card: Card, answers: Record<string, string> | null): Promise<void> {
    return this.#reply(card, "question_response", {
      answers: answers ?? {},
      ...(answers === null ? { cancelled: true } : {}),
    });
  }

  async decide(card: Card, allow: boolean): Promise<void> {
    if (allow && !canAllow(card)) return;
    const message = this.remarks.get(cardKey(card))?.trim() ?? "";
    await this.#reply(card, "permission_decision", {
      allow,
      ...(message === "" ? {} : { message }),
    });
  }

  /**
   * Sends one answer to exactly the request of the card. It is not sent if the agent
   * no longer waits for it, or if an answer is on its way or was passed on, also one to
   * another content of the same request.
   */
  async #reply(card: Card, event: string, payload: Json): Promise<void> {
    const key = requestKey(card);
    const content = cardKey(card);
    const kind = this.replies.get(key)?.state.kind;
    if (kind === "sending" || kind === "passed_on") return;
    if (!this.#live || cardStatus(this.#link().lobby, card) !== "waiting") return;
    this.replies.set(key, { content, state: { kind: "sending" } });
    const { agentId, requestId } = card;
    const outcome = await this.#request(event, {
      agent_id: agentId,
      request_id: requestId,
      ...payload,
    });
    if (!this.#ended) this.replies.set(key, { content, state: stateOf(outcome) });
  }

  /** Not while a removal is on its way, and not before the person closed the note on one. */
  canClear(mark: Mark): boolean {
    const key = waitingKey(mark);
    return this.#live && !this.clearing.has(key) && !this.markNotes.has(key);
  }

  /** Asks to clear a mark. Only the server takes it off the list. */
  async clearMark(mark: Mark): Promise<void> {
    const key = waitingKey(mark);
    if (!this.canClear(mark)) return;
    this.clearing.add(key);
    const { agentId, id } = mark;
    const outcome = await this.#change("clear_action_marker", { agent_id: agentId, id });
    if (this.#ended || outcome.kind === "done") return;
    this.clearing.delete(key);
    this.markNotes.set(key, { mark, refused: outcome.kind === "refused" ? outcome.reason : null });
  }

  end(): void {
    this.#ended = true;
    this.images.release();
    this.card = null;
    const { drafts, sends, answers, remarks, replies, seenErrors, clearing, markNotes } = this;
    const all = [drafts, sends, answers, remarks, replies, seenErrors, clearing, markNotes];
    for (const held of all) held.clear();
  }
}

function stateOf(outcome: Outcome): SendState {
  if (outcome.kind === "refused") return { kind: "refused", reason: outcome.reason };
  return { kind: outcome.kind === "done" ? "passed_on" : "unconfirmed" };
}

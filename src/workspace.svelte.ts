import { SvelteMap, SvelteSet } from "svelte/reactivity";
import { Attachments, type Why } from "./attachments.svelte";
import type { PersonaImages } from "./personas.svelte";
import type { Channel, ConnectionView, Outcome } from "./protocol/connection";
import { isResetting } from "./protocol/lobby";
import { sheetOf } from "./protocol/sheets";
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
import { mayBeConnected } from "./ui/desks";

/** `files` is the number of files of a message that was passed on, if it had some. */
export type SendState =
  | { kind: "sending" | "unconfirmed" }
  | { kind: "passed_on"; files?: number }
  | { kind: "refused"; reason: string }
  | { kind: "uploading"; file: number; of: number; sent: number; total: number }
  | { kind: "not_sent" | "not_taken"; why: Why }
  /** A command that starts a session; `files` if it is because of them. */
  | { kind: "no_reset"; command: string; files: boolean };

/** How an answer went, and the content (`cardKey`) that was answered. */
export interface Reply {
  content: string;
  state: SendState;
  unconfirmedRemember?: true;
  /** What was sent was a refusal to answer the question. */
  declined?: true;
}

type Mark = Waiting & { kind: "mark" };

/** A mark that was not cleared, or perhaps was. */
export interface MarkNote {
  mark: Mark;
  /** Why the server refused, or null if the outcome is not known. */
  refused: string | null;
}

type ReportReply = { room: string; original: string; line: string; warned?: string };
type Request = (event: string, payload: Json) => Promise<Outcome>;

/** What one login works on: images and unsent text. Nothing of it outlives the login. */
export class Workspace {
  readonly images: PersonaImages;
  /** The files of the next messages. */
  readonly attachments: Attachments;
  /** Agents that are known to be deleted. An id is never given again. */
  readonly gone = new Set<string>();
  /** Unsent messages by agent. */
  readonly drafts = new SvelteMap<string, string>();
  /** What became of an attempt to send to an agent. */
  readonly sends = new SvelteMap<string, SendState>();
  #reportReplies = new SvelteMap<string, ReportReply>();
  reportFocus: string | null = null;
  permissionFocus = $state<string | null>(null);
  personaDetails = $state.raw<{ id: string; name: string } | null>(null);
  /** The agent whose earlier status lines are open. It outlasts the role, not the login. */
  historyOf = $state<string | null>(null);
  eventsFor = $state.raw<{ agentId?: string } | null>(null);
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

  /**
   * `change` is a request that reads everything again if its outcome is not known. `open`
   * gives the connection for the requests of an upload.
   */
  constructor(
    images: PersonaImages,
    request: Request,
    link: () => Pick<ConnectionView, "phase" | "lobby">,
    change: Request,
    open: () => Channel | null = () => null,
  ) {
    this.images = images;
    this.attachments = new Attachments(link, open, this.drafts, this.sends, this.gone);
    this.#request = request;
    this.#link = link;
    this.#change = change;
  }

  get #live(): boolean {
    return this.#link().phase === "live";
  }

  /**
   * Whether sending now would send something: live, with a text or files that the agent
   * takes, none on its way, and an agent that may be connected and is not being reset.
   */
  canSend(agentId: string): boolean {
    const text = this.drafts.get(agentId)?.trim() ?? "";
    const files = this.attachments.trays.get(agentId);
    const kind = this.sends.get(agentId)?.kind;
    const busy = kind === "sending" || kind === "uploading";
    const lobby = this.#link().lobby;
    const something = files === undefined ? text !== "" : this.attachments.allowed(agentId, files);
    const away = lobby !== null && !mayBeConnected(lobby, agentId);
    return this.#live && !away && something && !busy && !isResetting(lobby, agentId);
  }

  /**
   * Sends the draft for an agent. The draft stays until the server passed it on, and
   * is never sent again by itself.
   */
  async send(agentId: string): Promise<void> {
    if (!this.canSend(agentId)) return;
    const draft = this.drafts.get(agentId) ?? "";
    const reply = this.#reportReplies.get(agentId);
    const lobby = this.#link().lobby;
    const sheet = reply && lobby ? sheetOf(lobby, reply.room) : null;
    if (reply && sheet?.kind === "ready" && draft.split("\n", 1)[0] === reply.line) {
      const revision = sheet.rows.find((row) => row.agentId === agentId)?.revision;
      const observed = JSON.stringify([sheet.target, revision]);
      if (reply.original !== observed && reply.warned !== observed) {
        this.#reportReplies.set(agentId, { ...reply, warned: observed });
        return;
      }
    }
    if (reply?.warned) this.#reportReplies.set(agentId, { ...reply, warned: undefined });
    if (this.attachments.trays.has(agentId)) {
      return this.attachments.send(agentId).then(() => {
        if (!this.drafts.has(agentId)) this.#reportReplies.delete(agentId);
      });
    }
    const text = draft.trim();
    this.sends.set(agentId, { kind: "sending" });
    const outcome = await this.#request("instruction", { agent_id: agentId, text });
    if (this.#ended || this.gone.has(agentId)) return;
    this.sends.set(agentId, stateOf(outcome));
    if (outcome.kind === "done") this.#sent(agentId, draft);
  }

  /** What the person typed meanwhile is a new message, blanks included. */
  #sent(agentId: string, draft: string): void {
    if (this.drafts.get(agentId) !== draft) return;
    this.drafts.delete(agentId);
    this.#reportReplies.delete(agentId);
  }

  /** A draft that was a command for a new session. An unknown outcome has a note of its own. */
  didReset(agentId: string, draft: string, outcome: Outcome): void {
    if (this.#ended || this.gone.has(agentId)) return;
    if (outcome.kind === "done") this.#sent(agentId, draft);
    else if (outcome.kind === "refused") this.sends.set(agentId, stateOf(outcome));
  }

  replyToReport(id: string, room: string, target: string, revision: number, line: string): void {
    let draft = this.drafts.get(id) ?? "";
    const previous = this.#reportReplies.get(id)?.line;
    if (previous && draft.split("\n", 1)[0] === previous) draft = draft.slice(previous.length + 1);
    this.write(id, `${line}\n${draft}`);
    this.#reportReplies.set(id, { room, original: JSON.stringify([target, revision]), line });
  }

  reportWarning(agentId: string): boolean {
    return this.#reportReplies.get(agentId)?.warned !== undefined;
  }

  write(agentId: string, text: string): void {
    if (this.gone.has(agentId)) return;
    const reference = this.#reportReplies.get(agentId)?.line;
    if (reference && text.split("\n", 1)[0] !== reference) this.#reportReplies.delete(agentId);
    if (text === "") this.drafts.delete(agentId);
    else this.drafts.set(agentId, text);
    const kind = this.sends.get(agentId)?.kind;
    if (kind !== "sending" && kind !== "unconfirmed" && kind !== "uploading") {
      this.sends.delete(agentId);
    }
  }

  /** Looks at the state after each change of it. */
  observe(): void {
    for (const agentId of this.#link().lobby?.deleted ?? []) this.#forget(agentId);
    this.attachments.observe();
  }

  /** Everything of the input of a deleted agent ends. */
  #forget(agentId: string): void {
    this.gone.add(agentId);
    this.#reportReplies.delete(agentId);
    this.attachments.forget(agentId);
    this.drafts.delete(agentId);
    this.sends.delete(agentId);
  }

  /** Answers a question; null declines to answer. */
  answer(card: Card, answers: Record<string, string> | null): Promise<void> {
    return this.#reply(card, "question_response", {
      answers: answers ?? {},
      ...(answers === null ? { cancelled: true } : {}),
    });
  }

  /** `stated`: the person said that they allow this request without having seen it. */
  async decide(card: Card, allow: boolean, remember = false, stated = false): Promise<void> {
    if (card.kind !== "permission" || (allow && !canAllow(card, stated))) return;
    const offer = allow && remember ? card.remember : undefined;
    if (allow && remember && !offer) return;
    const message = this.remarks.get(cardKey(card))?.trim() ?? "";
    await this.#reply(card, "permission_decision", {
      allow,
      ...(offer ? { remember: offer.id } : {}),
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
    const previous = this.replies.get(key);
    const kind = previous?.state.kind;
    const notice = {
      ...(previous?.unconfirmedRemember ? { unconfirmedRemember: true as const } : {}),
      ...(payload.cancelled ? { declined: true as const } : {}),
    };
    if (kind === "sending" || kind === "passed_on") return;
    if (!this.#live || cardStatus(this.#link().lobby, card) !== "waiting") return;
    this.replies.set(key, { content, state: { kind: "sending" }, ...notice });
    const { agentId, requestId } = card;
    const outcome = await this.#request(event, {
      agent_id: agentId,
      request_id: requestId,
      ...payload,
    });
    if (this.#ended) return;
    this.replies.set(key, {
      content,
      state: stateOf(outcome),
      ...notice,
      ...(outcome.kind === "unconfirmed" && payload.remember ? { unconfirmedRemember: true } : {}),
    });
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

  /** The role was taken back. Drafts and chosen files stay in case it comes back. */
  revoke(): void {
    this.eventsFor = null;
    this.permissionFocus = null;
    this.attachments.revoke();
  }

  end(): void {
    this.#ended = true;
    this.attachments.end();
    this.images.release();
    this.card = null;
    const { drafts, sends, answers, remarks, replies, seenErrors, clearing, markNotes } = this;
    const all = [drafts, sends, answers, remarks, replies, seenErrors, clearing, markNotes];
    for (const held of [...all, this.#reportReplies]) held.clear();
  }
}

function stateOf(outcome: Outcome): SendState {
  if (outcome.kind === "refused") return { kind: "refused", reason: outcome.reason };
  return { kind: outcome.kind === "done" ? "passed_on" : "unconfirmed" };
}

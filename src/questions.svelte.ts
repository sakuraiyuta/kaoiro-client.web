import { SvelteMap } from "svelte/reactivity";
import type { Channel, ConnectionView, Outcome } from "./protocol/connection";
import { completeOrder } from "./protocol/parse";
import { askedBack, isGone } from "./protocol/questions";
import type { Json, OperatorQuestion, QuestionList } from "./protocol/types";

/** A list that has not caught up so long after an outcome is read again. */
export const CATCH_UP_MS = 5_000;
export const ASK_BACK_LIMIT = 3;

/** What the person has written on a question; see "What was written" in the spec. */
export interface Draft {
  /** The chosen option, from 1; 0 is none. */
  option: number;
  order: number[];
  comment: string;
  askText: string;
  /** The revision that it is about. */
  revision: number;
  /** The question was rewritten since. Said until the next choice, input or press. */
  rewritten: boolean;
}

/** What came of the last press; see the tables of "Sending" in the spec. */
export type Words =
  | "sent"
  | "final"
  | "rewritten"
  | "askedBack"
  | "gone"
  | "unknown"
  | "notSeen"
  | "limit"
  | "unsupported"
  | "noOrder"
  | "invalidAnswer"
  | "tooLarge"
  | { reason: string };

/** Refusals that say that the question was not as shown: held until the list has it. */
const BEHIND: Record<string, Words> = {
  question_final: "final",
  stale_revision: "rewritten",
  already_asked_back: "askedBack",
  unknown_question: "gone",
};

/** Other refusals that have words of their own. */
const NOT_TAKEN: Record<string, Words> = {
  order_unsupported: "noOrder",
  invalid_answer: "invalidAnswer",
  ask_back_limit: "limit",
  ask_back_unsupported: "unsupported",
  question_too_large: "tooLarge",
};

/** What of a question a press is about. A change of the delivery alone is none. */
interface Stamp {
  state: OperatorQuestion["state"];
  revision: number;
  exchanges: number;
}

const stampOf = ({ state, revision, exchanges }: OperatorQuestion): Stamp => ({
  state,
  revision,
  exchanges: exchanges.length,
});

const matches = (question: OperatorQuestion, stamp: Stamp): boolean =>
  question.state === stamp.state &&
  question.revision === stamp.revision &&
  question.exchanges.length === stamp.exchanges;

/** A question that is held: nothing else can be sent about it, and nothing written. */
interface Press {
  channel: Channel;
  before: Stamp;
  /** What is taken out of the draft if it was done. */
  sent: Partial<Draft>;
  answered: boolean;
  /** The list has, or had, the question otherwise than at the press. */
  caughtUp: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

interface Said {
  words: Words;
  /** The question as the list had it then; other words go when it changes. */
  row: string | undefined;
  before: Stamp;
}

interface Dependencies {
  link: () => Pick<ConnectionView, "phase" | "lobby" | "capabilities">;
  /** The present connection, or null while none is live. */
  channel: () => Channel | null;
  /** Reads everything again on a new connection. */
  reconnect: () => void;
  /** Drops all that is kept and reads again: the role is gone. */
  revoke: () => void;
}

/** What one login has written and sent about questions. See docs/specs/later-questions.md. */
export class LaterQuestions {
  /** The question that the dialog shows. */
  shown = $state.raw<string | null>(null);
  readonly #drafts = new SvelteMap<string, Draft>();
  readonly #presses = new SvelteMap<string, Press>();
  readonly #said = new SvelteMap<string, Said>();
  /** Gone by a list; what was written goes once it is not shown, and the id with it. */
  readonly #gone = new Set<string>();
  readonly #deps: Dependencies;
  #ended = false;

  constructor(deps: Dependencies) {
    this.#deps = deps;
  }

  draft({ id, revision }: OperatorQuestion): Draft {
    const empty = { option: 0, order: [], comment: "", askText: "", revision, rewritten: false };
    return this.#drafts.get(id) ?? empty;
  }

  /** A choice or an input of the person. */
  write(
    question: OperatorQuestion,
    change: Partial<Pick<Draft, "option" | "order" | "comment" | "askText">>,
  ): void {
    const { id, revision, state } = question;
    if (this.#ended || this.held(id) || state !== "open") return;
    this.#said.delete(id);
    this.#drafts.set(id, { ...this.draft(question), ...change, revision, rewritten: false });
  }

  held(id: string): boolean {
    return this.#presses.has(id);
  }

  /** Whether something can be sent about the question as it is shown. */
  sendable({ id, revision }: OperatorQuestion): boolean {
    const now = this.#row(id);
    if (this.#deps.link().phase !== "live" || this.held(id)) return false;
    return now?.state === "open" && now.revision === revision;
  }

  /** Whether the server offers to ask back, and this question can be. */
  canAskBack(question: OperatorQuestion): boolean {
    const now = this.#row(question.id);
    if (!this.#offersExchanges || !this.sendable(question) || now === undefined) return false;
    return !askedBack(now) && now.exchanges.length < ASK_BACK_LIMIT;
  }

  canAnswer(question: OperatorQuestion): boolean {
    if (!this.sendable(question)) return false;
    const { option, order, comment } = this.draft(question);
    const words = comment.trim() !== "";
    if (!question.content.order) return option > 0 || words;
    return (
      this.#offersExchanges &&
      (order.length === 0 ? words : completeOrder(order, question.content.options.length))
    );
  }

  answer(question: OperatorQuestion): Promise<void> {
    if (!this.canAnswer(question)) return Promise.resolve();
    const { option, order, comment } = this.draft(question);
    const payload = {
      question_id: question.id,
      revision: question.revision,
      ...(question.content.order
        ? { knows_order: true, ...(order.length ? { order } : {}) }
        : option > 0
          ? { option }
          : {}),
      ...(comment.trim() ? { question_comment: comment } : {}),
      // An older server refuses the field.
      ...(this.#offersExchanges ? { knows_revisions: true } : {}),
    };
    return this.#press(question, "answer_operator_question", payload, {
      option: 0,
      order: [],
      comment: "",
    });
  }

  askBack(question: OperatorQuestion): Promise<void> {
    const { askText } = this.draft(question);
    if (!this.canAskBack(question) || askText.trim() === "") return Promise.resolve();
    const { id, revision } = question;
    const payload = { question_id: id, revision, question_comment: askText };
    return this.#press(question, "ask_back_operator_question", payload, { askText: "" });
  }

  wordsOf(id: string): Words | null {
    const said = this.#said.get(id);
    if (said === undefined) return null;
    if (said.words !== "unknown" || this.held(id)) return said.words;
    // Said as long as the list shows nothing of what may have arrived.
    const row = this.#row(id);
    return row !== undefined && matches(row, said.before) ? "notSeen" : "unknown";
  }

  /** The dialog shows this question, or none. */
  show(id: string | null): void {
    const before = this.shown;
    this.shown = id;
    // What is gone stays while it is shown.
    if (before !== null && before !== id) this.observe();
  }

  /** Follows the list: the one place that ends what is held. */
  observe(): void {
    if (this.#ended) return;
    const { phase, lobby } = this.#deps.link();
    const list = lobby?.questions;
    if (list?.kind === "known") this.#catchUp(list, phase);
    // What is gone stays while it is shown, and goes afterwards, whatever the list is then.
    for (const id of this.#gone) {
      if (id === this.shown) continue;
      this.#drafts.delete(id);
      this.#said.delete(id);
      this.#gone.delete(id);
    }
  }

  #catchUp(list: QuestionList & { kind: "known" }, phase: ConnectionView["phase"]): void {
    const ids = [...this.#drafts.keys(), ...this.#presses.keys(), ...this.#said.keys()];
    if (this.shown !== null) ids.push(this.shown);
    for (const id of new Set(ids)) {
      const row = list.rows.get(id);
      const gone = isGone(list, id);
      if (row !== undefined) {
        this.#follow(row);
        this.#gone.delete(id);
      }
      if (gone) this.#gone.add(id);
      const press = this.#presses.get(id);
      if (press === undefined) continue;
      const changed = row !== undefined && !matches(row, press.before);
      // The list of a later connection, whatever it says.
      const later = phase === "live" && row !== undefined && !press.channel.current();
      if (changed || gone || later) press.caughtUp = true;
      this.#release(id, press);
    }
  }

  end(): void {
    this.#ended = true;
    for (const { timer } of this.#presses.values()) clearTimeout(timer);
    this.#presses.clear();
    this.#drafts.clear();
    this.#said.clear();
    this.#gone.clear();
    this.shown = null;
  }

  get #offersExchanges(): boolean {
    return this.#deps.link().capabilities.operator_question_exchanges === "v1";
  }

  #row(id: string): OperatorQuestion | undefined {
    const list = this.#deps.link().lobby?.questions;
    return list?.kind === "known" ? list.rows.get(id) : undefined;
  }

  /** The draft and the words go with the question as the list has it now. */
  #follow(row: OperatorQuestion): void {
    const draft = this.#drafts.get(row.id);
    if (draft !== undefined && draft.revision !== row.revision) {
      const rewritten = draft.rewritten || written(draft);
      this.#drafts.set(row.id, {
        ...draft,
        option: 0,
        order: [],
        revision: row.revision,
        rewritten,
      });
    }
    const said = this.#said.get(row.id);
    if (said !== undefined && said.words !== "unknown" && said.row !== JSON.stringify(row)) {
      this.#said.delete(row.id);
    }
  }

  async #press(
    question: OperatorQuestion,
    event: string,
    payload: Json,
    sent: Partial<Draft>,
  ): Promise<void> {
    const channel = this.#deps.channel();
    if (channel === null) return;
    const { id } = question;
    const press = { channel, before: stampOf(question), sent, answered: false, caughtUp: false };
    this.#presses.set(id, press);
    this.#said.delete(id);
    const draft = this.#drafts.get(id);
    if (draft !== undefined) this.#drafts.set(id, { ...draft, rewritten: false });
    const outcome = await channel.request(event, payload);
    // Nothing of one login changes anything in the next.
    if (!this.#ended) this.#settle(id, press, outcome);
  }

  #settle(id: string, press: Press, outcome: Outcome): void {
    const reason = outcome.kind === "refused" ? outcome.reason : null;
    // The role is gone: all that is kept goes, this class with it, and all is read again.
    // It is the present connection that says so: a reply is handled in the task that brought
    // it (Transport.push), and the requests of a replaced connection end unconfirmed.
    if (reason === "forbidden") return this.#deps.revoke();
    if (reason !== null && !Object.hasOwn(BEHIND, reason)) {
      // Not taken: it can be changed and sent again at once.
      this.#presses.delete(id);
      this.#say(id, press, Object.hasOwn(NOT_TAKEN, reason) ? NOT_TAKEN[reason]! : { reason });
      return;
    }
    press.answered = true;
    if (outcome.kind === "done") {
      this.#takeOut(id, press.sent);
      this.#say(id, press, "sent");
    } else {
      this.#say(id, press, reason === null ? "unknown" : BEHIND[reason]!);
    }
    this.observe();
    // What was caught up before counts, whatever the list is now.
    this.#release(id, press);
    if (outcome.kind === "unconfirmed") this.#readAgain(press);
    else if (this.#presses.get(id) === press) {
      press.timer = setTimeout(() => this.#readAgain(press), CATCH_UP_MS);
    }
  }

  #say(id: string, { before }: Press, words: Words): void {
    this.#said.set(id, { words, row: JSON.stringify(this.#row(id)), before });
  }

  #takeOut(id: string, sent: Partial<Draft>): void {
    const draft = this.#drafts.get(id);
    if (draft === undefined) return;
    const left = { ...draft, ...sent };
    this.#drafts.set(id, { ...left, rewritten: left.rewritten && written(left) });
  }

  /** Once for the connection of the press, and only if it is still the present one. */
  #readAgain({ channel }: Press): void {
    if (channel.current()) this.#deps.reconnect();
  }

  /** Held until the outcome is there and the list has caught up. */
  #release(id: string, press: Press): void {
    if (!press.answered || !press.caughtUp) return;
    clearTimeout(press.timer);
    this.#presses.delete(id);
  }
}

const written = ({ option, order, comment, askText }: Draft): boolean =>
  option > 0 || order.length > 0 || comment !== "" || askText !== "";

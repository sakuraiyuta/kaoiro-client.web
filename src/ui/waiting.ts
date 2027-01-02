import type { Messages } from "../i18n/en";
import { entryKey, takesAnswers } from "../protocol/lobby";
import { isRecord } from "../protocol/parse";
import { askedBack, awaitsOperator } from "../protocol/questions";
import { rememberOf, type RememberOffer } from "../protocol/remember";
import type { Envelope, Json, LobbyState, OperatorQuestion } from "../protocol/types";

export interface QuestionOption {
  label: string;
  description: string;
  preview: string | null;
}

export interface Question {
  text: string;
  header: string;
  multiple: boolean;
  options: readonly QuestionOption[];
}

/** The input is too long to be shown, or it did not arrive. */
export type Unseen = "long" | "missing";

/** A request of an agent that the person can answer here. */
export type Card = { agentId: string; requestId: string; since: string | null } & (
  | {
      kind: "permission";
      tool: string;
      input: string | null;
      /** `input` and `truncated` as they arrived. Two that look alike here can differ in them. */
      received: string;
      /** Why nobody can see here what the tool would do. */
      unseen: Unseen | null;
      remember?: RememberOffer;
    }
  | { kind: "question"; questions: readonly Question[] }
);

/** Everything of one agent that waits for the person. */
export type Waiting =
  | { kind: "card"; card: Card }
  /** The request cannot be shown here. */
  | { kind: "unreadable"; agentId: string }
  | { kind: "recovery"; agentId: string }
  | { kind: "mark"; agentId: string; id: string; reason: string; since: string }
  | { kind: "error"; agentId: string; key: string; text: string | null; since: string }
  /** A question that waits for the operator and holds no call of a tool open. */
  | { kind: "question"; agentId: string; question: OperatorQuestion };

export type WaitingCard = Extract<Waiting, { kind: "card" | "question" }>;

export function waitingCardTitle(item: WaitingCard, t: Messages["waiting"]): string {
  if (item.kind === "question") return item.question.content.decision;
  return item.card.kind === "permission"
    ? t.permission(item.card.tool)
    : item.card.questions.map(({ text }) => text).join(" / ");
}

/**
 * What waits for the person, first the agents that cannot go on, and in each group the
 * oldest first. `seenErrors` has the keys of the errors that the person has looked at.
 */
export function waitingOf(lobby: LobbyState, seenErrors: ReadonlySet<string>): Waiting[] {
  const stopped: Waiting[] = [];
  const marks: Waiting[] = [];
  const errors: Waiting[] = [];
  for (const agent of lobby.agents.values()) {
    const { agentId } = agent;
    if (agent.state === "disconnected") continue;
    for (const kind of ["permission", "question"] as const) {
      const card = requestOf(lobby, agent, kind);
      if (card === "unreadable") stopped.push({ kind: "unreadable", agentId });
      else if (card !== null) stopped.push({ kind: "card", card });
    }
  }
  for (const [agentId, { markers, requests }] of lobby.markers ?? []) {
    if (requests.includes("permission_recovery")) stopped.push({ kind: "recovery", agentId });
    for (const { id, reason, updatedAt } of markers) {
      marks.push({ kind: "mark", agentId, id, reason, since: updatedAt });
    }
  }
  for (const [agentId, entries] of lobby.transcripts) {
    const last = lastResult(entries);
    if (last?.payload.is_error !== true || seenErrors.has(entryKey(last))) continue;
    const { error_summary: summary, error_detail: detail } = last.payload;
    const text = [summary, detail].find((part) => typeof part === "string" && part !== "");
    errors.push({
      kind: "error",
      agentId,
      key: entryKey(last),
      text: (text as string | undefined) ?? null,
      since: last.ts,
    });
  }
  const asked = questionsOf(lobby).filter(awaitsOperator);
  // One that has stopped the agent is in front, the others come after the marks.
  const entries = (waiting: boolean): Waiting[] =>
    asked
      .filter((question) => question.content.waiting === waiting)
      .map((question) => ({ kind: "question", agentId: question.agentId, question }));
  return [
    ...oldest(stopped),
    ...entries(true),
    ...oldest(marks),
    ...entries(false),
    ...oldest(errors),
  ];
}

/** Since when it waits; null if nothing tells. */
export function waitingSince(waiting: Waiting): string | null {
  if (waiting.kind === "card") return waiting.card.since;
  if (waiting.kind === "question") return waiting.question.askedAt;
  return "since" in waiting ? waiting.since : null;
}

/** One without a time goes last, and those of one time by their agent and mark. */
function oldest(items: Waiting[]): Waiting[] {
  const time = (item: Waiting) => {
    const since = Date.parse(waitingSince(item) ?? "");
    return Number.isNaN(since) ? Infinity : since;
  };
  const name = (item: Waiting) => `${agentOf(item)} ${item.kind === "mark" ? item.id : ""}`;
  // Two without a time differ by NaN, which goes on to the names.
  return items.sort((a, b) => time(a) - time(b) || name(a).localeCompare(name(b)));
}

/** The questions of the list, the oldest first. */
function questionsOf({ questions }: LobbyState): OperatorQuestion[] {
  if (questions.kind !== "known") return [];
  const order = (a: OperatorQuestion, b: OperatorQuestion) =>
    a.askedAt < b.askedAt || (a.askedAt === b.askedAt && a.id < b.id) ? -1 : 1;
  return [...questions.rows.values()].sort(order);
}

/** Those that wait for the reply of the agent. */
export const askedBackOf = (lobby: LobbyState): OperatorQuestion[] =>
  questionsOf(lobby).filter(askedBack);

export function lastResult(entries: readonly Envelope[]): Envelope | undefined {
  return entries.findLast((entry) => entry.type === "result");
}

export function agentOf(waiting: Waiting): string {
  return waiting.kind === "card" ? waiting.card.agentId : waiting.agentId;
}

/** Whether the agent cannot go on without the person. */
export function isStopped(waiting: Waiting): boolean {
  if (waiting.kind === "question") return waiting.question.content.waiting;
  return waiting.kind !== "mark" && waiting.kind !== "error";
}

export function waitingKey(waiting: Waiting): string {
  switch (waiting.kind) {
    case "card":
      return cardKey(waiting.card);
    case "mark":
      return `mark ${waiting.agentId} ${waiting.id}`;
    case "error":
      return `error ${waiting.key}`;
    case "question":
      return `question ${waiting.question.id}`;
    default:
      return `${waiting.kind} ${waiting.agentId}`;
  }
}

/** Identifies a request as the server and the agent do. It takes one answer. */
export function requestKey({ kind, agentId, requestId }: Card): string {
  return JSON.stringify([kind, agentId, requestId]);
}

/**
 * Identifies a request with all that the card shows and all that arrived for it. A draft and the outcome of an answer
 * belong to that, so they never pass to another content, even under the same id.
 */
export function cardKey(card: Card): string {
  return JSON.stringify(card);
}

/**
 * Whether the agent waits for this very request as it is shown on the card. "over" needs
 * a state that says so: an agent that a cut list leaves out tells nothing.
 */
export function cardStatus(lobby: LobbyState | null, card: Card): "waiting" | "unknown" | "over" {
  const agent = lobby?.agents.get(card.agentId);
  if (agent === undefined) return lobby?.agentsIncomplete === false ? "over" : "unknown";
  if (agent.state === "disconnected") return "over";
  const pending = agent.ext[`pending_${card.kind}`];
  if (pending === undefined || pending === null) return "over";
  if (isRecord(pending) && filled(pending.request_id) && pending.request_id !== card.requestId) {
    return "over";
  }
  const now = requestOf(lobby!, agent, card.kind);
  const same = now !== null && now !== "unreadable" && cardKey(now) === cardKey(card);
  return same ? "waiting" : "unknown";
}

/**
 * What the card does not show can be allowed only after the person said for this very request
 * that they have not seen it (`stated`).
 */
export function canAllow(card: Card, stated: boolean): boolean {
  return card.kind === "permission" && (card.unseen === null || stated);
}

/**
 * The forms in which a wrapper tells that an input is not the whole one, or that there is none;
 * see "Allowing a request without seeing what it would do" in docs/specs/conversation-cards.md.
 * This is the only place that decides it.
 */
function unseenOf({ tool_name: tool, input, truncated }: Json, engine: unknown): Unseen | null {
  if (truncated !== undefined && truncated !== false) return "long";
  if (!isRecord(input)) return "missing";
  if (Object.hasOwn(input, "kaoiro_input_omitted")) return "long";
  if (Object.hasOwn(input, "kaoiro_input_unavailable")) return "missing";
  const names = Object.keys(input);
  if (names.length === 1 && names[0] === "tool_call_id") return "missing";
  if (names.length === 0 && engine === "opencode") return "missing";
  return hasSubject(tool, input) ? null : "missing";
}

/** Codex sends a request also when it has only what goes with the change or the command. */
function hasSubject(tool: unknown, input: Json): boolean {
  switch (tool) {
    case "codex:file_change":
    case "codex:subagent:file_change":
      return (
        Array.isArray(input.changes) &&
        input.changes.length > 0 &&
        !Object.hasOwn(input, "changes_unavailable")
      );
    case "codex:command_execution":
    case "codex:subagent:command_execution":
      // Text for a running command is part of `command`, which then has this form.
      if (input.kind === "writeStdin") {
        return filled(input.command) && /^write_stdin --session-id \d+ ./s.test(input.command);
      }
      return filled(input.command) || (isRecord(input.network) && filled(input.network.host));
    default:
      return true;
  }
}

/** Codex takes only yes or no; words with the decision would be lost. */
export function takesRemark({ tool }: Card & { kind: "permission" }): boolean {
  return !tool.startsWith("codex:");
}

/** The request in the state of the agent is what counts, not the notification about it. */
function requestOf(lobby: LobbyState, agent: Envelope, kind: Card["kind"]) {
  if (kind === "permission") return permissionOf(agent);
  return takesAnswers(lobby, agent) ? questionOf(agent) : null;
}

function permissionOf(agent: Envelope): Card | "unreadable" | null {
  const { pending_permission: pending } = agent.ext;
  if (pending === undefined || pending === null) return null;
  if (!isRecord(pending) || !filled(pending.request_id) || !filled(pending.tool_name)) {
    return "unreadable";
  }
  const unseen = unseenOf(pending, agent.ext.engine);
  return {
    kind: "permission",
    agentId: agent.agentId,
    requestId: pending.request_id,
    since: sinceOf(pending.ts),
    tool: pending.tool_name,
    input: isRecord(pending.input) ? JSON.stringify(pending.input, null, 2) : null,
    received: JSON.stringify({ input: pending.input, truncated: pending.truncated }),
    unseen,
    remember: unseen === null ? rememberOf(pending) : undefined,
  };
}

function questionOf(agent: Envelope): Card | "unreadable" | null {
  const { pending_question: pending } = agent.ext;
  if (pending === undefined || pending === null) return null;
  if (!isRecord(pending) || !filled(pending.request_id) || !Array.isArray(pending.questions)) {
    return "unreadable";
  }
  const questions = pending.questions.map(parseQuestion);
  const texts = new Set(questions.map((question) => question?.text));
  // The text is the key of the answer, so two equal ones cannot be answered.
  if (questions.length === 0 || questions.includes(null) || texts.size < questions.length) {
    return "unreadable";
  }
  return {
    kind: "question",
    agentId: agent.agentId,
    requestId: pending.request_id,
    since: sinceOf(pending.ts),
    questions: questions.filter((question) => question !== null),
  };
}

function parseQuestion(value: unknown): Question | null {
  if (!isRecord(value) || !filled(value.question) || !Array.isArray(value.options)) return null;
  const options = value.options.map((option): QuestionOption | null =>
    isRecord(option) && filled(option.label)
      ? {
          label: option.label,
          description: filled(option.description) ? option.description : "",
          preview: filled(option.preview) ? option.preview : null,
        }
      : null,
  );
  if (options.includes(null)) return null;
  return {
    text: value.question,
    header: filled(value.header) ? value.header : "",
    multiple: value.multiSelect === true,
    options: options.filter((option) => option !== null),
  };
}

const filled = (value: unknown): value is string => typeof value === "string" && value !== "";
const sinceOf = (value: unknown): string | null => (filled(value) ? value : null);

/** What the person has put on a question card so far, by the position of the question. */
export interface AnswerDraft {
  /** The positions of the chosen options. */
  chosen: readonly (readonly number[])[];
  /** Own words. */
  words: readonly string[];
}

export function emptyAnswer(questions: readonly Question[]): AnswerDraft {
  return { chosen: questions.map(() => []), words: questions.map(() => "") };
}

/**
 * The answers as the agent expects them, one text for each question, or null while a
 * question has none. Own words are an answer of their own, or stand next to a choice.
 */
export function answersOf(
  questions: readonly Question[],
  { chosen, words }: AnswerDraft,
): Record<string, string> | null {
  const answers: [string, string][] = [];
  for (const [index, { text, options }] of questions.entries()) {
    const parts = options
      .filter((_, option) => chosen[index]?.includes(option))
      .map(({ label }) => label);
    const own = words[index]?.trim() ?? "";
    if (own !== "") parts.push(own);
    if (parts.length === 0) return null;
    answers.push([text, parts.join(", ")]);
  }
  return Object.fromEntries(answers);
}

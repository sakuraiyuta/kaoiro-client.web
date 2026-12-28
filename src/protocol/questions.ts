/**
 * The questions that agents left without holding their turn open: the list, which only two
 * events change. See docs/specs/later-questions.md.
 */
import type { Reducer } from "./lobby";
import { parseOperatorQuestion } from "./parse";
import type { LobbyState, OperatorQuestion, QuestionList } from "./types";

/** Open, and the last question back has no reply yet: it waits for the agent. */
export const askedBack = ({ state, exchanges }: OperatorQuestion): boolean =>
  state === "open" && exchanges.at(-1)?.reply === null;

export const awaitsOperator = (question: OperatorQuestion): boolean =>
  question.state === "open" && !askedBack(question);

/**
 * Whether the question is not there any more. A list from which one was left out does not
 * say that, but a change that removes it does.
 */
export function isGone(list: QuestionList, id: string): boolean {
  return list.kind === "known" && !list.rows.has(id) && (!list.incomplete || list.removed.has(id));
}

/** A server that does not offer questions: none are kept. */
export function withoutQuestions(state: LobbyState): LobbyState {
  return state.questions.kind === "unknown" ? state : { ...state, questions: { kind: "unknown" } };
}

export const QUESTION_REDUCERS: Record<string, Reducer> = {
  operator_questions_snapshot(state, payload) {
    if (payload.unavailable === true) return { ...state, questions: { kind: "unavailable" } };
    if (!Array.isArray(payload.questions)) return null;
    const parsed = payload.questions.map(parseOperatorQuestion);
    const rows = new Map(parsed.flatMap((row) => (row === null ? [] : [[row.id, row] as const])));
    const dropped = parsed.filter((row) => row === null).length;
    const questions: QuestionList = {
      kind: "known",
      rows,
      incomplete: dropped > 0,
      removed: new Set(),
    };
    return { ...state, questions, dropped: state.dropped + dropped };
  },

  operator_question_changed(state, payload) {
    const row = parseOperatorQuestion(payload.question);
    const { removed } = payload;
    if (row === null || !Array.isArray(removed) || !removed.every((id) => typeof id === "string")) {
      return null;
    }
    const list = state.questions;
    // Before the whole list there is nothing to change.
    if (list.kind !== "known") return state;
    const rows = new Map(list.rows).set(row.id, row);
    for (const id of removed) rows.delete(id);
    const questions = { ...list, rows, removed: new Set([...list.removed, ...removed]) };
    return { ...state, questions };
  },
};

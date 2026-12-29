import { i18n } from "../i18n/index.svelte";
import type { LobbyState, OperatorQuestion } from "../protocol/types";

export function matterLine(matter: string | null): string {
  const t = i18n.t.later;
  return matter === null ? t.unknownMatter : t.matter(matter);
}

/** When a question that is over ended; an answer that is still kept has its own time. */
export const endedAt = ({ finalAt, answer, askedAt }: OperatorQuestion): string =>
  finalAt ?? answer?.at ?? askedAt;

/** The questions that are over, the newest first. */
export function overOf({ questions }: LobbyState): OperatorQuestion[] {
  if (questions.kind !== "known") return [];
  return [...questions.rows.values()]
    .filter(({ state }) => state !== "open")
    .sort((a, b) =>
      endedAt(a) > endedAt(b) || (endedAt(a) === endedAt(b) && a.id < b.id) ? -1 : 1,
    );
}

/** What became of a question that is over. */
export function overWords({ state, delivery }: OperatorQuestion): string {
  const t = i18n.t.later;
  if (state === "withdrawn") return t.withdrawn;
  return state === "closed" ? t.closed : t.answered[delivery ?? "kept"]!;
}

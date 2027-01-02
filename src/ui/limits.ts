/** The rules for matter titles, room names and goals. The server decides in any case. */
export type Problem = "blank" | "invisible" | "long" | "control";

// The sets of the server: C0 and DEL; line breaks and tabs are part of a goal.
export const CONTROL = /[\x00-\x1f\x7f]/;
const GOAL_CONTROL = /[\x00-\x08\x0b-\x1f\x7f]/;

const bytes = (value: string) => new TextEncoder().encode(value).length;
export const characters = (value: string) => [...new Intl.Segmenter().segment(value)].length;

/**
 * A letter, a digit, a punctuation mark or a symbol that a person can see. Default-ignorable
 * letters such as the Hangul filler, and the blank braille cell, are not seen.
 */
const VISIBLE = /(?![\p{Default_Ignorable_Code_Point}\u2800])[\p{L}\p{N}\p{P}\p{S}]/u;

export function nameProblem(value: string): Problem | null {
  const name = trimmed(value);
  if (name === "") return "blank";
  if (CONTROL.test(name)) return "control";
  // A name of invisible characters alone, such as U+200B, is not empty, but nothing shows in it.
  if (!VISIBLE.test(name)) return "invisible";
  return characters(name) > 64 || bytes(name) > 256 ? "long" : null;
}

/** White space as the server sees it: the byte order mark is not, U+0085 is. */
const SPACE = /[^\S\ufeff]|\x85/;

/** Trims as the server does, so that a text that nobody touched stays the same. */
export function trimmed(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && SPACE.test(value[start]!)) start += 1;
  while (end > start && SPACE.test(value[end - 1]!)) end -= 1;
  return value.slice(start, end);
}

const lineBreaks = (value: string) => value.replace(/\r\n?/g, "\n");

/** A goal as the server stores it; empty means none. */
export function normalGoal(value: string): string {
  return trimmed(lineBreaks(value));
}

export function goalProblem(value: string): Problem | null {
  // Before trimming, which would drop a control at the edge and could leave nothing.
  if (GOAL_CONTROL.test(lineBreaks(value))) return "control";
  return bytes(normalGoal(value)) > 4_096 ? "long" : null;
}

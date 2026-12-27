/** The rules for matter titles, room names and goals. The server decides in any case. */
export type Problem = "blank" | "long" | "control";

// The sets of the server: C0 and DEL; line breaks and tabs are part of a goal.
const CONTROL = /[\x00-\x1f\x7f]/;
const GOAL_CONTROL = /[\x00-\x08\x0b-\x1f\x7f]/;

const bytes = (value: string) => new TextEncoder().encode(value).length;
const characters = (value: string) => [...new Intl.Segmenter().segment(value)].length;

export function nameProblem(value: string): Problem | null {
  const name = value.trim();
  if (name === "") return "blank";
  if (CONTROL.test(name)) return "control";
  return characters(name) > 64 || bytes(name) > 256 ? "long" : null;
}

const lineBreaks = (value: string) => value.replace(/\r\n?/g, "\n");

/** A goal as the server stores it; empty means none. */
export function normalGoal(value: string): string {
  return lineBreaks(value).trim();
}

export function goalProblem(value: string): Problem | null {
  // Before trimming, which would drop a control at the edge and could leave nothing.
  if (GOAL_CONTROL.test(lineBreaks(value))) return "control";
  return bytes(normalGoal(value)) > 4_096 ? "long" : null;
}

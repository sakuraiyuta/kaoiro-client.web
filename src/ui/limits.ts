/** The rules for matter titles, room names and goals. The server decides in any case. */
export type Problem = "blank" | "long" | "control";

const CONTROL = /\p{Cc}/u;
/** Line breaks and tabs are part of a goal. */
const GOAL_CONTROL = /[^\n\t\P{Cc}]/u;

const bytes = (value: string) => new TextEncoder().encode(value).length;
const characters = (value: string) => [...new Intl.Segmenter().segment(value)].length;

export function nameProblem(value: string): Problem | null {
  const name = value.trim();
  if (name === "") return "blank";
  if (CONTROL.test(name)) return "control";
  return characters(name) > 64 || bytes(name) > 256 ? "long" : null;
}

/** A goal as the server stores it; empty means none. */
export function normalGoal(value: string): string {
  return value.replace(/\r\n?/g, "\n").trim();
}

export function goalProblem(value: string): Problem | null {
  const goal = normalGoal(value);
  if (GOAL_CONTROL.test(goal)) return "control";
  return bytes(goal) > 4_096 ? "long" : null;
}

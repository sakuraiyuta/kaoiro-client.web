/** The levels of docs/specs/look.md. Their colours and shapes are in base.css. */
import type { UsageState } from "./usage";
import { isStopped, type Waiting } from "./waiting";

/** "away" is a quiet one that is not connected. */
export type Level = "stopped" | "fault" | "attention" | "turn" | "work" | "quiet" | "away";

const STATES: Record<string, Level> = {
  waiting_permission: "stopped",
  waiting_question: "stopped",
  error: "fault",
  waiting_input: "turn",
  done: "turn",
  sending: "work",
  thinking: "work",
  tool_running: "work",
  idle: "quiet",
  disconnected: "away",
};

/** A state that is not known, or a word that the client does not know, asks for attention. */
export const stateLevel = (state: string): Level =>
  Object.hasOwn(STATES, state) ? STATES[state]! : "attention";

/** What a face on the tile of a desk has a shape for. */
export function faceLevel(state: string): Level | null {
  const level = stateLevel(state);
  return level === "stopped" || level === "fault" || level === "attention" ? level : null;
}

export function waitingLevel(item: Waiting): Level {
  if (isStopped(item)) return "stopped";
  return item.kind === "mark" || item.kind === "question" ? "attention" : "fault";
}

/** The level of a limit that has a mark. */
export const limitLevel = (state: UsageState): Level => (state === "used" ? "fault" : "attention");

/** From here on the use of the context asks for attention. */
export const CONTEXT_WARNING = 80;

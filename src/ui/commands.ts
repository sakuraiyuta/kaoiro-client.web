// The commands of a session in the message field; see docs/specs/slash-commands.md.
import { list } from "../protocol/parse";
import type { Envelope } from "../protocol/types";
import { resetModes, type ResetMode } from "./settings";

/** The server takes these as a reset and never as a message. */
const RESERVED = ["new", "clear", "reset"];
/** White space, control characters and invisible format characters. */
const HIDDEN = /[\s\p{Cc}\p{Cf}]/u;

/** The names that can be completed, without the slash. */
export function commandsOf(agent: Envelope): readonly string[] {
  const names = list(agent.ext.slash_commands).filter(
    (name): name is string =>
      typeof name === "string" && name !== "" && !HIDDEN.test(name) && !RESERVED.includes(name),
  );
  return [...new Set([...resetModes(agent), ...names])];
}

/** The names that the whole text can still become. */
export function matching(text: string, names: readonly string[]): readonly string[] {
  const typed = /^\/(\S*)$/.exec(text)?.[1]?.toLowerCase();
  return typed === undefined ? [] : names.filter((name) => name.toLowerCase().startsWith(typed));
}

/** The reset that a message asks for, by the rule of the server: its first word, case included. */
export function resetIn(text: string): { command: string; mode: ResetMode } | null {
  const command = /^\s*(\S+)/.exec(text)?.[1] ?? "";
  if (!command.startsWith("/") || !RESERVED.includes(command.slice(1))) return null;
  return { command, mode: command === "/new" ? "new" : "clear" };
}

import { entryKey } from "../protocol/lobby";
import { isRecord } from "../protocol/parse";
import type { Envelope } from "../protocol/types";

interface Base {
  key: string;
  ts: string;
}

export type Item = Base &
  (
    | { kind: "operator" | "agent" | "system"; text: string }
    | {
        kind: "tool";
        callId: string | null;
        name: string;
        input: string | null;
        output: string | null;
        cut: boolean;
      }
    | {
        kind: "message";
        outgoing: boolean;
        peer: string;
        messageKind: string;
        delivery: ReturnType<typeof downgrade>;
        text: string;
        error: string | null;
      }
    | { kind: "error"; code: string | null; text: string | null }
    | { kind: "rejected"; reason: string }
    | { kind: "divider"; cleared: boolean }
  );

/** What the person wants to see besides the conversation with the agent. */
export interface TranscriptFilter {
  messages: boolean;
  tools: boolean;
}

/**
 * Returns a function that turns the entries of one agent into what is shown, oldest
 * first. It gives the same object for the same entry every time, so that a new entry
 * does not make the page draw all the others again.
 */
export function itemReader(agentId: string): (entries: readonly Envelope[]) => Item[] {
  const known = new WeakMap<Envelope, Item | null>();
  return (entries) => {
    const items: Item[] = [];
    const calls = new Map<string, number>();
    for (const entry of entries) {
      let item = known.get(entry);
      if (item === undefined) {
        item = itemOf(entry, agentId);
        known.set(entry, item);
      }
      if (item === null) continue;
      if (item.kind === "tool" && item.callId !== null) {
        const at = calls.get(item.callId);
        if (at !== undefined && entry.payload.kind === "tool_result") {
          const call = items[at] as Item & { kind: "tool" };
          items[at] = { ...call, output: item.output, cut: call.cut || item.cut };
          continue;
        }
        calls.set(item.callId, items.length);
      }
      items.push(item);
    }
    return items;
  };
}

function itemOf(entry: Envelope, agentId: string): Item | null {
  const { payload } = entry;
  const base = { key: entryKey(entry), ts: entry.ts };
  switch (entry.type) {
    case "log":
      return logItem(entry, base);
    case "result":
      // The text of a good result is the last reply once more.
      if (payload.is_error !== true) return null;
      return {
        ...base,
        kind: "error",
        code: textOf(payload.error_code) ?? textOf(payload.error_subtype),
        text: textOf(payload.error_summary) ?? textOf(payload.error_detail) ?? textOf(payload.text),
      };
    case "inter_agent_message": {
      const outgoing = entry.agentId === agentId;
      const error = payload.error as { message?: unknown } | undefined;
      return {
        ...base,
        kind: "message",
        outgoing,
        delivery: downgrade(entry),
        peer: outgoing ? (textOf(payload.to) ?? "?") : entry.agentId,
        messageKind: textOf(payload.kind) ?? "",
        text: textOf(payload.body) ?? "",
        error: textOf(error?.message),
      };
    }
    case "instruction_rejected":
      return { ...base, kind: "rejected", reason: textOf(payload.reason) ?? "" };
    case "session_boundary":
      return { ...base, kind: "divider", cleared: payload.mode === "clear" };
    default:
      return null;
  }
}

function bounded(value: unknown, limit: number): string | null {
  return typeof value === "string" && value.length <= limit && value.trim() ? value : null;
}

// Read only this copy. A replay may lack the grant and the authority may carry a token.
function downgrade({ agentId, payload }: Envelope) {
  if (agentId === "server" && payload.turn_number === 0) return null;
  const authority = payload.delivery_authority;
  if (!isRecord(authority)) return null;
  const { requested, granted } = authority;
  if (
    !(requested === "early" && granted === "normal") &&
    !(requested === "yield" && (granted === "normal" || granted === "early"))
  )
    return null;
  return {
    requested,
    granted,
    reason: bounded(authority.downgrade, 64),
    work:
      requested === "yield"
        ? (bounded(authority.work_id, 128) ?? bounded(payload.work_id, 128))
        : null,
  } as const;
}

function logItem({ payload }: Envelope, base: Base): Item | null {
  const text = textOf(payload.text) ?? "";
  switch (payload.kind) {
    case "user":
      return { ...base, kind: "operator", text };
    case "assistant":
      return { ...base, kind: "agent", text };
    case "system":
      return { ...base, kind: "system", text };
    case "tool_use":
    case "tool_result":
      return {
        ...base,
        kind: "tool",
        callId: textOf(payload.tool_use_id),
        name: textOf(payload.tool_name) ?? "",
        input: payload.input === undefined ? null : JSON.stringify(payload.input, null, 2),
        output: textOf(payload.output),
        cut: payload.truncated === true,
      };
    default:
      return null;
  }
}

/**
 * The text of the nearest instruction before each turn that failed, by the key of its entry. None if
 * that one has no text or was cut: an older one would be another instruction.
 */
export function instructionsBefore(entries: readonly Envelope[]): ReadonlyMap<string, string> {
  const found = new Map<string, string>();
  let last: string | null = null;
  for (const entry of entries) {
    const { type, payload } = entry;
    if (type === "log" && payload.kind === "user") {
      last = payload.truncated === true ? null : textOf(payload.text);
    } else if (type === "result" && payload.is_error === true && last !== null) {
      found.set(entryKey(entry), last);
    }
  }
  return found;
}

export function visible(items: readonly Item[], filter: TranscriptFilter): Item[] {
  return items.filter(
    ({ kind }) =>
      (kind !== "message" || filter.messages) &&
      ((kind !== "tool" && kind !== "system") || filter.tools),
  );
}

function textOf(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

import { entryKey } from "../protocol/lobby";
import type { Envelope } from "../protocol/types";

interface Base {
  key: string;
  ts: string;
}

export type Item = Base &
  (
    | { kind: "operator" | "agent" | "system"; text: string }
    | { kind: "tool"; name: string; input: string | null; output: string | null; cut: boolean }
    | {
        kind: "message";
        outgoing: boolean;
        peer: string;
        messageKind: string;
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

/** Turns the entries of one agent into what is shown, oldest first. */
export function itemsOf(entries: readonly Envelope[], agentId: string): Item[] {
  const items: Item[] = [];
  const tools = new Map<string, Item & { kind: "tool" }>();
  for (const entry of entries) {
    const { payload } = entry;
    const base = { key: entryKey(entry), ts: entry.ts };
    switch (entry.type) {
      case "log":
        addLog(items, tools, entry, base);
        break;
      case "result":
        // The text of a good result is the last reply once more.
        if (payload.is_error === true) {
          items.push({
            ...base,
            kind: "error",
            code: textOf(payload.error_code) ?? textOf(payload.error_subtype),
            text:
              textOf(payload.error_summary) ?? textOf(payload.error_detail) ?? textOf(payload.text),
          });
        }
        break;
      case "inter_agent_message": {
        const outgoing = entry.agentId === agentId;
        const error = payload.error as { message?: unknown } | undefined;
        items.push({
          ...base,
          kind: "message",
          outgoing,
          peer: outgoing ? (textOf(payload.to) ?? "?") : entry.agentId,
          messageKind: textOf(payload.kind) ?? "",
          text: textOf(payload.body) ?? "",
          error: textOf(error?.message),
        });
        break;
      }
      case "instruction_rejected":
        items.push({ ...base, kind: "rejected", reason: textOf(payload.reason) ?? "" });
        break;
      case "session_boundary":
        items.push({ ...base, kind: "divider", cleared: payload.mode === "clear" });
        break;
    }
  }
  return items;
}

function addLog(
  items: Item[],
  tools: Map<string, Item & { kind: "tool" }>,
  { payload }: Envelope,
  base: Base,
): void {
  const text = textOf(payload.text) ?? "";
  switch (payload.kind) {
    case "user":
      items.push({ ...base, kind: "operator", text });
      break;
    case "assistant":
      items.push({ ...base, kind: "agent", text });
      break;
    case "system":
      items.push({ ...base, kind: "system", text });
      break;
    case "tool_use":
    case "tool_result": {
      const id = textOf(payload.tool_use_id);
      const call = id === null ? undefined : tools.get(id);
      const output = textOf(payload.output);
      if (payload.kind === "tool_result" && call !== undefined) {
        call.output = output;
        call.cut ||= payload.truncated === true;
        break;
      }
      const item: Item & { kind: "tool" } = {
        ...base,
        kind: "tool",
        name: textOf(payload.tool_name) ?? "",
        input: payload.input === undefined ? null : JSON.stringify(payload.input, null, 2),
        output,
        cut: payload.truncated === true,
      };
      if (id !== null) tools.set(id, item);
      items.push(item);
      break;
    }
  }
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

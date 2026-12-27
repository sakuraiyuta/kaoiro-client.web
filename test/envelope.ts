import type { Json } from "../src/protocol/types";

/** An envelope as the server sends it. */
export function wire(agentId: string, more: Json = {}): Json {
  return {
    version: "0",
    agent_id: agentId,
    session_id: "s1",
    persona: { id: "mio", name: "Mio", sprite_set: "mio" },
    display_name: agentId.toUpperCase(),
    ts: "2026-12-27T00:00:00.000Z",
    seq: 1,
    type: "state_change",
    state: "idle",
    payload: {},
    ext: {},
    ...more,
  };
}

export const at = (second: number) => `2026-12-27T00:00:${String(second).padStart(2, "0")}.000Z`;

export const log = (agentId: string, second: number, more: Json = {}) =>
  wire(agentId, {
    type: "log",
    ts: at(second),
    payload: { kind: "assistant", text: `${agentId}-${second}` },
    ...more,
  });

export const message = (from: string, to: string, second: number, more: Json = {}) =>
  wire(from, {
    type: "inter_agent_message",
    ts: at(second),
    payload: { to, conversation_id: "c1", kind: "inform", body: `${from}>${to}` },
    ...more,
  });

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

/** An agent that waits for a permission, as its state says it. */
export const permission = (agentId: string, id: string, more: Json = {}) =>
  wire(agentId, {
    state: "waiting_permission",
    ext: {
      pending_permission: {
        request_id: id,
        tool_name: "Bash",
        input: { command: "ls" },
        ts: at(1),
        ...more,
      },
    },
  });

/** An agent that waits for the answer to a question. */
export const question = (agentId: string, id: string, more: Json = {}) =>
  wire(agentId, {
    state: "waiting_question",
    ext: {
      session_capabilities: { supports_attachments: true, supports_user_input_dialog: true },
      pending_question: {
        request_id: id,
        ts: at(1),
        questions: [
          {
            question: "Which one?",
            header: "Choice",
            multiSelect: false,
            options: [
              { label: "First", description: "costs less" },
              { label: "Second", description: "lasts longer", preview: "<b>pre</b>" },
            ],
          },
        ],
        ...more,
      },
    },
  });

export const result = (agentId: string, second: number, failed: boolean) =>
  wire(agentId, {
    type: "result",
    ts: at(second),
    payload: failed ? { is_error: true, error_summary: "limit" } : { text: "fine" },
  });

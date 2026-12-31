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

/** A question for later, as the server writes it. */
export const later = (id: string, more: Json = {}): Json => ({
  id,
  agent_id: "a",
  room_id: "r1",
  room_name: "One",
  revision: 1,
  asked_at: at(1),
  content: {
    decision: `Decide ${id}`,
    background: "why",
    recommendation: "the first",
    waiting: false,
    meanwhile: "the rest",
    needed_by: "Friday",
    cost_of_change: "small",
    options: [
      { label: "one", description: "1" },
      { label: "two", description: "2" },
    ],
  },
  state: "open",
  final_at: null,
  withdraw_reason: null,
  answer: null,
  delivery: null,
  delivery_at: null,
  ...more,
});
export const exchange = (reply: string | null, delivery = "kept") => ({
  text: "why so?",
  at: at(2),
  delivery,
  delivery_at: at(2),
  reply,
  replied_at: reply === null ? null : at(3),
});
export const askedRow = (id: string) => later(id, { exchanges: [exchange(null)] });
export const answeredRow = (id: string, more: Json = {}) =>
  later(id, {
    state: "answered",
    answer: { option: 1, comment: null, at: at(4) },
    delivery: "kept",
    ...more,
  });

/** A child task as it arrives live or in the task snapshot. */
export function child(agent: string, id: string, payload: Json = {}, ts = at(0)): Json {
  return wire(agent, {
    session_id: "a-different-session",
    type: "task",
    ts,
    payload: {
      agent_id: agent,
      task_id: id,
      task_type: "local_agent",
      kind: "started",
      status: "running",
      description: id,
      ...payload,
    },
  });
}

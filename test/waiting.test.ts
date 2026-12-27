import { describe, expect, it, vi } from "vitest";
import type { PersonaImages } from "../src/personas.svelte";
import type { Outcome } from "../src/protocol/connection";
import { applyEvent, emptyLobby } from "../src/protocol/lobby";
import type { Json, LobbyState } from "../src/protocol/types";
import {
  answersOf,
  currentCard,
  isStopped,
  waitingKey,
  waitingOf,
  type Card,
} from "../src/ui/waiting";
import { Workspace } from "../src/workspace.svelte";
import { at, permission, question, result, wire } from "./envelope";

const run = (events: [string, unknown][], from: LobbyState = emptyLobby()) =>
  events.reduce((state, [event, payload]) => applyEvent(state, event, payload), from);
const agents = (...envelopes: Json[]) =>
  run([["snapshot", { agents: Object.fromEntries(envelopes.map((e) => [e.agent_id, e])) }]]);
const waiting = (state: LobbyState, seen: string[] = []) => waitingOf(state, new Set(seen));
const cardOf = (state: LobbyState): Card => {
  const [first] = waiting(state);
  if (first?.kind !== "card") throw new Error("no card");
  return first.card;
};

describe("what waits for the person", () => {
  it("takes requests from the state of the agent, not from the notifications", () => {
    const state = run([
      ["envelope", wire("a", { type: "permission_request", payload: { request_id: "p" } })],
      ["action_marker_snapshot", { agents: {}, requests: { a: [{ kind: "permission" }] } }],
    ]);
    expect(waiting(state)).toEqual([]);
    expect(waiting(agents(permission("a", "p1")))).toMatchObject([
      { kind: "card", card: { kind: "permission", agentId: "a", requestId: "p1", tool: "Bash" } },
    ]);
  });

  it("offers a question only if the agent can take the answer", () => {
    expect(waiting(agents(question("a", "q1")))).toHaveLength(1);
    for (const capabilities of [undefined, null, {}, { supports_user_input_dialog: "true" }]) {
      const { ext, ...rest } = question("a", "q1") as { ext: object };
      const without = { ...rest, ext: { ...ext, session_capabilities: capabilities } };
      expect(waiting(agents(without)), JSON.stringify(capabilities)).toEqual([]);
    }
  });

  it.each([
    ["no id", { request_id: "" }],
    ["no questions", { questions: [] }],
    ["an option without a label", { questions: [{ question: "q", options: [{}] }] }],
    [
      "two questions with one text",
      {
        questions: [
          { question: "q", options: [] },
          { question: "q", options: [] },
        ],
      },
    ],
  ])("says that it cannot show a question with %s", (_, change) => {
    expect(waiting(agents(question("a", "q1", change)))).toEqual([
      { kind: "unreadable", agentId: "a" },
    ]);
  });

  it("forgets the requests of an agent without a connection", () => {
    const gone = { ...permission("a", "p1"), state: "disconnected" };
    expect(waiting(agents(gone))).toEqual([]);
    expect(currentCard(agents(gone), cardOf(agents(permission("a", "p1"))))).toBeNull();
  });

  it("puts stopped agents before marks and errors", () => {
    const state = run(
      [
        ["history", { agents: { e: [result("e", 1, true)] } }],
        [
          "action_marker_snapshot",
          {
            agents: { m: [{ id: "1", reason: "look", updated_at: at(1) }] },
            requests: { r: [{ kind: "permission_recovery" }] },
          },
        ],
      ],
      agents(permission("p", "p1")),
    );
    const items = waiting(state);
    expect(items.map((item) => item.kind)).toEqual(["card", "recovery", "mark", "error"]);
    expect(items.map(isStopped)).toEqual([true, true, false, false]);
    expect(new Set(items.map(waitingKey)).size).toBe(4);
  });

  it("shows an error until the person saw it or a later turn went well", () => {
    const failed = run([["history", { agents: { a: [result("a", 1, true)] } }]]);
    const [error] = waiting(failed);
    expect(error).toMatchObject({ kind: "error", agentId: "a", text: "limit" });
    expect(waiting(failed, [(error as { key: string }).key])).toEqual([]);
    expect(waiting(run([["envelope", result("a", 2, false)]], failed))).toEqual([]);
    const again = run([["envelope", result("a", 3, true)]], failed);
    expect(waiting(again, [(error as { key: string }).key])).toHaveLength(1);
  });
});

describe("the answers to a question card", () => {
  const { questions } = cardOf(
    agents(
      question("a", "q1", {
        questions: [
          { question: "One?", options: [{ label: "A" }, { label: "B" }], multiSelect: false },
          {
            question: "constructor",
            options: [{ label: "x, y" }, { label: "z" }],
            multiSelect: true,
          },
        ],
      }),
    ),
  ) as Card & { kind: "question" };

  it("are keyed by the question and join several choices in the order of the options", () => {
    expect(answersOf(questions, { chosen: [[1], [1, 0]], words: ["", " and w "] })).toEqual({
      "One?": "B",
      constructor: "x, y, z, and w",
    });
  });

  it("take own words instead of a choice", () => {
    expect(answersOf(questions, { chosen: [[], [0]], words: ["C", ""] })).toEqual({
      "One?": "C",
      constructor: "x, y",
    });
  });

  it("are missing while one question has none", () => {
    expect(answersOf(questions, { chosen: [[0], []], words: ["", "  "] })).toBeNull();
  });
});

describe("sending an answer", () => {
  const open = agents(permission("a", "p1"));
  const card = cardOf(open);
  const create = (
    state: () => LobbyState | null,
    outcome: Outcome = { kind: "done", reply: {} },
    live = true,
  ) => {
    const request = vi.fn(() => Promise.resolve(outcome));
    const images = { release: () => {} } as unknown as PersonaImages;
    const link = () => ({ phase: live ? ("live" as const) : ("waiting" as const), lobby: state() });
    return { request, workspace: new Workspace(images, request, link) };
  };
  const reply = (workspace: Workspace) => [...workspace.replies.values()];

  it("names the agent and the request, and adds words only if there are some", async () => {
    const { request, workspace } = create(() => open);
    await workspace.decide(card, false);
    expect(request).toHaveBeenLastCalledWith("permission_decision", {
      agent_id: "a",
      request_id: "p1",
      allow: false,
    });
    expect(reply(workspace)).toEqual([{ kind: "passed_on" }]);
    const second = create(() => open);
    second.workspace.remarks.set(JSON.stringify(["permission", "a", "p1"]), " because ");
    await second.workspace.decide(card, true);
    expect(second.request).toHaveBeenLastCalledWith("permission_decision", {
      agent_id: "a",
      request_id: "p1",
      allow: true,
      message: "because",
    });
  });

  it("sends nothing when the agent waits for something else by now", async () => {
    for (const state of [agents(permission("a", "p2")), agents(wire("a")), null]) {
      const { request, workspace } = create(() => state);
      await workspace.decide(card, true);
      expect(request).not.toHaveBeenCalled();
      expect(reply(workspace)).toEqual([]);
    }
  });

  it("sends nothing without a connection", async () => {
    const { request, workspace } = create(() => open, { kind: "done", reply: {} }, false);
    await workspace.decide(card, true);
    expect(request).not.toHaveBeenCalled();
  });

  it("sends an answer once, but lets the person try again after a refusal", async () => {
    const { request, workspace } = create(() => open);
    await Promise.all([workspace.decide(card, true), workspace.decide(card, false)]);
    await workspace.decide(card, false);
    expect(request).toHaveBeenCalledOnce();
    const refused = create(() => open, { kind: "refused", reason: "forbidden" });
    await refused.workspace.decide(card, true);
    await refused.workspace.decide(card, true);
    expect(refused.request).toHaveBeenCalledTimes(2);
  });

  it("declines a question without an answer", async () => {
    const state = agents(question("a", "q1"));
    const { request, workspace } = create(() => state);
    await workspace.answer(cardOf(state), null);
    expect(request).toHaveBeenCalledExactlyOnceWith("question_response", {
      agent_id: "a",
      request_id: "q1",
      answers: {},
      cancelled: true,
    });
  });
});

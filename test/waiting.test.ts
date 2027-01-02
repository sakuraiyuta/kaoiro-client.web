import { describe, expect, it, vi } from "vitest";
import type { PersonaImages } from "../src/personas.svelte";
import type { Outcome } from "../src/protocol/connection";
import { applyEvent, emptyLobby } from "../src/protocol/lobby";
import type { Json, LobbyState } from "../src/protocol/types";
import {
  answersOf,
  cardKey,
  cardStatus,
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

  it("takes the server's list for the dialog only while the state does not name it", () => {
    const listed = { agents: {}, requests: { a: [{ kind: "question" }] } };
    const { ext, ...rest } = question("a", "q1") as { ext: Json };
    const { session_capabilities: _, ...pending } = ext;
    const bare = { ...rest, type: "instruction_rejected", ext: pending };
    expect(waiting(agents(bare))).toEqual([]);
    const state = run([["action_marker_snapshot", listed]], agents(bare));
    expect(waiting(state)).toMatchObject([{ kind: "card", card: { requestId: "q1" } }]);
    expect(cardStatus(state, cardOf(state))).toBe("waiting");
    for (const named of [null, { supports_user_input_dialog: false }]) {
      const told = agents({ ...rest, ext: { ...ext, session_capabilities: named } });
      expect(waiting(run([["action_marker_snapshot", listed]], told))).toEqual([]);
    }
    expect(waiting(run([["action_marker_snapshot", listed]], agents(wire("a"))))).toEqual([]);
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

  it("has the oldest first in each group, and one without a time last", () => {
    const markers = (...rows: [string, number][]) =>
      rows.map(([id, second]) => ({ id, reason: "look", updated_at: at(second) }));
    const state = run(
      [
        ["history", { agents: { e: [result("e", 2, true)], z: [result("z", 1, true)] } }],
        [
          "action_marker_snapshot",
          {
            agents: { m: markers(["3", 3], ["1", 3]), n: markers(["2", 2]) },
            requests: { r: [{ kind: "permission_recovery" }] },
          },
        ],
      ],
      agents(
        permission("new", "p", { ts: at(9) }),
        permission("none", "p", { ts: undefined }),
        permission("b", "p", { ts: at(4) }),
        permission("a", "p", { ts: at(4) }),
        permission("old", "p", { ts: at(2) }),
      ),
    );
    const order = waiting(state).map((item) =>
      item.kind === "mark" ? `${item.agentId}${item.id}` : waitingKey(item),
    );
    const card = (id: string) => expect.stringContaining(`"agentId":"${id}"`) as unknown as string;
    expect(order).toEqual([
      card("old"),
      card("a"),
      card("b"),
      card("new"),
      card("none"),
      "recovery r",
      "n2",
      "m1",
      "m3",
      expect.stringMatching(/^error .*z/),
      expect.stringMatching(/^error .*e/),
    ]);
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

describe("whether a request still waits", () => {
  const { ext, ...rest } = question("a", "q1") as { ext: Json };
  const { session_capabilities: _, ...pending } = ext;
  const card = cardOf(agents(question("a", "q1")));
  const cut = (...envelopes: Json[]) => ({ ...agents(...envelopes), agentsIncomplete: true });

  it.each([
    ["the same request", agents(question("a", "q1")), "waiting"],
    ["another request", agents(question("a", "q2")), "over"],
    ["no request", agents(wire("a")), "over"],
    [
      "no connection of the agent",
      agents({ ...question("a", "q1"), state: "disconnected" }),
      "over",
    ],
    ["a complete list without the agent", agents(), "over"],
    ["a cut list without the agent", cut(), "unknown"],
    ["a cut list with another request", cut(question("a", "q2")), "over"],
    ["no list", null, "unknown"],
    ["the request without a word on the dialog", agents({ ...rest, ext: pending }), "unknown"],
    ["an unreadable request", agents(question("a", "", {})), "unknown"],
    ["the same id with other questions", agents(question("a", "q1", { ts: at(2) })), "unknown"],
  ])("with %s", (_, state, expected) => {
    expect(cardStatus(state, card)).toBe(expected);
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
    return { request, workspace: new Workspace(images, request, link, vi.fn()) };
  };
  const reply = (workspace: Workspace) => [...workspace.replies.values()].map(({ state }) => state);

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
    second.workspace.remarks.set(cardKey(card), " because ");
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

  it.each([
    ["left out by the server", { input: undefined, truncated: true }],
    ["cut", { truncated: true }],
    ["missing", { input: undefined }],
  ])("allows nothing whose input is %s, but denies it", async (_, change) => {
    const state = agents(permission("a", "p1", change));
    const { request, workspace } = create(() => state);
    await workspace.decide(cardOf(state), true);
    expect(request).not.toHaveBeenCalled();
    await workspace.decide(cardOf(state), false);
    expect(request).toHaveBeenCalledOnce();
  });

  it("allows only the input that was shown", async () => {
    const other = agents(permission("a", "p1", { input: { command: "rm" } }));
    const { request, workspace } = create(() => other);
    await workspace.decide(card, true);
    expect(request).not.toHaveBeenCalled();
    const empty = agents(permission("a", "p1", { input: {} }));
    const second = create(() => empty);
    await second.workspace.decide(cardOf(empty), true);
    expect(second.request).toHaveBeenCalledOnce();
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

describe("clearing a mark", () => {
  const mark = { kind: "mark", agentId: "w", id: "m1", reason: "call me", since: at(1) } as const;
  let answer: (outcome: Outcome) => void;
  const create = (live = true) => {
    const request = vi.fn(() => new Promise<Outcome>((resolve) => (answer = resolve)));
    const images = { release: () => {} } as unknown as PersonaImages;
    const link = () => ({ phase: live ? ("live" as const) : ("waiting" as const), lobby: null });
    return { request, workspace: new Workspace(images, vi.fn(), link, request) };
  };

  it("asks once, also after the server agreed", async () => {
    const { request, workspace } = create();
    const first = workspace.clearMark(mark);
    await workspace.clearMark(mark);
    answer({ kind: "done", reply: {} });
    await first;
    await workspace.clearMark(mark);
    expect(request).toHaveBeenCalledExactlyOnceWith("clear_action_marker", {
      agent_id: "w",
      id: "m1",
    });
    expect(workspace.markNotes.size).toBe(0);
  });

  it("notes a refusal", async () => {
    const { request, workspace } = create();
    const first = workspace.clearMark(mark);
    answer({ kind: "refused", reason: "unknown_action_marker" });
    await first;
    expect([...workspace.markNotes.values()]).toEqual([{ mark, refused: "unknown_action_marker" }]);
    expect(request).toHaveBeenCalledOnce();
  });

  it.each([{ kind: "refused", reason: "forbidden" }, { kind: "unconfirmed" }] as Outcome[])(
    "asks again only after the person closed the note: %o",
    async (outcome) => {
      const { request, workspace } = create();
      const first = workspace.clearMark(mark);
      answer(outcome);
      await first;
      await workspace.clearMark(mark);
      expect(request).toHaveBeenCalledOnce();
      expect(workspace.markNotes.size).toBe(1);
      workspace.markNotes.clear();
      void workspace.clearMark(mark);
      expect(request).toHaveBeenCalledTimes(2);
    },
  );

  it("notes an unknown outcome", async () => {
    const { workspace } = create();
    const first = workspace.clearMark(mark);
    answer({ kind: "unconfirmed" });
    await first;
    expect([...workspace.markNotes.values()]).toEqual([{ mark, refused: null }]);
  });

  it("leaves the next login alone when the answer comes after the logout", async () => {
    const { workspace } = create();
    const first = workspace.clearMark(mark);
    workspace.end();
    answer({ kind: "unconfirmed" });
    await first;
    expect(workspace.markNotes.size).toBe(0);
  });

  it("asks nothing without a connection", async () => {
    const { request, workspace } = create(false);
    await workspace.clearMark(mark);
    expect(request).not.toHaveBeenCalled();
  });
});

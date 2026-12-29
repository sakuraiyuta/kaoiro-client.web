import { beforeEach, describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { ja } from "../src/i18n/ja";
import { i18n } from "../src/i18n/index.svelte";
import type { Json, LobbyState } from "../src/protocol/types";
import { News, noticeOf } from "../src/ui/news";
import { waitingOf } from "../src/ui/waiting";
import { at, later, permission, question, result, wire } from "./envelope";
import { state, type Events } from "./fake-app.svelte";

const t = en.notices;
let news: News;
beforeEach(() => {
  i18n.locale = "en";
  news = new News();
});

const agents = (...rows: Json[]): Events[number] => [
  "snapshot",
  { agents: Object.fromEntries(rows.map((row) => [row.agent_id, row])) },
];
const envelope = (row: Json): Events[number] => ["envelope", row];
const HISTORY: Events[number] = ["history", { agents: {} }];
const mark = (id: string, more: Json = {}) => ({
  id,
  reason: "secret words",
  updated_at: at(1),
  ...more,
});
const marks = (agentId: string, ...rows: Json[]): Events[number] => [
  "action_marker_changed",
  { agent_id: agentId, markers: rows, requests: [] },
];
const recovery = (agentId: string): Events[number] => [
  "action_marker_changed",
  { agent_id: agentId, markers: [], requests: [{ kind: "permission_recovery" }] },
];
/** What is new, by the words that would be told. */
const look = (lobby: LobbyState, seen: string[] = []) =>
  news.look(lobby, waitingOf(lobby, new Set(seen))).map((item) => noticeOf(lobby, item, 1).title);
/** Looks after each of the events. */
const follow = (lobby: LobbyState, ...events: Events) =>
  events.map((event) => {
    lobby = state([event], lobby);
    return look(lobby);
  });

describe("what is new", () => {
  it("is nothing at the first look", () => {
    const lobby = state([
      HISTORY,
      agents(question("a", "q1"), permission("b", "p1")),
      marks("a", mark("m1")),
      envelope(result("c", 1, true)),
    ]);
    expect(look(lobby)).toEqual([]);
    expect(look(lobby)).toEqual([]);
  });

  it("is each kind once, by its id and not by what it says", () => {
    const lobby = state([HISTORY, agents(wire("a"), wire("b"))]);
    look(lobby);
    expect(
      follow(
        lobby,
        envelope(question("a", "q1")),
        envelope(question("a", "q1", { ts: at(9) })),
        envelope(question("a", "q2")),
        envelope(permission("a", "q2")),
        envelope(permission("b", "q2")),
        marks("a", mark("m1")),
        marks("a", mark("m1", { reason: "other", updated_at: at(5) })),
        marks("a", mark("m1"), mark("m2")),
        marks("b", mark("m1")),
      ),
    ).toEqual([
      ["A: question"],
      [],
      ["A: question"],
      ["A: permission"],
      ["B: permission"],
      ["A: asks for you"],
      [],
      ["A: asks for you"],
      ["B: asks for you"],
    ]);
  });

  it("is not what went out of sight and came back, also over a new connection", () => {
    const lobby = state([HISTORY, agents(question("a", "q1")), marks("b", mark("m1"))]);
    look(lobby);
    const away = wire("a", { state: "disconnected" });
    expect(
      follow(
        lobby,
        envelope(away),
        envelope(question("a", "q1")),
        marks("b"),
        marks("b", mark("m1")),
      ),
    ).toEqual([[], [], [], []]);
    expect(look(state([]))).toEqual([]);
    const next = state([
      HISTORY,
      agents(question("a", "q1"), question("c", "q9")),
      marks("b", mark("m1")),
    ]);
    expect(look(next)).toEqual(["C: question"]);
  });

  it("is an error only after every result that was seen", () => {
    const lobby = state([HISTORY, agents(wire("a"))]);
    look(lobby);
    const twice = { ...result("a", 5, true), seq: 2 };
    expect(
      follow(
        lobby,
        envelope(result("a", 3, true)),
        envelope(result("a", 3, true)),
        envelope(result("a", 1, true)),
        // A turn that ended well leaves the list as it was, and counts all the same.
        envelope(result("a", 5, false)),
        ["history_reset", { agent_id: "a" }],
        ["history_replay_envelope", { pane_agent_id: "a", envelope: result("a", 3, true) }],
        ["history_replay_envelope", { pane_agent_id: "a", envelope: result("a", 4, true) }],
        ["history_replay_envelope", { pane_agent_id: "a", envelope: result("a", 5, false) }],
        // The same time, and a later number.
        envelope(twice),
        envelope(twice),
      ),
    ).toEqual([
      ["A: ended with an error"],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      ["A: ended with an error"],
      [],
    ]);
  });

  it("knows a turn that ended well as the only change since the look before", () => {
    const lobby = state([HISTORY, agents(wire("a"))]);
    look(lobby);
    const [, , late] = follow(
      lobby,
      envelope(result("a", 5, false)),
      ["history_reset", { agent_id: "a" }],
      ["history_replay_envelope", { pane_agent_id: "a", envelope: result("a", 4, true) }],
    );
    expect(late).toEqual([]);
  });

  it("is not an error that the person has looked at, and the next one is", () => {
    const failed = state([HISTORY, agents(wire("a"))]);
    look(failed);
    const first = state([envelope(result("a", 1, true))], failed);
    const [item] = waitingOf(first, new Set());
    if (item?.kind !== "error") throw new Error("no error");
    expect(look(first, [item.key])).toEqual([]);
    expect(look(first)).toEqual([]);
    expect(look(state([envelope(result("a", 2, true))], first))).toEqual([
      "A: ended with an error",
    ]);
  });

  it("is never what has no id", () => {
    const lobby = state([HISTORY, agents(wire("a"), wire("b"))]);
    look(lobby);
    const unreadable = question("a", "q1", { questions: [] });
    const told = follow(lobby, recovery("b"), envelope(unreadable));
    expect(told).toEqual([[], []]);
    const last = state([recovery("b"), envelope(unreadable)], lobby);
    expect(waitingOf(last, new Set())).toHaveLength(2);
  });
});

describe("what is told", () => {
  it("names the agent, the kind and the number, and none of its words", () => {
    const lobby = state([
      HISTORY,
      agents(question("a", "q1"), permission("b", "p1")),
      marks("c", mark("m1")),
      envelope(result("d", 1, true)),
    ]);
    const items = waitingOf(lobby, new Set());
    const notices = items.map((item) => noticeOf(lobby, item, items.length));
    expect(notices.map(({ title, body }) => [title, body])).toEqual([
      ["A: question", t.body(4)],
      ["B: permission", t.body(4)],
      ["c: asks for you", t.body(4)],
      ["d: ended with an error", t.body(4)],
    ]);
    expect(items.map((item) => noticeOf(lobby, item, 4, true))).toEqual([
      { tag: "kaoiro:wait", title: "Action requested - A", body: "Waiting for an answer" },
      { tag: "kaoiro:wait", title: "Action requested - B", body: "Waiting for permission" },
      ...notices.slice(2),
    ]);
    expect(JSON.stringify(notices)).not.toMatch(/Which one|Bash|secret|limit/);
    expect(new Set(notices.map(({ tag }) => tag)).size).toBe(4);
    i18n.locale = "ja";
    expect(noticeOf(lobby, items[0]!, 4)).toMatchObject({
      tag: notices[0]!.tag,
      title: ja.notices.title("A", ja.notices.kinds.question!),
      body: ja.notices.body(4),
    });
  });
});

describe("questions for later", () => {
  const list = (...rows: Json[]): Events[number] => [
    "operator_questions_snapshot",
    { questions: rows },
  ];
  const put = (row: Json): Events[number] => [
    "operator_question_changed",
    { question: row, removed: [] },
  ];
  const UNAVAILABLE: Events[number] = ["operator_questions_snapshot", { unavailable: true }];
  const titles = (lobby: LobbyState, ...events: Events) => follow(lobby, ...events).map((t) => t);
  const ask = t.title("A", t.kinds.question!);

  it("tells nothing of the first known list of a login, whenever it comes", () => {
    const lobby = state([HISTORY, agents(wire("a"))]);
    expect(look(lobby)).toEqual([]);
    expect(titles(lobby, list(later("q")))).toEqual([[]]);
  });

  it("tells a new one, and one that comes back rewritten, with no text of it", () => {
    const lobby = state([HISTORY, agents(wire("a")), list()]);
    expect(look(lobby)).toEqual([]);
    expect(
      titles(
        lobby,
        put(later("q")),
        put(later("q", { delivery: "handed_over" })),
        put(later("q", { revision: 2 })),
      ),
    ).toEqual([[ask], [], [ask]]);
    const item = waitingOf(state([put(later("z"))], lobby), new Set()).find(
      ({ kind }) => kind === "question",
    )!;
    expect(JSON.stringify(noticeOf(lobby, item, 1))).not.toContain("Decide");
  });

  it("keeps what it saw through a list that cannot be read, while other kinds go on", () => {
    const lobby = state([HISTORY, agents(wire("a")), list(later("q"))]);
    look(lobby);
    expect(
      titles(
        lobby,
        UNAVAILABLE,
        envelope(permission("a", "p1")),
        list(later("q")),
        list(later("q"), later("r")),
      ),
    ).toEqual([[], [t.title("A", t.kinds.permission!)], [], [ask]]);
  });
});

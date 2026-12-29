import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/app.svelte";
import type { PushReply, TransportHandlers } from "../src/protocol/connection";
import { applyEvent, emptyLobby } from "../src/protocol/lobby";
import { askedBack, awaitsOperator } from "../src/protocol/questions";
import type { Json, OperatorQuestion } from "../src/protocol/types";
import type { LaterQuestions, Words } from "../src/questions.svelte";
import { answeredRow, askedRow, at, exchange, later as question, wire } from "./envelope";

interface Push {
  event: string;
  payload: Json;
  answer: (reply: PushReply) => void;
}
interface Transport {
  on: TransportHandlers;
  pushes: Push[];
}
const { transports } = vi.hoisted(() => ({ transports: [] as Transport[] }));
vi.mock("../src/protocol/channel", () => ({
  channelTransport: () => (_: string, on: TransportHandlers) => {
    const pushes: Transport["pushes"] = [];
    transports.push({ on, pushes });
    const push = (event: string, payload: Json) =>
      new Promise<PushReply>((answer) => pushes.push({ event, payload, answer }));
    return { push, offer: () => "sent", close: () => {} };
  },
}));

const LOGIN = "kaoiro-client-ng.login.";
const login = (id: string) => ({
  id,
  token: `token-${id}`,
  role: "operator",
  user: "x:y",
  approvedAt: Date.now(),
  receivedAt: Date.now(),
  expiresAt: Date.now() + 86_400_000,
});

const OPERATOR = { action_marker: "v1", operator_questions: "v1" };
const EXCHANGES = { ...OPERATOR, operator_question_exchanges: "v1" };

let app: App;
let stop: () => void;
let ticket: boolean;

const flush = () => vi.advanceTimersByTimeAsync(0);
const last = () => transports.at(-1)!;
const emit = (name: string, payload: object) => last().on.event(name, payload as Json);
const lobby = () => app.link.lobby!;
const questions = (): LaterQuestions => app.questions!;

const list = (...rows: unknown[]) => emit("operator_questions_snapshot", { questions: rows });
const changed = (row: unknown, removed: string[] = []) =>
  emit("operator_question_changed", { question: row, removed });
const unavailable = () => emit("operator_questions_snapshot", { unavailable: true });

function join(capabilities: Json = EXCHANGES): void {
  last().on.joined(capabilities);
  last().on.event("snapshot", { agents: { a: wire("a") } });
  vi.advanceTimersByTime(1_000);
}

/** A live connection with the questions q and r. */
async function live(capabilities: Json = EXCHANGES, ...rows: Json[]): Promise<void> {
  join(capabilities);
  list(...(rows.length > 0 ? rows : [question("q"), question("r")]));
}

/** Waits until the next attempt has its transport; it has to be joined before it times out. */
async function attempt(): Promise<void> {
  const count = transports.length;
  for (let waited = 0; waited < 200 && transports.length === count; waited += 1) {
    await vi.advanceTimersByTimeAsync(500);
  }
  expect(transports.length).toBeGreaterThan(count);
}

/** The next connection, up to and including its join. */
async function next(capabilities: Json = EXCHANGES): Promise<void> {
  await vi.advanceTimersByTimeAsync(2_000);
  join(capabilities);
}

const row = (id = "q"): OperatorQuestion => {
  const known = lobby().questions;
  if (known.kind !== "known") throw new Error("no list");
  return known.rows.get(id)!;
};
const words = (id = "q") => questions().wordsOf(id);

const pushes = (transport = last()) =>
  transport.pushes.filter(({ event }) => event.endsWith("_operator_question"));
const answerTo = async (push: Push, reply: PushReply) => {
  push.answer(reply);
  await flush();
};
const ok = (push: Push) => answerTo(push, { kind: "ok", reply: {} });
const refuse = (push: Push, reason: string) => answerTo(push, { kind: "error", reply: { reason } });
const miss = (push: Push) => answerTo(push, { kind: "timeout" });

/** Writes a comment and presses the answer button, and returns the push. */
function press(id = "q", comment = "go"): Push {
  questions().write(row(id), { comment });
  void questions().answer(row(id));
  return pushes().at(-1)!;
}
function pressAsk(id = "q", askText = "why?"): Push {
  questions().write(row(id), { askText });
  void questions().askBack(row(id));
  return pushes().at(-1)!;
}

beforeEach(async () => {
  vi.useFakeTimers();
  localStorage.clear();
  sessionStorage.clear();
  transports.length = 0;
  ticket = true;
  vi.stubGlobal("fetch", async () => {
    if (!ticket) throw new Error("offline");
    return new Response(JSON.stringify({ ticket: "t" }));
  });
  localStorage.setItem(`${LOGIN}1`, JSON.stringify(login("1")));
  app = new App();
  stop = app.start();
  await flush();
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the list of questions", () => {
  const known = () => lobby().questions as Extract<LobbyQuestions, { kind: "known" }>;
  type LobbyQuestions = ReturnType<typeof emptyLobby>["questions"];

  it("has three cases, and only the two events change it", async () => {
    join();
    expect(lobby().questions).toEqual({ kind: "unknown" });
    changed(question("q"));
    expect(lobby().questions).toEqual({ kind: "unknown" });
    list(question("q"));
    expect([...known().rows.keys()]).toEqual(["q"]);
    unavailable();
    expect(lobby().questions).toEqual({ kind: "unavailable" });
    changed(question("r"));
    expect(lobby().questions).toEqual({ kind: "unavailable" });
    list(question("r"));
    expect([...known().rows.keys()]).toEqual(["r"]);
  });

  it("keeps what a question says, with and without the parts that can be absent", async () => {
    await live(EXCHANGES, question("q", { exchanges: [exchange("so", "not_needed")] }));
    expect(row()).toEqual({
      id: "q",
      agentId: "a",
      roomId: "r1",
      roomName: "One",
      revision: 1,
      askedAt: at(1),
      content: {
        order: false,
        decision: "Decide q",
        background: "why",
        recommendation: "the first",
        waiting: false,
        meanwhile: "the rest",
        neededBy: "Friday",
        costOfChange: "small",
        options: [
          { label: "one", description: "1" },
          { label: "two", description: "2" },
        ],
      },
      state: "open",
      finalAt: null,
      withdrawReason: null,
      answer: null,
      delivery: null,
      exchanges: [{ text: "why so?", reply: "so", delivery: "not_needed" }],
    });
    const bare = {
      decision: "d",
      background: "b",
      recommendation: "r",
      waiting: true,
      meanwhile: "m",
    };
    changed(question("s", { content: bare }));
    expect(row("s").content).toEqual({
      ...bare,
      order: false,
      neededBy: null,
      costOfChange: null,
      options: [],
    });
    expect(row("s").exchanges).toEqual([]);
    expect(lobby().dropped).toBe(0);
  });

  const content = question("q").content as Json;
  it.each([
    ["no object", "x"],
    ["no id", question("", {})],
    ["no agent", question("b", { agent_id: "" })],
    ["no room", question("b", { room_id: 1 })],
    ["a room name that is no text", question("b", { room_name: 1 })],
    ["revision 0", question("b", { revision: 0 })],
    ["no time", question("b", { asked_at: null })],
    ["an unknown state", question("b", { state: "lost" })],
    ["an unknown delivery", question("b", { delivery: "sent" })],
    ["a final time that is no text", question("b", { final_at: 1 })],
    ["no decision", question("b", { content: { ...content, decision: 1 } })],
    ["no waiting", question("b", { content: { ...content, waiting: "yes" } })],
    ["a needed by of null", question("b", { content: { ...content, needed_by: null } })],
    ["an option without a label", question("b", { content: { ...content, options: [{}] } })],
    ["options that are no list", question("b", { content: { ...content, options: "x" } })],
    ["an answer without a time", question("b", { answer: { option: null, comment: "c" } })],
    ["an option 0 in the answer", question("b", { answer: { option: 0, comment: null, at: "t" } })],
    ["a broken exchange", question("b", { exchanges: [exchange(null, "sent")] })],
  ])("leaves out a question with %s, and keeps the others", async (_name, bad) => {
    await live(EXCHANGES, question("q"), bad as Json, question("r"));
    expect([...known().rows.keys()]).toEqual(["q", "r"]);
    expect(known().incomplete).toBe(true);
    expect(lobby().dropped).toBe(1);
  });

  it.each([
    ["a broken question", { question: question("q", { revision: 0 }), removed: [] }],
    ["no list of removed", { question: question("q"), removed: "r" }],
    ["a removed that is no text", { question: question("q"), removed: [1] }],
  ])("changes nothing for a change with %s", async (_name, payload) => {
    await live();
    const before = lobby().questions;
    emit("operator_question_changed", payload);
    expect(lobby().questions).toBe(before);
    expect(lobby().dropped).toBe(1);
  });

  it("puts a question in, and takes out the removed, also the one itself", async () => {
    await live();
    changed(question("s"), ["r"]);
    expect([...known().rows.keys()]).toEqual(["q", "s"]);
    changed(answeredRow("s"), ["s", "q"]);
    expect([...known().rows.keys()]).toEqual([]);
  });

  it("tells the asked back from those that wait for the operator", () => {
    const read = (value: Json) =>
      applyEvent(emptyLobby(), "operator_questions_snapshot", { questions: [value] });
    const first = (value: Json) => {
      const state = read(value).questions;
      return state.kind === "known" ? [...state.rows.values()][0]! : null!;
    };
    expect(awaitsOperator(first(question("q")))).toBe(true);
    expect(askedBack(first(askedRow("q")))).toBe(true);
    expect(awaitsOperator(first(askedRow("q")))).toBe(false);
    expect(awaitsOperator(first(question("q", { exchanges: [exchange("so")] })))).toBe(true);
    expect(awaitsOperator(first(answeredRow("q")))).toBe(false);
    expect(askedBack(first(answeredRow("q", { exchanges: [exchange(null)] })))).toBe(false);
  });
});

describe("what is sent", () => {
  const sent = () => pushes().map(({ event, payload }) => [event, payload]);
  const answer = { question_id: "q", revision: 1, version: "0" };

  it.each([
    ["an option alone", { option: 2 }, { option: 2 }],
    ["a comment alone", { comment: " yes " }, { question_comment: " yes " }],
    ["both", { option: 1, comment: "c" }, { option: 1, question_comment: "c" }],
    ["a blank comment beside an option", { option: 1, comment: " " }, { option: 1 }],
  ])("answers with %s", async (_name, draft, payload) => {
    await live();
    questions().write(row(), draft);
    void questions().answer(row());
    expect(sent()).toEqual([
      ["answer_operator_question", { ...answer, ...payload, knows_revisions: true }],
    ]);
  });

  it("does not know revisions for a server without asking back", async () => {
    await live(OPERATOR);
    press();
    expect(sent()).toEqual([["answer_operator_question", { ...answer, question_comment: "go" }]]);
    expect(questions().canAskBack(row("r"))).toBe(false);
  });

  it("sends nothing for nothing or blank text", async () => {
    await live();
    void questions().answer(row());
    void questions().askBack(row());
    questions().write(row(), { comment: "  ", askText: " " });
    void questions().answer(row());
    void questions().askBack(row());
    expect(sent()).toEqual([]);
  });

  it("asks back", async () => {
    await live();
    pressAsk();
    expect(sent()).toEqual([
      ["ask_back_operator_question", { ...answer, question_comment: "why?" }],
    ]);
  });

  it("asks back only a question that waits for the operator, three times at most", async () => {
    await live(EXCHANGES, askedRow("q"), question("r", { exchanges: [exchange("a")] }));
    expect(questions().canAskBack(row())).toBe(false);
    expect(questions().canAskBack(row("r"))).toBe(true);
    changed(question("r", { exchanges: [exchange("a"), exchange("b"), exchange("c")] }));
    expect(questions().canAskBack(row("r"))).toBe(false);
    expect(questions().sendable(row())).toBe(true);
  });

  it("answers a question that is asked back", async () => {
    await live(EXCHANGES, askedRow("q"));
    press();
    expect(sent()).toHaveLength(1);
  });

  it("needs a live connection, a known list, the question, open, and its revision", async () => {
    await live();
    const shown = row();
    expect(questions().sendable(shown)).toBe(true);
    unavailable();
    expect(questions().sendable(shown)).toBe(false);
    list(question("r"));
    expect(questions().sendable(shown)).toBe(false);
    list(question("q", { revision: 2 }));
    expect(questions().sendable(shown)).toBe(false);
    list(answeredRow("q"));
    expect(questions().sendable(shown)).toBe(false);
    list(question("q"));
    expect(questions().sendable(shown)).toBe(true);
    last().on.ended();
    expect(questions().sendable(shown)).toBe(false);
  });

  it.each([
    ["a viewer", {}],
    ["an operator of a server without questions", { action_marker: "v1" }],
  ])("is nothing for %s, before the join and after it", async (_name, capabilities) => {
    list(question("q"));
    join(capabilities);
    expect([app.link.phase, lobby().questions]).toEqual(["live", { kind: "unknown" }]);
    list(question("q"));
    changed(question("r"));
    expect(lobby().questions).toEqual({ kind: "unknown" });
  });
});

describe("what was written", () => {
  const draft = (id = "q") => questions().draft(row(id));

  it("stays while the dialog is closed and the connection is lost, one for each question", async () => {
    await live();
    questions().write(row(), { option: 2, comment: "c", askText: "a" });
    questions().write(row("r"), { comment: "other" });
    questions().show("q");
    questions().show(null);
    const q = row();
    last().on.ended();
    expect(questions().draft(q)).toMatchObject({ option: 2, comment: "c", askText: "a" });
    await next();
    expect(questions().draft(q)).toMatchObject({ option: 2, comment: "c", askText: "a" });
    list(question("q"), question("r"));
    expect(draft()).toMatchObject({ option: 2, comment: "c", askText: "a", rewritten: false });
    expect(draft("r").comment).toBe("other");
  });

  it.each([
    ["a change", () => changed(question("q", { revision: 2 }))],
    ["a whole list", () => list(question("q", { revision: 2 }))],
  ])("loses the option and says so when %s rewrites the question", async (_name, rewrite) => {
    await live();
    questions().write(row(), { option: 1, comment: "c", askText: "a" });
    rewrite();
    expect(draft()).toEqual({
      option: 0,
      order: [],
      comment: "c",
      askText: "a",
      revision: 2,
      rewritten: true,
    });
    questions().write(row(), { comment: "c2" });
    expect(draft().rewritten).toBe(false);
  });

  it("says a rewriting until the next press", async () => {
    await live();
    questions().write(row(), { comment: "c" });
    changed(question("q", { revision: 2 }));
    expect(draft().rewritten).toBe(true);
    void questions().answer(row());
    expect(draft().rewritten).toBe(false);
  });

  it("is not written on a question that is over", async () => {
    await live(EXCHANGES, answeredRow("q"));
    questions().write(row(), { comment: "late" });
    expect(draft().comment).toBe("");
  });

  it("says nothing of a rewriting if nothing was written", async () => {
    await live();
    questions().write(row(), { comment: "" });
    changed(question("q", { revision: 2 }));
    expect(draft().rewritten).toBe(false);
  });

  it("goes with the question, once the dialog is closed", async () => {
    await live();
    questions().write(row(), { comment: "c" });
    questions().write(row("r"), { comment: "c" });
    const kept = row();
    questions().show("q");
    list(question("s"));
    expect(questions().draft(kept).comment).toBe("c");
    expect(questions().draft(question("r") as never).comment).toBe("");
    questions().show(null);
    expect(questions().draft(kept).comment).toBe("");
  });

  it.each([
    ["written before", true],
    ["written only afterwards", false],
  ])("goes when the dialog closes, with an unavailable list: %s", async (_name, before) => {
    await live();
    const kept = row();
    if (before) questions().write(kept, { comment: "c" });
    questions().show("q");
    changed(question("s"), ["q"]);
    if (!before) questions().write(kept, { comment: "c" });
    unavailable();
    expect(questions().draft(kept).comment).toBe("c");
    questions().show(null);
    expect(questions().draft(kept).comment).toBe("");
  });

  it("stays if the question is there again before the dialog closes", async () => {
    await live();
    questions().write(row(), { comment: "c" });
    const kept = row();
    questions().show("q");
    list(question("r"));
    list(question("q"), question("r"));
    unavailable();
    questions().show(null);
    expect(questions().draft(kept).comment).toBe("c");
  });

  it("goes if a change removes the question, also from a list with a broken one", async () => {
    await live(EXCHANGES, question("q"), question("r"), {});
    questions().write(row(), { comment: "c" });
    const kept = row();
    changed(question("s"), ["q"]);
    expect(questions().draft(kept).comment).toBe("");
  });

  it("stays through an unavailable list and one with a broken question", async () => {
    await live();
    questions().write(row(), { comment: "c" });
    const kept = row();
    unavailable();
    list({}, question("r"));
    expect(questions().draft(kept).comment).toBe("c");
  });

  it.each([
    ["does not offer questions", { action_marker: "v1" }],
    ["has lost asking back alone", OPERATOR],
  ])("ends with a join that %s", async (_name, capabilities) => {
    await live();
    questions().write(row(), { comment: "c" });
    questions().show("q");
    const before = questions();
    const kept = row();
    last().on.ended();
    await next(capabilities);
    expect([before.draft(kept).comment, before.shown]).toEqual(["", null]);
    expect(questions()).not.toBe(before);
  });

  it("ends with a join that does not offer questions, and with the login", async () => {
    await live();
    questions().write(row(), { comment: "c" });
    const before = questions();
    const kept = row();
    last().on.ended();
    await next({ action_marker: "v1" });
    expect(before.draft(kept).comment).toBe("");
    expect(questions()).not.toBe(before);
    app.logOut();
    expect(app.questions).toBeNull();
  });
});

describe("a held question", () => {
  const events = {
    "another state": () => changed(answeredRow("q")),
    "another revision": () => changed(question("q", { revision: 2 })),
    "another number of exchanges": () => changed(askedRow("q")),
    "a change that removes it": () => changed(question("s"), ["q"]),
    "a whole list without it": () => list(question("r")),
  };

  const outcomes = {
    done: ok,
    question_final: (push: Push) => refuse(push, "question_final"),
    stale_revision: (push: Push) => refuse(push, "stale_revision"),
    already_asked_back: (push: Push) => refuse(push, "already_asked_back"),
    unknown_question: (push: Push) => refuse(push, "unknown_question"),
    question_change_unconfirmed: (push: Push) => refuse(push, "question_change_unconfirmed"),
    "no reply": miss,
  };

  const each = Object.entries(outcomes).flatMap(([outcome, settle]) =>
    Object.entries(events).map(([event, happen]) => [outcome, event, settle, happen] as const),
  );

  it.each(each)("after %s ends with %s, before the reply and after it", async (...one) => {
    const [, , settle, happen] = one;
    for (const eventFirst of [true, false]) {
      await live();
      const first = press();
      const count = transports.length;
      if (eventFirst) happen();
      else await settle(first);
      expect(questions().held("q")).toBe(true);
      if (eventFirst) await settle(first);
      else if (transports.length === count) happen();
      else {
        // After no reply the connection is replaced; the next list ends it.
        join();
        list(question("r"), question("q", { revision: 9 }));
      }
      expect(questions().held("q")).toBe(false);
      stop();
      app = new App();
      stop = app.start();
      await flush();
    }
  });

  it("has no second press, no asking back, and no writing", async () => {
    await live();
    press();
    void questions().answer(row());
    questions().write(row(), { comment: "new", askText: "a", option: 2 });
    void questions().askBack(row());
    expect(questions().draft(row())).toMatchObject({ comment: "go", askText: "", option: 0 });
    expect(pushes()).toHaveLength(1);
    questions().show("q");
    questions().show(null);
    expect(questions().held("q")).toBe(true);
    expect(questions().held("r")).toBe(false);
  });

  it.each([
    ["another question", () => changed(question("r", { revision: 2 }))],
    ["the delivery alone", () => changed(question("q", { delivery: "handed_over" }))],
    ["an unavailable list", () => unavailable()],
    ["a list that left it out as broken", () => list({}, question("r"))],
  ])("does not end with %s", async (_name, happen) => {
    await live();
    const first = press();
    await ok(first);
    happen();
    expect(questions().held("q")).toBe(true);
  });

  it("ends with a later list that has it, whatever is in it", async () => {
    await live();
    const first = press();
    await ok(first);
    await vi.advanceTimersByTimeAsync(5_000);
    await next();
    expect(questions().held("q")).toBe(true);
    list(question("q"), {});
    expect(questions().held("q")).toBe(false);
  });

  it("does not end with a broken list of a later connection, then ends with a whole one", async () => {
    await live();
    await ok(press());
    await vi.advanceTimersByTimeAsync(5_000);
    await next();
    list({}, question("r"));
    unavailable();
    expect(questions().held("q")).toBe(true);
    list(question("q"));
    expect(questions().held("q")).toBe(false);
  });

  it("ends on what was caught up before, although the list is unavailable then", async () => {
    await live();
    const first = press();
    changed(answeredRow("q"));
    unavailable();
    await ok(first);
    expect(questions().held("q")).toBe(false);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(transports).toHaveLength(1);
  });

  it("is not released before the outcome", async () => {
    await live();
    const first = press();
    changed(answeredRow("q"));
    expect(questions().held("q")).toBe(true);
    await ok(first);
    expect(questions().held("q")).toBe(false);
  });
});

describe("the new connections", () => {
  const made = () => transports.length - 1;

  it("is none if the list catches up in time", async () => {
    await live();
    await ok(press());
    await vi.advanceTimersByTimeAsync(4_999);
    changed(answeredRow("q"));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(made()).toBe(0);
    await refuse(press("r"), "question_final");
    changed(answeredRow("r"));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(made()).toBe(0);
  });

  it("is one if the event never comes, five seconds after the outcome", async () => {
    await live();
    const first = press();
    await vi.advanceTimersByTimeAsync(9_000);
    await ok(first);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(made()).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(made()).toBe(1);
    join();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(made()).toBe(1);
  });

  it("is one for two questions that wait, one after the other", async () => {
    await live();
    await ok(press("q"));
    await vi.advanceTimersByTimeAsync(2_000);
    await ok(press("r"));
    await vi.advanceTimersByTimeAsync(3_000);
    expect(made()).toBe(1);
    join();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(made()).toBe(1);
    expect([questions().held("q"), questions().held("r")]).toEqual([true, true]);
  });

  it.each([
    ["no reply", miss],
    ["an unconfirmed change", (push: Push) => refuse(push, "question_change_unconfirmed")],
  ])("is made at once after %s, and is the only one", async (_name, settle) => {
    await live();
    await ok(press("q"));
    const other = press("r");
    await settle(other);
    expect(made()).toBe(1);
    join();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(made()).toBe(1);
    expect(words("r")).toBe("unknown");
  });

  it("is only the usual one if the connection is lost by itself in the five seconds", async () => {
    await live();
    await ok(press());
    last().on.ended();
    await next();
    expect(made()).toBe(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(made()).toBe(1);
  });

  it("is not made after a refusal that was not taken", async () => {
    await live();
    await refuse(press(), "question_not_saved");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(made()).toBe(0);
  });
});

describe("the outcome", () => {
  const after = async (settle: (push: Push) => Promise<void>) => {
    await live();
    await settle(press());
  };

  it("takes out what was sent if it was done, and says so", async () => {
    await live();
    const first = press();
    await ok(first);
    expect(words()).toBe("sent");
    changed(answeredRow("q"));
    expect(questions().draft(row()).comment).toBe("");
    expect(words()).toBeNull();
  });

  it("says Sent also if the event came first", async () => {
    await live();
    const first = press();
    changed(answeredRow("q"));
    await ok(first);
    expect(words()).toBe("sent");
  });

  it.each([
    ["question_final", "final"],
    ["stale_revision", "rewritten"],
    ["already_asked_back", "askedBack"],
    ["unknown_question", "gone"],
  ])("keeps the draft and holds after %s", async (reason, said) => {
    await after((push) => refuse(push, reason));
    expect(words()).toBe(said);
    expect(questions().held("q")).toBe(true);
    expect(questions().draft(row()).comment).toBe("go");
  });

  it.each([
    ["ask_back_limit", "limit"],
    ["ask_back_unsupported", "unsupported"],
    ["question_too_large", "tooLarge"],
    ["question_not_saved", { reason: "question_not_saved" }],
    ["constructor", { reason: "constructor" }],
  ])("keeps the draft and does not hold after %s", async (reason, said) => {
    await after((push) => refuse(push, reason));
    expect(words()).toEqual(said as Words);
    expect(questions().held("q")).toBe(false);
    expect(questions().draft(row()).comment).toBe("go");
    questions().write(row(), { comment: "shorter" });
    expect(words()).toBeNull();
  });

  it("goes with the next press, and when the question changes", async () => {
    await live();
    await refuse(press(), "question_not_saved");
    void questions().answer(row());
    expect(words()).toBeNull();
    await refuse(pushes().at(-1)!, "question_not_saved");
    changed(question("q", { delivery: "handed_over" }));
    expect(words()).toBeNull();
  });

  it.each([
    ["unchanged", question("q"), "notSeen"],
    ["answered", answeredRow("q"), "unknown"],
    ["asked back", askedRow("q"), "unknown"],
    ["rewritten", question("q", { revision: 2 }), "unknown"],
  ])("after no reply, the next list says %s", async (_name, now, said) => {
    await live();
    await miss(press());
    expect([words(), questions().held("q")]).toEqual(["unknown", true]);
    await next();
    list(now);
    expect([words(), questions().held("q")]).toEqual([said, false]);
    expect(questions().draft(row()).comment).toBe("go");
  });

  it("says that the list does not show it until it does, and sends nothing by itself", async () => {
    await live();
    await miss(press());
    await next();
    list(question("q"));
    expect(words()).toBe("notSeen");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(pushes()).toEqual([]);
    changed(answeredRow("q"));
    expect(words()).toBe("unknown");
    expect(questions().sendable(row())).toBe(false);
  });

  it("takes the sent text of an asking back when the reply comes after the rewriting", async () => {
    await live();
    questions().write(row(), { comment: "for the answer", askText: "why?" });
    void questions().askBack(row());
    const first = pushes().at(-1)!;
    changed(question("q", { revision: 2, exchanges: [exchange("so")] }));
    await ok(first);
    expect(questions().draft(row())).toEqual({
      option: 0,
      order: [],
      comment: "for the answer",
      askText: "",
      revision: 2,
      rewritten: true,
    });
  });

  it("does not say rewritten when nothing is left to say it of", async () => {
    await live();
    const first = pressAsk();
    changed(question("q", { revision: 2 }));
    await ok(first);
    expect(questions().draft(row()).rewritten).toBe(false);
  });
});

describe("the want of the role", () => {
  it.each([
    ["before the change was stored", () => {}],
    ["after the change was stored", () => changed(answeredRow("q"))],
  ])("drops all that is kept at once, %s", async (_name, stored) => {
    await live();
    questions().write(row("r"), { comment: "other" });
    questions().show("q");
    const before = questions();
    const kept = row("r");
    const first = press();
    stored();
    const old = last();
    ticket = false;
    await refuse(first, "forbidden");
    expect(app.link.lobby).toBeNull();
    expect(app.link.capabilities).toEqual({});
    expect(before.shown).toBeNull();
    expect(before.draft(kept).comment).toBe("");
    expect(before.held("q")).toBe(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(app.link.lobby).toBeNull();
    expect(pushes(old)).toHaveLength(1);
    expect(app.questions).not.toBe(before);
    ticket = true;
    await attempt();
    join();
    list(question("q"));
    expect(app.link.phase).toBe("live");
    expect(questions().draft(row()).comment).toBe("");
  });

  it("leaves a viewer nothing after the next join", async () => {
    await live();
    await refuse(press(), "forbidden");
    await next({});
    expect(app.operator).toBe(false);
    expect(lobby().questions).toEqual({ kind: "unknown" });
  });

  it("is nothing for a connection that was replaced", async () => {
    await live();
    const first = press();
    last().on.ended();
    await next();
    list(question("q"));
    await refuse(first, "forbidden");
    expect(app.link.lobby).not.toBeNull();
    expect(transports).toHaveLength(2);
    expect(questions().draft(row()).comment).toBe("go");
  });
});

describe("the end of the login", () => {
  it.each([
    ["on its way", (first: Push) => first],
    [
      "in its five seconds",
      (first: Push) => {
        first.answer({ kind: "ok", reply: {} });
        return first;
      },
    ],
  ])("ends a press %s", async (_name, settle) => {
    await live();
    const before = questions();
    const first = settle(press());
    await flush();
    app.logOut();
    // Another login on the same page.
    sessionStorage.setItem(`${LOGIN}2`, JSON.stringify(login("2")));
    const again = app.start();
    await flush();
    join();
    list(question("q"));
    questions().write(row(), { comment: "of the next login" });
    const count = transports.length;
    await miss(first);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(transports).toHaveLength(count);
    expect(questions().draft(row()).comment).toBe("of the next login");
    expect([questions().held("q"), before.held("q"), before.wordsOf("q")]).toEqual([
      false,
      false,
      null,
    ]);
    again();
  });
});

describe("ordered answers", () => {
  const content = { ...(question("q").content as Json), order: true };
  const ordered = (more: Json = {}) => question("q", { content, ...more });
  const answer = { at: at(5), option: null, comment: null };
  const sent = {
    question_id: "q",
    version: "0",
    revision: 1,
    knows_revisions: true,
    knows_order: true,
  };

  it.each([
    ["false", { content: { ...content, order: false } }],
    ["text", { content: { ...content, order: "true" } }],
    ["no options", { content: { ...content, options: [] } }],
    ["missing options", { content: { ...content, options: undefined } }],
    ["ordinary", { content: question("q").content, answer: { ...answer, order: [1, 2] } }],
    ...["12", [], [1], [1, 2, 3], [1, 2, 2], [2, 2], [0, 1], [3, 1], [1.2, 2], ["1", 2]].map(
      (order) => [JSON.stringify(order), { answer: { ...answer, order } }] as const,
    ),
  ] as const)("drops %s in a snapshot and ignores it in a change", async (_, bad) => {
    await live(EXCHANGES, ordered(bad), question("r"));
    expect(row()).toBeUndefined();
    expect(row("r").id).toBe("r");
    expect(lobby().questions).toMatchObject({ incomplete: true });
    changed(ordered(bad), ["r"]);
    expect(lobby().dropped).toBe(2);
    expect(row("r").id).toBe("r");
  });

  it("keeps nulls, stray options, and counts outside the server's range", async () => {
    await live(
      EXCHANGES,
      ordered({ content: { ...content, order: null }, answer: { ...answer, order: null } }),
    );
    expect(row().content.order).toBe(false);
    expect(row().answer?.order).toBeNull();
    for (const size of [1, 7]) {
      const options = Array.from({ length: size }, (_, i) => ({
        label: String(i),
        description: "",
      }));
      const order = options.map((_, i) => size - i);
      changed(ordered({ content: { ...content, options }, answer: { ...answer, order } }));
      expect(row().answer?.order).toEqual(order);
    }
    changed(ordered({ state: "answered", answer: { ...answer, option: "bad", order: null } }));
    expect(row().answer).toEqual({ ...answer, order: null });
    expect(lobby().dropped).toBe(0);
  });

  it.each([
    [undefined, undefined],
    [null, null],
    [false, null],
    ["text", null],
    [{}, null],
    [{ id: "", title: "t" }, null],
    [{ id: 1, title: "t" }, null],
    [{ id: "m" }, "m"],
    [{ id: "m", title: 1 }, "m"],
    [{ id: "m", title: null }, "m"],
    [{ id: "m", title: "" }, "m"],
    [{ id: "m", title: "Title", extra: true }, "Title"],
  ] as const)("keeps a question with matter %j", async (matter, expected) => {
    await live(EXCHANGES, ordered({ matter }));
    expect(row().matter).toBe(expected);
    expect(lobby().dropped).toBe(0);
  });

  it.each(
    [[], [1], [2, 2], [0, 1], [1, 3], [1.5, 2], [2, 1, 3], [1, 2, 2]].map((order) => ({ order })),
  )("cannot submit $order, even directly", async ({ order }) => {
    await live(EXCHANGES, ordered());
    questions().write(row(), { order, comment: order.length ? "comment" : " " });
    await questions().answer(row());
    expect(pushes()).toEqual([]);
  });

  it.each([
    { order: [], comment: " yes ", extra: { question_comment: " yes " } },
    { order: [2, 1], comment: " ", extra: { order: [2, 1] } },
    { order: [1, 2], comment: " ok ", extra: { order: [1, 2], question_comment: " ok " } },
  ])("sends exactly $extra and clears only the answer", async ({ order, comment, extra }) => {
    await live(EXCHANGES, ordered({ matter: { id: "m", title: "Title" } }));
    questions().write(row(), { order, comment, option: 1, askText: "why" });
    void questions().answer(row());
    expect(pushes()[0]).toMatchObject({ event: "answer_operator_question" });
    expect(pushes()[0]!.payload).toEqual({ ...sent, ...extra });
    await ok(pushes()[0]!);
    expect(questions().draft(row())).toMatchObject({ comment: "", order: [], askText: "why" });
    expect(questions().held("q")).toBe(true);
    changed(ordered({ state: "answered", answer: { ...answer, ...extra } }));
    expect(questions().held("q")).toBe(false);
  });

  it("takes the pushed answer before success, without submitting twice", async () => {
    await live(EXCHANGES, ordered());
    const q = row();
    questions().write(q, { order: [2, 1] });
    const first = press();
    await questions().answer(q);
    expect(pushes()).toHaveLength(1);
    changed(ordered({ state: "answered", answer: { ...answer, order: [2, 1] } }));
    await ok(first);
    expect(questions().held("q")).toBe(false);
    expect(questions().draft(row()).order).toEqual([]);
    expect(row().answer?.order).toEqual([2, 1]);
  });

  it("keeps an order through asking back, temporary loss and a reconnect", async () => {
    await live(EXCHANGES, ordered(), question("r"));
    const q = row();
    questions().write(q, { order: [2], comment: "go" });
    questions().write(row("r"), { option: 1 });
    const push = pressAsk();
    expect(push.payload).toEqual({
      version: "0",
      question_id: "q",
      revision: 1,
      question_comment: "why?",
    });
    changed(ordered({ exchanges: [exchange(null)] }));
    await ok(push);
    unavailable();
    expect(questions().draft(q)).toMatchObject({ order: [2], comment: "go", askText: "" });
    last().on.ended();
    await next();
    list(ordered(), question("r"));
    expect(questions().draft(row()).order).toEqual([2]);
    expect(questions().draft(row("r")).option).toBe(1);
    changed(question("r"), ["q"]);
    expect(questions().draft(q).order).toEqual([]);
  });

  it.each(["change", "snapshot", "reconnect"])(
    "forgets only numbers on a rewrite by %s",
    async (method) => {
      await live(EXCHANGES, ordered());
      questions().write(row(), { order: [2] });
      const rewrite = async (q: Json) => {
        if (method === "reconnect") {
          last().on.ended();
          await attempt();
          join();
        }
        if (method === "change") changed(q);
        else list(q);
      };
      await rewrite(question("q", { revision: 2 }));
      expect(questions().draft(row())).toMatchObject({ order: [], rewritten: true });
      questions().write(row(), { option: 1, comment: "c", askText: "a" });
      await rewrite(ordered({ revision: 3 }));
      expect(questions().draft(row())).toMatchObject({
        option: 0,
        comment: "c",
        askText: "a",
        rewritten: true,
      });
    },
  );

  it("does not send either form without exchanges", async () => {
    await live(OPERATOR, ordered());
    for (const order of [[], [1, 2]]) {
      questions().write(row(), { order, comment: "go" });
      await questions().answer(row());
    }
    expect(pushes()).toEqual([]);
  });

  it.each([
    ["order_unsupported", "noOrder"],
    ["invalid_answer", "invalidAnswer"],
  ])("unlocks and keeps the draft after %s", async (reason, message) => {
    await live(EXCHANGES, ordered());
    questions().write(row(), { order: [2, 1] });
    await refuse(press("q", "\u200b"), reason!);
    expect(words()).toBe(message);
    expect(questions().held("q")).toBe(false);
    expect(questions().draft(row())).toMatchObject({ order: [2, 1], comment: "\u200b" });
  });

  it("does not repeat a timed out answer on the next connection", async () => {
    await live(EXCHANGES, ordered());
    questions().write(row(), { order: [2, 1] });
    await miss(press());
    await attempt();
    await live(EXCHANGES, ordered());
    expect(pushes()).toEqual([]);
    expect(questions().draft(row()).order).toEqual([2, 1]);
  });
});

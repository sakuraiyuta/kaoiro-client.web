import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en, type Messages } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { ja } from "../src/i18n/ja";
import type { Outcome } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { waitingOf } from "../src/ui/waiting";
import { answeredRow, askedRow, later, permission, question, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";

const t = en.cards;
const request = vi.fn<(event: string, payload: Json) => Promise<Outcome>>();
const DONE: Outcome = { kind: "done", reply: {} };

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  request.mockReset();
  request.mockResolvedValue(DONE);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

const agents = (...rows: Json[]): Events[number] => [
  "snapshot",
  { agents: Object.fromEntries(rows.map((row) => [row.agent_id, row])) },
];
const ROOMS: Events[number] = [
  "rooms_snapshot",
  { rooms: [{ id: "r1", name: "One" }], memberships: { a: "r1" } },
];
const list = (...rows: Json[]): Events[number] => [
  "operator_questions_snapshot",
  { questions: rows },
];
const goesOn: Events[number] = ["envelope", wire("a", { state: "thinking" })];
const cut = permission("a", "p1", { input: undefined, truncated: true });
const CAPABILITIES = { operator_questions: "v1", operator_question_exchanges: "v1" };

function open(row: Json, { hash = "#/", more = [] as Events } = {}) {
  const events: Events = [agents(row), ROOMS, ["history", { agents: {} }], ...more];
  const fake = new FakeApp(hash, events, CAPABILITIES, request);
  render(Root, { app: fake.app });
  return fake;
}
const offline = (fake: FakeApp) => {
  fake.link = { ...fake.link, phase: "waiting" };
};
const dialog = () => document.querySelector<HTMLElement>("dialog[data-waiting-card]")!;
const inCard = () => within(dialog());
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const press = (name: string) => fireEvent.click(button(name));
const status = () => inCard().getByRole("status").textContent!;
const answerFirst = async () => {
  await press(en.waiting.answer);
  await fireEvent.click(screen.getByLabelText(/First/));
  await press(t.answer);
};
/** Whether the card has the mark and the line of a stopped agent. */
const stopped = () => [
  dialog().querySelector("header .mark") !== null,
  inCard().queryByText(t.stops) !== null,
];
const BOTH = [true, true];
const NEITHER = [false, false];

describe("the words of the cards", () => {
  it("are those of the spec in both languages", () => {
    const words = ({ cards }: Messages) => [
      cards.answer,
      cards.declined,
      cards.declinedOnly,
      cards.incomplete(1, true),
      cards.incomplete(1, false),
      cards.incomplete(2, true),
      cards.ownWords,
      cards.orOwnWords,
      cards.onlyOne,
      cards.ownWordsToo,
      cards.write("A"),
    ];
    expect(words(en)).toEqual([
      "Send this answer",
      "You declined to answer. That was passed on to the agent's computer. The agent has not gone on yet.",
      "You declined to answer. That was passed on to the agent's computer. It is not known whether it counted.",
      "To send, answer the question.",
      "To send, answer the question.",
      "To send, answer every question.",
      "In your own words",
      "Or write your own answer",
      "Choosing an option clears your words, and writing clears the choice.",
      "Your own words, with or without a choice",
      "Open conversation with A",
    ]);
    expect(words(ja)).toEqual([
      "この内容で回答",
      "回答しないことをホストに伝えました。エージェントはまだ動き出していません。",
      "回答しないことはホストに伝えました。反映されたかどうかは分かりません。",
      "選択するか入力すると、回答できます。",
      "入力すると、回答できます。",
      "すべての質問で選択または入力すると、回答できます。",
      "自由に入力して回答",
      "または自由に入力して回答",
      "選択肢を選ぶと入力は消え、入力すると選択は外れます。",
      "自由に入力 (選択と併用できます)",
      "A との会話を開く",
    ]);
  });
});

describe("the line that the agent waits", () => {
  it.each([
    ["on its way", () => new Promise<Outcome>(() => {}), () => en.composer.sending, NEITHER],
    ["passed on", async () => DONE, () => t.passedOn, NEITHER],
    ["lost", async (): Promise<Outcome> => ({ kind: "unconfirmed" }), () => t.unconfirmed, BOTH],
    [
      "refused",
      async (): Promise<Outcome> => ({ kind: "refused", reason: "x" }),
      () => en.composer.refused(i18n.reason("x")),
      BOTH,
    ],
  ])("stands with the mark only while the card can be sent: %s", async (_, outcome, said, left) => {
    request.mockImplementation(outcome);
    open(question("a", "q1"));
    await press(en.waiting.answer);
    expect(stopped()).toEqual(BOTH);
    await fireEvent.click(screen.getByLabelText(/First/));
    await press(t.answer);
    await vi.waitFor(() => expect(status()).toContain(said()));
    expect(stopped()).toEqual(left);
  });

  it.each([
    ["the connection is lost", (fake: FakeApp) => offline(fake)],
    ["the agent goes on", (fake: FakeApp) => fake.push(goesOn)],
    [
      "it is not known",
      (fake: FakeApp) =>
        fake.push(["snapshot", { agents: { b: wire("b") }, snapshot_incomplete: true }]),
    ],
    [
      "the same id has other content",
      (fake: FakeApp) =>
        fake.push(["envelope", question("a", "q1", { questions: [OTHER_QUESTION] })]),
    ],
  ])("goes with the mark when %s", async (_, change) => {
    const fake = open(question("a", "q1"));
    await press(en.waiting.answer);
    expect(stopped()).toEqual(BOTH);
    change(fake);
    await tick();
    expect(stopped()).toEqual(NEITHER);
  });

  it("goes when the connection is lost after a lost reply", async () => {
    request.mockResolvedValue({ kind: "unconfirmed" });
    const fake = open(question("a", "q1"));
    await answerFirst();
    await vi.waitFor(() => expect(status()).toContain(t.unconfirmed));
    expect(stopped()).toEqual(BOTH);
    offline(fake);
    await tick();
    expect(stopped()).toEqual(NEITHER);
  });

  it("stays when only allowing is off", async () => {
    open(cut);
    await press(en.waiting.look);
    expect(button(t.allow).disabled).toBe(true);
    expect(button(t.deny).disabled).toBe(false);
    expect(stopped()).toEqual(BOTH);
  });

  it("leaves an open card whose request changes, and is on the card opened again", async () => {
    const fake = open(permission("a", "p1"));
    await press(en.waiting.look);
    fake.push(["envelope", cut]);
    await tick();
    expect(stopped()).toEqual(NEITHER);
    await fireEvent(dialog(), new Event("close"));
    await press(en.waiting.look);
    expect(button(t.allow).disabled).toBe(true);
    expect(stopped()).toEqual(BOTH);
  });
});

const OTHER_QUESTION = {
  question: "Which one?",
  header: "Choice",
  multiSelect: false,
  options: [{ label: "Different" }, { label: "Second" }],
};

/** Which of the words of a passed on decline the card says. */
const declines = () =>
  [t.declined, t.declinedOnly].filter((text) => inCard().queryByText(text) !== null);
const decline = async () => {
  await press(en.waiting.answer);
  await press(t.decline);
};

describe("a decline", () => {
  it("is named while the agent waits, after it went on and without a connection", async () => {
    const fake = open(question("a", "q1"));
    await decline();
    await inCard().findByText(t.declined);
    expect(declines()).toEqual([t.declined]);
    expect(inCard().queryByText(t.passedOn)).toBeNull();
    offline(fake);
    await tick();
    expect(declines()).toEqual([t.declinedOnly]);
    fake.link = { ...fake.link, phase: "live" };
    fake.push(goesOn);
    await tick();
    expect(declines()).toEqual([t.declinedOnly]);
    expect(inCard().queryByText(t.passedOnOnly)).toBeNull();
  });

  it.each([
    ["was lost", { kind: "unconfirmed" } as Outcome, () => t.unconfirmed],
    [
      "was refused",
      { kind: "refused", reason: "x" } as Outcome,
      () => en.composer.refused(i18n.reason("x")),
    ],
  ])("is not named when the reply %s", async (_, outcome, said) => {
    request.mockResolvedValue(outcome);
    const fake = open(question("a", "q1"));
    await decline();
    await vi.waitFor(() => expect(status()).toContain(said()));
    expect(declines()).toEqual([]);
    fake.push(goesOn);
    await tick();
    expect(declines()).toEqual([]);
  });

  it("is named only for the last send", async () => {
    request.mockResolvedValueOnce({ kind: "unconfirmed" });
    const fake = open(question("a", "q1"));
    await decline();
    await vi.waitFor(() => expect(status()).toContain(t.unconfirmed));
    await fireEvent.click(screen.getByLabelText(/First/));
    await press(t.answer);
    await inCard().findByText(t.passedOn);
    expect(declines()).toEqual([]);
    fake.push(goesOn);
    await tick();
    expect(inCard().getByText(t.passedOnOnly)).toBeTruthy();
    expect(declines()).toEqual([]);
  });

  it("is named when an answer before it was lost", async () => {
    request.mockResolvedValueOnce({ kind: "unconfirmed" });
    open(question("a", "q1"));
    await answerFirst();
    await vi.waitFor(() => expect(status()).toContain(t.unconfirmed));
    await press(t.decline);
    await inCard().findByText(t.declined);
  });

  it.each([DONE, { kind: "unconfirmed" }, { kind: "refused", reason: "x" }] as Outcome[])(
    "distinguishes a decline for changed content while sending and after $kind",
    async (outcome) => {
      let finish!: (reply: Outcome) => void;
      request.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
      const fake = open(question("a", "q1"));
      await decline();
      expect(status()).toContain(en.composer.sending);
      /** Opens the card of the request that the agent holds open now. */
      const reopen = async (row: Json) => {
        await fireEvent(dialog(), new Event("close"));
        fake.push(["envelope", row]);
        const [first] = waitingOf(fake.link.lobby!, new Set());
        if (first?.kind !== "card") throw new Error("no card");
        fake.workspace.card = first.card;
        await tick();
      };
      await reopen(question("a", "q1", { questions: [OTHER_QUESTION] }));
      expect(status().trim()).toBe(t.earlierDecline);
      finish(outcome);
      await vi.waitFor(() =>
        expect([...fake.workspace.replies.values()][0]?.state.kind).toBe(
          outcome.kind === "done" ? "passed_on" : outcome.kind,
        ),
      );
      expect(status().trim()).toBe(outcome.kind === "refused" ? "" : t.earlierDecline);
      expect(declines()).toEqual([]);
      await reopen(question("a", "q2"));
      expect(status().trim()).toBe("");
    },
  );

  it("is not what a denied permission says", async () => {
    open(permission("a", "p1"));
    await press(en.waiting.look);
    await press(t.deny);
    await inCard().findByText(t.passedOn);
    expect(declines()).toEqual([]);
  });

  it("is not remembered by a page that loads again", async () => {
    open(question("a", "q1"));
    await decline();
    await inCard().findByText(t.declined);
    cleanup();
    open(question("a", "q1"));
    await press(en.waiting.answer);
    expect(declines()).toEqual([]);
    expect(status().trim()).toBe("");
  });
});

describe("what is missing before an answer can be sent", () => {
  const two = {
    questions: ["One?", "Two?"].map((text) => ({
      question: text,
      header: "",
      multiSelect: false,
      options: [{ label: "First" }, { label: "Second" }],
    })),
  };

  it("is said for one question, until it is answered", async () => {
    open(question("a", "q1"));
    await press(en.waiting.answer);
    expect(inCard().getByText(t.incomplete(1, true))).toBeTruthy();
    await fireEvent.click(screen.getByLabelText(/First/));
    expect(inCard().queryByText(t.incomplete(1, true))).toBeNull();
  });

  const open1 = { question: "Free?", header: "", multiSelect: false, options: [] };

  it.each([
    ["one question with options", {}, ja.cards.incomplete(1, true)],
    ["one question without options", { questions: [open1] }, ja.cards.incomplete(1, false)],
    ["several questions", two, ja.cards.incomplete(2, true)],
  ])("names in Japanese how to answer %s", async (_, more, words) => {
    i18n.locale = "ja";
    open(question("a", "q1", more));
    await press(ja.waiting.answer);
    expect(inCard().getByText(words)).toBeTruthy();
  });

  it("is said for several questions, until all are answered", async () => {
    open(question("a", "q1", two));
    await press(en.waiting.answer);
    const [first, second] = screen.getAllByLabelText(/First/);
    expect(inCard().getByText(t.incomplete(2, true))).toBeTruthy();
    await fireEvent.click(first!);
    expect(inCard().getByText(t.incomplete(2, true))).toBeTruthy();
    await fireEvent.click(second!);
    expect(inCard().queryByText(t.incomplete(2, true))).toBeNull();
  });
});

describe("the field for own words", () => {
  const options = [{ label: "First" }, { label: "Second" }];
  const three = {
    questions: [
      { question: "One of them?", header: "", multiSelect: false, options },
      { question: "Several?", header: "", multiSelect: true, options },
      { question: "Free?", header: "", multiSelect: false, options: [] },
    ],
  };
  const sets = () => [...dialog().querySelectorAll("fieldset")];
  const field = (set: Element) => set.querySelector("textarea")!;
  /** The name of each field and the sentence that comes with it. */
  const named = () =>
    sets().map((set) => {
      const about = field(set).getAttribute("aria-describedby");
      return [
        set.querySelector("label.own")!.textContent!.trim(),
        about === null ? null : document.getElementById(about)!.textContent,
      ];
    });

  it("says what else it goes with, and the sentence only for one choice", async () => {
    open(question("a", "q1", three));
    await press(en.waiting.answer);
    expect(named()).toEqual([
      [t.orOwnWords, t.onlyOne],
      [t.ownWordsToo, null],
      [t.ownWords, null],
    ]);
    expect(inCard().getAllByText(t.onlyOne)).toHaveLength(1);
  });

  it("keeps to what the words say: one or the other, or both", async () => {
    open(question("a", "q1", three));
    await press(en.waiting.answer);
    const [one, several, free] = sets();
    const first = (set: Element) => within(set as HTMLElement).getByLabelText(/First/);
    await fireEvent.click(first(one!));
    await fireEvent.input(field(one!), { target: { value: "" } });
    expect((first(one!) as HTMLInputElement).checked).toBe(true);
    await fireEvent.input(field(one!), { target: { value: "x" } });
    expect((first(one!) as HTMLInputElement).checked).toBe(false);
    await fireEvent.click(first(one!));
    expect(field(one!).value).toBe("");
    await fireEvent.click(first(several!));
    await fireEvent.input(field(several!), { target: { value: "y" } });
    await fireEvent.input(field(free!), { target: { value: "z" } });
    await press(t.answer);
    expect(request).toHaveBeenCalledExactlyOnceWith("question_response", {
      agent_id: "a",
      request_id: "q1",
      answers: { "One of them?": "First", "Several?": "First, y", "Free?": "z" },
    });
  });
});

describe("the link to the conversation", () => {
  const link = () => dialog().querySelector("footer a")?.textContent?.trim() ?? null;

  it("opens the conversation of a request card in each of its states", async () => {
    let answer = (_: Outcome) => {};
    request.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const fake = open(question("a", "q1"));
    await press(en.waiting.answer);
    const words = t.write("A");
    expect(link()).toBe(words);
    await fireEvent.click(screen.getByLabelText(/First/));
    await press(t.answer);
    expect(status()).toContain(en.composer.sending);
    expect(link()).toBe(words);
    answer(DONE);
    await inCard().findByText(t.passedOn);
    expect(link()).toBe(words);
    fake.push(goesOn);
    await inCard().findByText(t.over);
    expect(link()).toBe(words);
    fake.push(["envelope", question("a", "q1", { questions: [OTHER_QUESTION] })]);
    await inCard().findByText(t.unknown);
    expect(link()).toBe(words);
    offline(fake);
    await inCard().findByText(t.offline);
    expect(link()).toBe(words);
  });

  it.each([
    ["waits", "soft", t.write("A")],
    ["was asked back", "asked", t.write("A")],
    ["is over", "over", en.waiting.talk],
  ])("is on a question for later that %s", async (_, id, words) => {
    const more = [list(later("soft"), askedRow("asked"), answeredRow("over"))];
    const fake = open(wire("a"), { more });
    fake.questions.show(id);
    await tick();
    expect(link()).toBe(words);
  });

  it("is on a question for later that left the list", async () => {
    const fake = open(wire("a"), { more: [list(later("soft"))] });
    fake.questions.show("soft");
    await tick();
    fake.push(list());
    await inCard().findByText(en.later.words.gone);
    expect(link()).toBe(t.write("A"));
  });

  it("is not on a request card while that conversation is open", async () => {
    const fake = open(question("a", "q1"), { hash: "#/agent/a" });
    const [first] = waitingOf(fake.link.lobby!, new Set());
    if (first?.kind !== "card") throw new Error("no card");
    fake.workspace.card = first.card;
    await tick();
    expect(dialog()).not.toBeNull();
    expect(link()).toBeNull();
  });

  it("is not on a question for later while that conversation is open", async () => {
    const fake = open(wire("a"), { hash: "#/agent/a", more: [list(later("soft"))] });
    fake.questions.show("soft");
    await tick();
    expect(dialog()).not.toBeNull();
    expect(link()).toBeNull();
  });
});

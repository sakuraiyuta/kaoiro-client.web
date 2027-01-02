import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { waitingKey, waitingOf } from "../src/ui/waiting";
import {
  answeredRow,
  askedRow,
  at,
  exchange,
  later,
  permission,
  question,
  result,
  wire,
} from "./envelope";
import { FakeApp, state, type Events } from "./fake-app.svelte";
import { watch } from "./watch.svelte";

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const t = en.waiting;
const CAPABILITIES = { action_marker: "v1", matters: "v1", operator_questions: "v1" };

const agents = (...rows: Json[]): Events[number] => [
  "snapshot",
  { agents: Object.fromEntries(rows.map((row) => [row.agent_id, row])) },
];
const rooms = (memberships: Json = { a: "r1", b: "r2" }): Events[number] => [
  "rooms_snapshot",
  {
    rooms: [
      { id: "lobby", name: null },
      { id: "r1", name: "One" },
      { id: "r2", name: "Two" },
    ],
    memberships,
  },
];
const list = (...rows: Json[]): Events[number] => [
  "operator_questions_snapshot",
  { questions: rows },
];
const UNAVAILABLE: Events[number] = ["operator_questions_snapshot", { unavailable: true }];
const BASE: Events = [agents(wire("a"), wire("b")), rooms(), ["history", { agents: {} }]];

const stoppedRow = (id: string, more: Json = {}) =>
  later(id, {
    content: { ...(later(id).content as Json), waiting: true },
    ...more,
  });

function open(events: Events, hash = "#/", capabilities: Json = CAPABILITIES) {
  const fake = new FakeApp(hash, [...BASE, ...events], capabilities);
  render(Root, { app: fake.app });
  return fake;
}
const paper = () => document.querySelector<HTMLElement>(".waits section");
const titles = (root: ParentNode = document) =>
  [...root.querySelectorAll(".waits li .title")].map((title) => title.textContent);
const marks = () =>
  [...document.querySelectorAll(".waits li")].map((item) =>
    item.querySelector("strong")?.textContent?.trim(),
  );
const columns = () => document.querySelector(".home, .desk")!.classList.contains("waiting");

describe("the order of what waits", () => {
  it("has requests, stopped questions, marks, other questions and errors, the oldest first", () => {
    const lobby = state([
      ["history", { agents: {} }],
      agents(permission("p", "p1"), question("c", "q1")),
      [
        "action_marker_changed",
        { agent_id: "a", markers: [{ id: "m", reason: "x", updated_at: at(1) }], requests: [] },
      ],
      ["envelope", result("e", 1, true)],
      list(
        later("later", { asked_at: at(5) }),
        later("first", { asked_at: at(2) }),
        later("b-same", { asked_at: at(3) }),
        later("a-same", { asked_at: at(3) }),
        stoppedRow("stop-late", { asked_at: at(6) }),
        stoppedRow("stop-early", { asked_at: at(4) }),
        askedRow("asked"),
        answeredRow("over"),
      ),
    ]);
    const keys = waitingOf(lobby, new Set()).map((item) =>
      item.kind === "question" ? item.question.id : item.kind,
    );
    expect(keys).toEqual([
      "card",
      "card",
      "stop-early",
      "stop-late",
      "mark",
      "first",
      "a-same",
      "b-same",
      "later",
      "error",
    ]);
    const all = waitingOf(lobby, new Set()).map(waitingKey);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe("the list of what waits", () => {
  it("has a question as an entry, with what stops in red", async () => {
    const fake = open([list(later("soft"), stoppedRow("hard", { agent_id: "b" }))]);
    expect(titles()).toEqual(["Decide hard", "Decide soft"]);
    expect(marks()).toEqual([t.stopped, t.kinds.question]);
    const [hard, soft] = [...document.querySelectorAll<HTMLElement>(".waits li")];
    expect(hard!.querySelector("strong")!.dataset.level).toBe("stopped");
    expect(soft!.querySelector("strong")!.dataset.level).toBe("attention");
    expect(hard!.textContent).not.toContain(t.neededBy);
    expect(soft!.textContent).toContain(`${t.neededBy} Friday`);
    expect(soft!.textContent).toContain("A");
    expect(soft!.textContent).toContain("One");
    await fireEvent.click(within(soft!).getByRole("button", { name: t.answer }));
    expect(fake.questions.shown).toBe("soft");
    expect(screen.getAllByText(t.title(2))).toHaveLength(1);
    expect(screen.getByText(t.count(2))).toBeTruthy();
    expect(screen.getAllByText(t.stoppedCount(1)).length).toBeGreaterThan(0);
    expect(document.title).toBe(`(2) ${en.appName}`);
  });

  it("has those asked back below, without a mark and in no number", async () => {
    const fake = open([
      list(
        askedRow("newer"),
        later("older-asked", { exchanges: askedRow("x").exchanges, asked_at: at(0) }),
      ),
    ]);
    expect(screen.getByRole("heading", { name: t.askedBack })).toBeTruthy();
    expect(titles()).toEqual(["Decide older-asked", "Decide newer"]);
    expect(marks()).toEqual([undefined, undefined]);
    expect(screen.queryByText(t.count(2))).toBeNull();
    expect(screen.getByRole("heading", { name: t.title(0) })).toBeTruthy();
    expect(document.title).toBe(en.appName);
    expect(columns()).toBe(true);
    await fireEvent.click(screen.getAllByRole("button", { name: t.open })[0]!);
    expect(fake.questions.shown).toBe("older-asked");
  });

  it("has the paper and the column at a desk with an asked back question alone", () => {
    open([list(askedRow("x"))], "#/desk/r1");
    expect(titles()).toEqual(["Decide x"]);
    expect(columns()).toBe(true);
    expect(document.title).toBe(en.appName);
  });

  it("has one line while the list cannot be read, on the list of desks only", async () => {
    open([UNAVAILABLE]);
    expect(screen.getByText(t.questionsUnreadable)).toBeTruthy();
    expect(columns()).toBe(true);
    expect(document.title).toBe(en.appName);
    cleanup();
    open([UNAVAILABLE], "#/desk/r1");
    expect(screen.queryByText(t.questionsUnreadable)).toBeNull();
    expect(paper()).toBeNull();
    expect(columns()).toBe(false);
  });

  it.each(["#/", "#/desk/r1"])("has nothing in %s for questions that are over", (hash) => {
    open([list(answeredRow("over"))], hash);
    expect(paper()).toBeNull();
    expect(columns()).toBe(false);
  });

  it("is not there for a list that is not received", () => {
    open([]);
    expect(paper()).toBeNull();
  });

  it("is nothing for a viewer", () => {
    const fake = new FakeApp("#/", [...BASE, list(later("q"))], {});
    fake.operator = false;
    render(Root, { app: fake.app });
    expect(paper()).toBeNull();
    expect(screen.queryByText("Decide q")).toBeNull();
  });
});

describe("a question at a desk", () => {
  const asked = list(later("q"), stoppedRow("h"), askedRow("x"));

  it("stands at the desk of its agent now, not where it was asked", async () => {
    const fake = open([asked], "#/desk/r1");
    expect(titles()).toEqual(["Decide h", "Decide q", "Decide x"]);
    expect(columns()).toBe(true);
    fake.push(rooms({ a: "r2" }));
    await tick();
    expect(paper()).toBeNull();
    fake.router.place.desk = "r2";
    await tick();
    expect(titles()).toEqual(["Decide h", "Decide q", "Decide x"]);
  });

  it("is on the list for an agent without a desk, and for one that is not there", () => {
    open([list(later("q", { agent_id: "gone" }), later("r", { agent_id: "b" }))]);
    expect(titles()).toEqual(["Decide q", "Decide r"]);
    cleanup();
    open([agents(wire("a", { state: "disconnected" })), list(later("q"))]);
    expect(titles()).toEqual(["Decide q"]);
  });

  it("counts on the card of the desk, the stopped ones apart", () => {
    open([list(later("q"), stoppedRow("h"), askedRow("x"))]);
    const card = screen.getByRole("link", { name: "One" }).closest("li")!;
    expect(card.querySelector(".counts")!.textContent!.replace(/\s+/g, " ").trim()).toBe(
      `${t.stoppedCount(1)} ${t.count(2)}`,
    );
  });
});

const words = en.later;
const dialog = () => screen.getByRole("dialog");
const inside = () => within(dialog());
const field = (name: string) => inside().getByLabelText<HTMLTextAreaElement>(name);
const button = (name: string) => inside().getByRole<HTMLButtonElement>("button", { name });
const option = (name: RegExp | string) => inside().getByRole<HTMLInputElement>("radio", { name });
const text = () => dialog().textContent!.replace(/\s+/g, " ");
const said = () => inside().getByRole("status").textContent!.replace(/\s+/g, " ").trim();
const EXCHANGES = { ...CAPABILITIES, operator_question_exchanges: "v1" };

/** The list of desks with the dialog of the question q open. */
async function asked(row: Json = later("q"), capabilities: Json = EXCHANGES, more: Events = []) {
  const fake = open([list(row), ...more], "#/", capabilities);
  fake.questions.show("q");
  await tick();
  return fake;
}
const sent = (fake: FakeApp) => fake.request.mock.calls.map(([event, payload]) => [event, payload]);
const type = (name: string, value: string) => fireEvent.input(field(name), { target: { value } });
const push = async (fake: FakeApp, ...events: Events) => {
  fake.push(...events);
  await tick();
};

describe("the dialog", () => {
  const full = later("q", {
    room_id: "r9",
    room_name: "Old",
    exchanges: [{ ...exchange(null), reply: "as I said", delivery: "not_needed" }],
    revision: 2,
  });

  it("shows the question in the order of the spec, with the decision as the title", async () => {
    await asked(full);
    expect(inside().getByRole("heading", { level: 2 }).textContent).toBe("Decide q");
    expect(text()).toContain(words.of("A"));
    expect(inside().getByText(en.waiting.kinds.question)).toBeTruthy();
    const order = [
      words.background,
      words.options,
      words.youAsked,
      "as I said",
      words.recommendation,
      words.meanwhile,
      words.neededBy,
      words.cost,
      words.askedAt("Old"),
    ];
    const places = order.map((part) => text().indexOf(part));
    expect(places.every((at, index) => at >= 0 && (index === 0 || at > places[index - 1]!))).toBe(
      true,
    );
    expect(inside().queryByText(words.delivery.not_needed)).toBeNull();
  });

  it("says what has stopped and marks it red, and leaves out what is not there", async () => {
    const content = { ...(later("q").content as Json), waiting: true, options: [] };
    delete (content as Json).needed_by;
    delete (content as Json).cost_of_change;
    await asked(later("q", { content, room_id: "r1" }));
    expect(inside().getByText(en.waiting.stopped).dataset.level).toBe("stopped");
    expect(text()).toContain(words.stopped);
    for (const part of [words.options, words.neededBy, words.cost, words.meanwhile]) {
      expect(text()).not.toContain(part);
    }
    expect(inside().queryByText(words.askedAt("One"))).toBeNull();
  });

  it("reads the texts as Markdown, and what looks like HTML stays text", async () => {
    const content = {
      ...(later("q").content as Json),
      decision: "Use **this** <b>x</b>",
      background: "see [there](https://example.org) ![an image](https://example.org/i.png)",
    };
    await asked(later("q", { content }));
    const title = inside().getByRole("heading", { level: 2 });
    expect(title.querySelector("strong")!.textContent).toBe("this");
    expect(title.textContent).toContain("<b>x</b>");
    expect(dialog().querySelector('a[href="https://example.org"]')!.getAttribute("rel")).toBe(
      "noopener noreferrer",
    );
    expect(dialog().querySelector("img[src='https://example.org/i.png']")).toBeNull();
  });

  it("sends an option, a comment or both, and needs one of them", async () => {
    const fake = await asked();
    expect(button(words.send).disabled).toBe(true);
    await fireEvent.click(option(/two/));
    expect(button(words.send).disabled).toBe(false);
    await fireEvent.click(option(words.noOption));
    expect(button(words.send).disabled).toBe(true);
    await type(words.comment, "as you like");
    await fireEvent.click(option(/one/));
    await fireEvent.click(button(words.send));
    expect(sent(fake)).toEqual([
      [
        "answer_operator_question",
        {
          question_id: "q",
          revision: 1,
          option: 1,
          question_comment: "as you like",
          knows_revisions: true,
        },
      ],
    ]);
    expect(field(words.comment).readOnly).toBe(true);
    expect(option(/one/).closest("fieldset")!.disabled).toBe(true);
    expect(said()).toContain(words.words.sent);
  });

  it("asks back in a field of its own, and keeps the answer that is being written", async () => {
    const fake = await asked();
    await type(words.comment, "half an answer");
    expect(inside().queryByLabelText(words.askBack)).toBeNull();
    await fireEvent.click(button(words.askBack));
    expect(button(words.sendBack).disabled).toBe(true);
    await type(words.askBack, "why?");
    await fireEvent.click(button(words.sendBack));
    expect(sent(fake)).toEqual([
      ["ask_back_operator_question", { question_id: "q", revision: 1, question_comment: "why?" }],
    ]);
    expect(field(words.comment).value).toBe("half an answer");
  });

  it("has neither after three times, or without the capability", async () => {
    const three = {
      exchanges: [1, 2, 3].map(() => ({ ...exchange(null), reply: "r" })),
    };
    await asked(later("q", { ...three, revision: 4 }));
    expect(text()).toContain(words.words.limit);
    expect(inside().queryByRole("button", { name: words.askBack })).toBeNull();
    cleanup();
    await asked(later("q"), CAPABILITIES);
    expect(inside().queryByRole("button", { name: words.askBack })).toBeNull();
    expect(inside().queryByText(words.words.limit)).toBeNull();
  });

  it("can be answered while it waits for the reply, and says so", async () => {
    await asked(askedRow("q"));
    expect(said()).toContain(words.withoutWaiting);
    expect(text()).toContain(words.delivery.kept);
    expect(inside().queryByText(en.waiting.kinds.question)).toBeNull();
    expect(inside().queryByRole("button", { name: words.askBack })).toBeNull();
    await type(words.comment, "go on");
    expect(button(words.send).disabled).toBe(false);
  });

  it.each([
    ["kept", words.delivery.kept],
    ["handed_over", words.delivery.handed_over],
    ["accepted", words.delivery.accepted],
    ["impossible", words.delivery.impossible],
    ["not_needed", words.delivery.not_needed],
  ])("says of a question back that is %s", async (delivery, line) => {
    const entry = { ...exchange(null), delivery };
    await asked(later("q", { exchanges: [entry] }));
    expect(inside().getByText(line)).toBeTruthy();
  });

  const through: [string, (fake: FakeApp) => Promise<void> | void, string][] = [
    [
      "the connection is lost",
      (fake) => {
        fake.link = { ...fake.link, phase: "waiting" };
      },
      en.composer.offline,
    ],
    [
      "live again without the list",
      (fake) => fake.reconnected(BASE),
      en.waiting.questionsUnreadable,
    ],
    ["the list is unavailable", (fake) => fake.push(UNAVAILABLE), en.waiting.questionsUnreadable],
    ["a list without the question", (fake) => fake.push(list(later("r"))), words.words.gone],
  ];

  it.each(through)("keeps what it showed while %s", async (_name, happen, line) => {
    const fake = await asked();
    await type(words.comment, "my text");
    await happen(fake);
    await tick();
    expect(said()).toContain(line);
    expect(text()).toContain("Decide q");
    expect(field(words.comment).value).toBe("my text");
    await type(words.comment, "more of it");
    expect(field(words.comment).value).toBe("more of it");
    expect(button(words.send).disabled).toBe(true);
    expect(sent(fake)).toEqual([]);
  });

  it("loses the option when the question is rewritten, open or closed", async () => {
    const fake = await asked();
    await fireEvent.click(option(/two/));
    await type(words.comment, "c");
    await push(fake, list(later("q", { revision: 2 })));
    expect(said()).toContain(words.rewritten);
    expect(option(words.noOption).checked).toBe(true);
    expect(field(words.comment).value).toBe("c");
    fake.questions.show(null);
    await tick();
    fake.questions.show("q");
    await tick();
    expect(said()).toContain(words.rewritten);
    await type(words.comment, "c again");
    expect(said()).not.toContain(words.rewritten);
  });

  it.each([
    [
      "somebody else answered it",
      answeredRow("q", { delivery: "accepted" }),
      [words.answered.accepted, "one"],
    ],
    [
      "it was withdrawn",
      later("q", { state: "withdrawn", final_at: at(5), withdraw_reason: "no need" }),
      [words.withdrawn, "no need"],
    ],
    ["it was closed", later("q", { state: "closed", final_at: at(5) }), [words.closed]],
    [
      "it was handed over",
      answeredRow("q", { delivery: "handed_over" }),
      [words.answered.handed_over, words.askAgent],
    ],
  ])("follows the question to its end: %s", async (_name, row, lines) => {
    const fake = await asked();
    await type(words.comment, "what I wrote");
    await fireEvent.click(button(words.askBack));
    await type(words.askBack, "and asked");
    await push(fake, ["operator_question_changed", { question: row, removed: [] }]);
    for (const line of lines) expect(text()).toContain(line);
    expect(inside().queryByRole("button", { name: words.send })).toBeNull();
    expect(inside().queryByRole("radio")).toBeNull();
    expect(inside().getByRole("heading", { name: words.youWrote })).toBeTruthy();
    expect(text()).toContain("what I wrote");
    expect(text()).toContain("and asked");
  });

  it("stays when a change removes the question, and ends the draft when it is closed", async () => {
    const fake = await asked();
    await type(words.comment, "c");
    await push(fake, ["operator_question_changed", { question: later("r"), removed: ["q"] }]);
    expect(said()).toContain(words.words.gone);
    expect(field(words.comment).value).toBe("c");
    await fireEvent.click(button(en.agent.close));
    expect(screen.queryByRole("dialog")).toBeNull();
    fake.questions.show("q");
    await tick();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("says of one that is over that it left the list, and no reason against sending", async () => {
    const fake = await asked(answeredRow("q"));
    fake.link = { ...fake.link, phase: "waiting" };
    await tick();
    expect(said()).not.toContain(en.composer.offline);
    fake.link = { ...fake.link, phase: "live" };
    await push(fake, UNAVAILABLE);
    expect(said()).not.toContain(en.waiting.questionsUnreadable);
    await push(fake, list(later("r")));
    expect(said()).toContain(words.words.gone);
  });

  it("says once that it is not in the list, also after a press was told so", async () => {
    const fake = await asked();
    fake.request.mockResolvedValueOnce({ kind: "refused", reason: "unknown_question" });
    await type(words.comment, "c");
    await fireEvent.click(button(words.send));
    await push(fake, list(later("r")));
    expect(said().split(words.words.gone)).toHaveLength(2);
  });

  it("says where it was asked only if the agent is known to be elsewhere", async () => {
    const row = later("q");
    await asked(row, EXCHANGES, [rooms({ b: "r2" })]);
    expect(inside().queryByText(words.askedAt("One"))).toBeNull();
    cleanup();
    await asked(row, EXCHANGES, [rooms({ a: "lobby" })]);
    expect(inside().getByText(words.askedAt("One"))).toBeTruthy();
  });

  it("starts at its title, not at its first choice or further down", async () => {
    // As a browser does: showing it goes to the first control and scrolls there.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
      Object.defineProperty(this, "scrollTop", { value: 500, writable: true });
      this.querySelector<HTMLElement>("input")?.focus();
    };
    await asked();
    expect(document.activeElement).toBe(inside().getByRole("heading", { level: 2 }));
    expect(dialog().scrollTop).toBe(0);
  });

  it("forgets that a question was gone once nothing of it is left", async () => {
    const fake = await asked();
    await type(words.comment, "old");
    await fireEvent.click(button(en.agent.close));
    await push(fake, list(later("r")));
    await push(fake, list(later("q")));
    fake.questions.show("q");
    await tick();
    await type(words.comment, "new");
    await push(fake, UNAVAILABLE);
    await fireEvent.click(button(en.agent.close));
    await push(fake, list(later("q")));
    fake.questions.show("q");
    await tick();
    expect(field(words.comment).value).toBe("new");
  });

  it("is gone with the login, and with the role", async () => {
    const fake = await asked();
    fake.nextLogin();
    await tick();
    expect(screen.queryByRole("dialog")).toBeNull();
    fake.questions.show("q");
    await tick();
    expect(screen.getByRole("dialog")).toBeTruthy();
    fake.operator = false;
    await tick();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("the questions that are over", () => {
  const rows = [
    answeredRow("kept-old", { agent_id: "b", answer: { option: 1, comment: null, at: at(2) } }),
    answeredRow("new", { delivery: "accepted", final_at: at(9) }),
    later("gone", { state: "withdrawn", final_at: at(5), withdraw_reason: "x" }),
    later("open"),
  ];
  const toggle = () => screen.getByRole("button", { name: words.over(3) });

  it("are folded away, the newest first, and counted", async () => {
    open([list(...rows)]);
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Decide new")).toBeNull();
    await fireEvent.click(toggle());
    const items = [...toggle().parentElement!.querySelectorAll("li")];
    expect(items.map((item) => item.querySelector(".title")!.textContent)).toEqual([
      "Decide new",
      "Decide gone",
      "Decide kept-old",
    ]);
    expect(items[0]!.textContent).toContain(words.answered.accepted);
    expect(items[2]!.textContent).toContain("B");
  });

  it("has those of one time by their id", async () => {
    open([list(...["b", "a", "c"].map((id) => answeredRow(id, { final_at: at(3) })))]);
    await fireEvent.click(toggle());
    const titles = [...toggle().parentElement!.querySelectorAll(".title")];
    expect(titles.map((title) => title.textContent)).toEqual(["Decide a", "Decide b", "Decide c"]);
  });

  it("opens one where nothing can be written", async () => {
    open([list(...rows)]);
    await fireEvent.click(toggle());
    await fireEvent.click(screen.getAllByRole("button", { name: en.waiting.open })[0]!);
    expect(inside().queryByRole("textbox")).toBeNull();
    expect(text()).toContain(words.answered.accepted);
  });

  it("is not there without one, and nothing is cut", () => {
    open([list(later("open"))]);
    expect(screen.queryByText(words.over(0))).toBeNull();
    cleanup();
    const many = Array.from({ length: 60 }, (_, n) =>
      answeredRow(`q${n}`, { final_at: n < 50 ? at(n) : null }),
    );
    open([list(...many)]);
    expect(screen.getByRole("button", { name: words.over(60) })).toBeTruthy();
  });
});

describe("the day of a time in the lists", () => {
  /** A time of this device, so that "today" is the same in every time zone. */
  const local = (day: number, hour: number, minute = 0) =>
    new Date(2027, 0, day, hour, minute).toISOString();
  const lineOf = (title: string) =>
    [...document.querySelectorAll("li")]
      .find((item) => item.querySelector(".title")?.textContent === title)!
      .querySelector(".kind, .sub")!
      .textContent!.replace(/\s+/g, " ");

  it("is there for what is not of today, in what waits and in what is over", async () => {
    vi.useFakeTimers({ now: new Date(2027, 0, 2, 12) });
    const [before, today] = [local(1, 23), local(2, 10)];
    open([
      list(
        later("old", { asked_at: before }),
        later("new", { asked_at: today }),
        answeredRow("old-over", { final_at: before }),
        answeredRow("new-over", { final_at: today }),
      ),
    ]);
    await fireEvent.click(screen.getByRole("button", { name: words.over(2) }));
    for (const [title, at] of [
      ["Decide old", before],
      ["Decide old-over", before],
    ] as const) {
      expect(lineOf(title)).toContain(`${i18n.day(at)} ${i18n.time(at)}`);
    }
    for (const title of ["Decide new", "Decide new-over"]) {
      expect(lineOf(title)).toContain(i18n.time(today));
      expect(lineOf(title)).not.toContain(i18n.day(today));
    }
  });

  it("comes to a page that stays open over midnight, with the next look of the clock", async () => {
    vi.useFakeTimers({ now: new Date(2027, 0, 2, 23, 59) });
    const asked = local(2, 23);
    open([list(later("q", { asked_at: asked }))]);
    const short: string[] = [];
    const stop = watch(() => short.push(i18n.shortMoment(asked)));
    flushSync();
    expect(lineOf("Decide q")).not.toContain(i18n.day(asked));
    expect(short.at(-1)).toBe(i18n.time(asked));
    vi.setSystemTime(new Date(2027, 0, 3, 0, 0, 30));
    await vi.advanceTimersByTimeAsync(60_000);
    flushSync();
    expect(lineOf("Decide q")).toContain(`${i18n.day(asked)} ${i18n.time(asked)}`);
    expect(short.at(-1)).toBe(i18n.dayTime(Date.parse(asked)));
    stop();
  });
});

describe("ordered questions", () => {
  const options = [
    { label: "Same", description: "First" },
    { label: "**Other**", description: "Middle" },
    { label: "Same", description: "Last" },
  ];
  const content = { ...(later("q").content as Json), options, order: true };
  const ordered = (more: Json = {}) => later("q", { content, ...more });
  const final = (order: number[] | null) =>
    answeredRow("q", {
      content,
      answer: { option: 2, order, comment: "Saved", at: at(3) },
    });
  const boxes = () => inside().getAllByRole<HTMLInputElement>("checkbox");
  const pick = async (...numbers: number[]) => {
    for (const n of numbers) await fireEvent.click(boxes()[n - 1]!);
  };
  const rankings = () =>
    [...dialog().querySelectorAll("ol")].map((list) =>
      [...list.children].map((item) => item.textContent!.trim().replace(/\s+/g, " ")),
    );

  it.each([true, false])("blocks Enter only on choices (ordered: %s)", async (order) => {
    const fake = await asked(order ? ordered() : later("q"));
    const choice = order ? boxes()[0]! : option(/one/);
    const enter = (node: HTMLElement) => fireEvent.keyDown(node, { key: "Enter" });
    await type(words.comment, "go");
    expect(await enter(choice)).toBe(false);
    expect(await fireEvent.keyDown(choice, { key: " " })).toBe(true);
    if (order) {
      await pick(1);
      expect(await enter(button(words.startOver))).toBe(true);
      await pick(2, 3);
    } else {
      expect(await enter(option(words.noOption))).toBe(false);
      await fireEvent.click(choice);
    }
    expect(await enter(choice)).toBe(false);
    expect(await enter(field(words.comment))).toBe(true);
    expect(await enter(button(words.send))).toBe(true);
    expect(sent(fake)).toEqual([]);
  });

  it("closes gaps without moving the inputs and keeps a comment through reset", async () => {
    const fake = await asked(ordered());
    expect(button(words.startOver).disabled).toBe(true);
    expect(button(words.send).disabled).toBe(true);
    expect(inside().queryByRole("radio")).toBeNull();
    expect(inside().getByText(words.hint)).toBeTruthy();
    const first = boxes()[0]!;
    await type(words.comment, "go");
    expect(button(words.send).disabled).toBe(false);
    await pick(3, 1);
    expect(text()).not.toContain(words.notRecorded);
    expect(button(words.send).disabled).toBe(true);
    expect(inside().getByText(words.placed(2, 3))).toBeTruthy();
    expect(inside().getByRole("checkbox", { name: /Option 1.*Rank 2.*Same.*First/ })).toBe(first);
    expect(dialog().querySelector('fieldset [role="status"]')?.textContent).toMatch(
      /remaining\s+· Rank 1 · Option 3\s+· Rank 2 · Option 1/,
    );
    await pick(2, 1, 1);
    expect(boxes()[0]).toBe(first);
    expect(button(words.send).disabled).toBe(false);
    expect(inside().getByRole("checkbox", { name: /Option 1.*Rank 3/ })).toBe(first);
    await fireEvent.click(button(words.startOver));
    expect(document.activeElement).toBe(first);
    expect(boxes().every((box) => !box.checked)).toBe(true);
    expect(field(words.comment).value).toBe("go");
    expect(sent(fake)).toEqual([]);
    await pick(3, 2, 1);
    await fireEvent.click(button(words.send));
    expect(sent(fake)).toEqual([
      [
        "answer_operator_question",
        {
          question_id: "q",
          revision: 1,
          order: [3, 2, 1],
          knows_revisions: true,
          knows_order: true,
          question_comment: "go",
        },
      ],
    ]);
    expect(first.closest("fieldset")!.disabled).toBe(true);
    expect(button(words.startOver).matches(":disabled")).toBe(true);
  });

  it("can write but cannot send without exchange support", async () => {
    await asked(ordered(), CAPABILITIES);
    expect(text()).toContain(words.unsupportedOrder);
    expect(inside().queryByText(words.askBack)).toBeNull();
    await type(words.comment, "go");
    expect(button(words.send).disabled).toBe(true);
    await pick(1, 2, 3);
    expect(boxes().every((box) => box.checked)).toBe(true);
    expect(button(words.send).disabled).toBe(true);
  });

  it("does not transfer any number between rewritten choices", async () => {
    const fake = await asked(ordered());
    await pick(2);
    await push(
      fake,
      list(ordered({ revision: 2, content: { ...content, options: options.slice(1) } })),
    );
    expect(text()).toContain(words.rewritten);
    expect(boxes().every((box) => !box.checked)).toBe(true);
    await pick(1);
    await push(fake, list(later("q", { revision: 3 })));
    expect(option(words.noOption).checked).toBe(true);
    await fireEvent.click(option(/one/));
    await push(fake, list(ordered({ revision: 4 })));
    expect(boxes().every((box) => !box.checked)).toBe(true);
    expect(text()).toContain(words.rewritten);
  });

  it.each(
    [
      [3, 1],
      [3, 1, 2],
    ].map((order) => ({ order })),
  )("shows a losing order $order before the draft", async ({ order }) => {
    const fake = await asked(ordered());
    await pick(...order);
    await type(words.comment, "mine");
    await push(fake, list(final([1, 2, 3])));
    const one = "Same Option 1 First",
      three = "Same Option 3 Last";
    expect(rankings()).toEqual([
      [one, "Other", three],
      [three, one, "Other"].slice(0, order.length),
    ]);
    expect(text()).toContain(words.notRecorded);
    expect(text().indexOf(words.notRecorded)).toBeLessThan(text().indexOf(words.youWrote));
    expect(text()).toContain("Saved");
    expect(inside().queryByRole("checkbox")).toBeNull();
  });

  it("shows one copy of identical orders and no option for a comment alone", async () => {
    const fake = await asked(ordered());
    await pick(1, 2, 3);
    await push(fake, list(final([1, 2, 3])));
    expect(rankings()).toHaveLength(1);
    expect(text()).not.toContain(words.notRecorded);
    await push(fake, list(final(null)));
    expect(rankings()).toHaveLength(1);
    expect(text()).toContain(words.notRecorded);
    expect(inside().getAllByText("Other")).toHaveLength(2);
  });

  it("keeps a partial order on withdrawal, but not on a new revision", async () => {
    const fake = await asked(ordered());
    await pick(3);
    await push(fake, list(ordered({ state: "withdrawn" })));
    expect(rankings()).toEqual([["Same Option 3 Last"]]);
    // Even an inconsistent row at the same revision must not break the dialog.
    const shorter = ordered({
      state: "closed",
      content: { ...content, options: options.slice(1) },
    });
    await push(fake, list(shorter));
    expect(dialog().querySelector("ol li")).toBeNull();
    await push(fake, list(ordered({ state: "closed", revision: 2 })));
    expect(rankings()).toEqual([]);
  });

  it.each([
    [undefined, null],
    [null, words.unknownMatter],
    [{}, words.unknownMatter],
    [{ id: "m", title: "" }, words.matter("m")],
    [{ id: "m", title: "**Before**", extra: 1 }, words.matter("**Before**")],
  ] as const)("shows the recorded matter %j literally in every place", async (matter, expected) => {
    const rows = [
      ordered({ matter }),
      { ...askedRow("back"), matter },
      { ...answeredRow("over"), matter },
    ];
    const fake = open(
      [
        list(...rows),
        rooms({ a: "r2" }),
        [
          "matters_snapshot",
          {
            matters: [
              {
                room_id: "r1",
                id: "m",
                room_name: "One",
                title: "After",
                goal: null,
                opened_at: at(1),
                closed_at: null,
              },
            ],
          },
        ],
      ],
      "#/",
      EXCHANGES,
    );
    await fireEvent.click(screen.getByText(words.over(1)));
    for (const id of ["q", "back", "over"]) {
      const title = screen.getByText("Decide " + id);
      const line = title.nextElementSibling;
      if (expected === null) expect(line?.textContent).not.toMatch(/Matter/);
      else expect(line?.textContent).toBe(expected);
      fake.questions.show(id);
      await tick();
      const heading = inside().getByRole("heading", { level: 2 });
      expect(heading.nextElementSibling?.textContent ?? null).toBe(expected);
      fake.questions.show(null);
      await tick();
    }
  });
});

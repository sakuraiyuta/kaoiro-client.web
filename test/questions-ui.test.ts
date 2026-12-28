import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { waitingKey, waitingOf } from "../src/ui/waiting";
import { answeredRow, askedRow, at, later, permission, question, result, wire } from "./envelope";
import { FakeApp, state, type Events } from "./fake-app.svelte";

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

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

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { askedRow, later, permission, question, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";
import { changeMedia } from "./setup";

const t = en.waiting;
const c = en.cards;
const rows = (...questions: Json[]) => ["operator_questions_snapshot", { questions }] as const;
const agents = (a: Json, b: Json = wire("b")) => ["snapshot", { agents: { a, b } }] as const;
const PERMISSION = agents(permission("a", "p1"));
const OPENED = { kind: "done", reply: {} } as const;
const rooms = [
  "rooms_snapshot",
  { rooms: [{ id: "r1", name: "Desk" }], memberships: { a: "r1", b: "r1" } },
] as const;

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});
afterEach(() => {
  cleanup();
  changeMedia();
});

function enter(events: Events, hash = "#/desk/r1/agent/a", operator = true) {
  const fake = new FakeApp(hash, [rooms, ...events], { operator_questions: "v1" });
  fake.operator = operator;
  render(Root, { app: fake.app });
  return fake;
}

const dialogs = () => Array.from(document.querySelectorAll<HTMLDialogElement>("dialog[open]"));
const top = () => dialogs().at(-1)!;
const conversation = () => dialogs()[0]!;
const press = (label: string | RegExp, scope: HTMLElement = conversation()) =>
  fireEvent.click(within(scope).getByRole("button", { name: label }));
const dismiss = async () => {
  top().close();
  await tick();
};
const text = (scope: HTMLElement, words: string) => within(scope).getByText(words);
const permissionOpener = () =>
  within(conversation()).getByRole("button", {
    name: `${t.answerPermission}, ${t.stopped}`,
  });
const permissionButton = () =>
  within(top()).getByRole<HTMLButtonElement>("button", { name: c.deny });

describe("opening a waiting card from a conversation", () => {
  it.each([
    [permission("a", "p1"), t.answerPermission],
    [question("a", "q1"), t.answerQuestion],
  ])("shortens the visible English answer label on a narrow window (%#)", async (agent, label) => {
    enter([agents(agent)]);
    const button = () =>
      within(conversation()).getByRole("button", { name: `${label}, ${t.stopped}` });
    expect(button().textContent!.trim()).toBe(label);
    changeMedia("max-width: 640px");
    await tick();
    expect(button().textContent!.trim()).toBe(t.answer);
  });

  it("keeps the full name of the short button for a question for later", async () => {
    enter([agents(wire("a", { state: "thinking" })), rows(later("later-q"))]);
    changeMedia("max-width: 640px");
    await tick();
    const button = within(conversation()).getByRole("button", { name: t.answerQuestion });
    expect(button.textContent!.trim()).toBe(t.answer);
  });

  it("uses the same draft, request identity and outcome as the waiting list", async () => {
    const fake = enter([PERMISSION], "#/desk/r1");
    await fireEvent.click(screen.getByRole("button", { name: t.look }));
    await fireEvent.input(within(top()).getByLabelText(c.remark), { target: { value: "draft" } });
    await dismiss();
    fake.router.place.agent = "a";
    await tick();
    const opener = permissionOpener();
    await fireEvent.click(opener);
    expect(fake.request).not.toHaveBeenCalled();
    expect(top().closest("form")).toBeNull();
    expect(within(top()).queryByRole("link", { name: c.write("A") })).toBeNull();
    expect((within(top()).getByLabelText(c.remark) as HTMLTextAreaElement).value).toBe("draft");
    expect(document.activeElement).toBe(top().querySelector("h2"));

    let finish!: (result: Outcome) => void;
    fake.request.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const deny = permissionButton();
    deny.focus();
    await fireEvent.click(deny);
    await fireEvent.click(deny);
    expect(fake.request.mock.calls).toEqual([
      ["permission_decision", { agent_id: "a", request_id: "p1", allow: false, message: "draft" }],
    ]);
    expect(deny.disabled).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(top().querySelector("h2")));
    finish(OPENED);
    await waitFor(() => expect(top().textContent).toContain(c.passedOn));
    await dismiss();
    expect(document.activeElement).toBe(opener);
  });

  it("passes the same remember offer from the conversation", async () => {
    const remember = {
      id: "23aaf6cc-9357-4115-8ab1-941962b06d59",
      scope: "session",
      allows: [{ tool: "Bash", match: "prefix", value: "npm run" }],
    };
    const fake = enter([agents(permission("a", "p1", { remember }))]);
    await fireEvent.click(permissionOpener());
    await fireEvent.click(within(top()).getByLabelText(c.remember.label));
    await press(c.remember.allow, top());
    expect(fake.request.mock.calls).toEqual([
      [
        "permission_decision",
        { agent_id: "a", request_id: "p1", allow: true, remember: remember.id },
      ],
    ]);
  });

  it("opens tool questions and questions for later with their own existing send path", async () => {
    const fake = enter([agents(question("a", "tool-q"))]);
    await press(`${t.answerQuestion}, ${t.stopped}`);
    expect(top().textContent).toContain(c.questionTitle);
    await press(c.decline, top());
    expect(fake.request.mock.calls).toEqual([
      [
        "question_response",
        {
          agent_id: "a",
          request_id: "tool-q",
          answers: {},
          cancelled: true,
        },
      ],
    ]);
    await dismiss();
    fake.push(agents(wire("a", { state: "disconnected" })), rows(later("later-q")));
    await tick();
    await press(t.answerQuestion);
    expect(top().textContent).toContain("Decide later-q");
    await fireEvent.input(within(top()).getByLabelText(en.later.comment), {
      target: { value: "later" },
    });
    await press(en.later.send, top());
    expect(fake.request.mock.calls.at(-1)).toEqual([
      "answer_operator_question",
      { question_id: "later-q", question_comment: "later", revision: 1 },
    ]);
    expect(fake.request).toHaveBeenCalledTimes(2);
  });

  it("sends nothing for Enter on a choice of a question card", async () => {
    const choices = (question: string, multiSelect: boolean, ...labels: string[]) => ({
      question,
      header: "",
      multiSelect,
      options: labels.map((label) => ({ label, description: "" })),
    });
    const questions = [
      choices("Which way?", false, "First"),
      choices("Which files?", true, "b.ts"),
    ];
    const fake = enter([agents(question("a", "tool-q", { questions }))]);
    await press(`${t.answerQuestion}, ${t.stopped}`);
    const card = within(top());
    const radio = card.getByRole("radio", { name: /First/ });
    const box = card.getByRole("checkbox", { name: /b\.ts/ });
    // A key that the page keeps for itself is a key that the browser does not turn into a send.
    const enterOn = (node: Element) => fireEvent.keyDown(node, { key: "Enter" });
    await fireEvent.click(radio);
    expect(await enterOn(radio)).toBe(false);
    expect(await enterOn(box)).toBe(false);
    expect(await fireEvent.keyDown(box, { key: " " })).toBe(true);
    // Own words and the buttons keep Enter.
    expect(await enterOn(card.getAllByRole("textbox")[0]!)).toBe(true);
    expect(await enterOn(card.getByRole("button", { name: c.answer }))).toBe(true);
    expect(await enterOn(card.getByRole("button", { name: c.decline }))).toBe(true);
    expect(fake.request).not.toHaveBeenCalled();
  });

  it("keeps only this agent's answerable entries in waiting-list order", async () => {
    const fake = enter([
      agents(permission("a", "p1"), permission("b", "p-other")),
      rows(later("later"), { ...later("other"), agent_id: "b" }, askedRow("asked")),
      [
        "action_marker_snapshot",
        {
          agents: { a: [{ id: "m", reason: "Please look", updated_at: "2026-12-27T00:00:00Z" }] },
          requests: { a: [{ kind: "permission_recovery" }] },
        },
      ],
    ]);
    await press(`${t.inConversation(2)}, ${t.stopped}`);
    const list = top();
    expect(text(list, t.fromAgent("A"))).toBeTruthy();
    expect(Array.from(list.querySelectorAll("p")).map((p) => p.textContent)).toEqual([
      t.permission("Bash"),
      "Decide later",
    ]);
    fake.link = { ...fake.link, phase: "waiting" };
    await tick();
    expect(top()).toBe(list);
    fake.reconnected([agents(wire("a"), permission("b", "p-other")), rows(later("later"))]);
    await tick();
    expect(top()).toBe(list);
    expect(text(list, "Decide later")).toBeTruthy();
    fake.push(rows());
    await tick();
    expect(dialogs()).toHaveLength(1);
    expect(document.activeElement).toBe(conversation().querySelector("h2"));
  });

  it("replaces the chooser with one card and returns to the conversation opener", async () => {
    const fake = enter([PERMISSION, rows(later("later"))]);
    const opener = within(conversation()).getByRole("button", {
      name: `${t.inConversation(2)}, ${t.stopped}`,
    });
    await fireEvent.click(opener);
    const list = top();
    await press(t.look, list);
    await waitFor(() => expect(top()).not.toBe(list));
    expect(dialogs()).toHaveLength(2);
    expect(fake.request).not.toHaveBeenCalled();
    await dismiss();
    expect(document.activeElement).toBe(opener);
  });

  it("retains the question chooser until a new list confirms there are no entries", async () => {
    const questions = rows(later("one"), later("two"));
    const fake = enter([agents(wire("a")), questions]);
    await press(t.inConversation(2));
    const list = top();

    fake.link = { ...fake.link, phase: "waiting" };
    await tick();
    expect(top()).toBe(list);
    fake.reconnected([rooms, agents(wire("a"))]);
    await tick();
    expect(top()).toBe(list);
    expect(within(list).getByText("Decide two")).toBeTruthy();
    const pending = within(list).getAllByRole("button", { name: t.answer })[0]!;
    await fireEvent.click(pending);
    expect(fake.questions.shown).toBeNull();
    expect(top()).toBe(list);

    fake.push(questions);
    await tick();
    expect(top()).toBe(list);
    expect(pending.getAttribute("aria-disabled")).toBeNull();
    fake.push(rows(later("one")));
    await tick();
    expect(top()).toBe(list);
    fake.push(rows());
    await tick();
    expect(dialogs()).toHaveLength(1);
    expect(document.activeElement).toBe(conversation().querySelector("h2"));
  });

  it.each(["next permission", "unconfirmed answer", "reconnect"])(
    "returns focus to the recreated opener after %s",
    async (scene) => {
      const tool = scene === "next permission";
      const late = rows(later("late"));
      const fake = enter(tool ? [PERMISSION] : [agents(wire("a")), late]);
      const opener = () =>
        tool
          ? permissionOpener()
          : within(conversation()).getByRole("button", { name: t.answerQuestion });
      const before = opener();
      await fireEvent.click(before);

      if (tool) {
        await press(c.deny, top());
        fake.push(agents(wire("a", { state: "thinking" })));
      } else {
        if (scene === "unconfirmed answer") {
          fake.request.mockResolvedValueOnce({ kind: "unconfirmed" });
          await fireEvent.input(within(top()).getByLabelText(en.later.comment), {
            target: { value: "answer" },
          });
          await press(en.later.send, top());
          expect(fake.reconnect).toHaveBeenCalledOnce();
        } else {
          fake.link = { ...fake.link, phase: "waiting" };
          await tick();
        }
        fake.reconnected([rooms, agents(wire("a"))]);
      }
      await tick();
      expect(before.isConnected).toBe(false);
      fake.push(tool ? agents(permission("a", "p2")) : late);
      await tick();
      const after = opener();
      expect(after).not.toBe(before);
      await dismiss();
      expect(document.activeElement).toBe(after);
    },
  );

  it("moves focus to the card heading when the focused action is moved and disabled", async () => {
    enter([PERMISSION]);
    await fireEvent.click(permissionOpener());
    const deny = permissionButton();
    deny.focus();
    const actions = deny.parentElement!;
    actions.append(deny);
    deny.disabled = true;
    expect(document.activeElement).toBe(document.body);
    await waitFor(() => expect(document.activeElement).toBe(top().querySelector("h2")));
  });

  it.each(["conversation", "list"] as const)(
    "clears a %s card when the operator role is lost",
    async (origin) => {
      const fake = enter([PERMISSION], origin === "list" ? "#/desk/r1" : "#/desk/r1/agent/a");
      if (origin === "list") await fireEvent.click(screen.getByRole("button", { name: t.look }));
      else await fireEvent.click(permissionOpener());
      expect(document.querySelector("dialog[data-waiting-card]")).not.toBeNull();
      fake.operator = false;
      await tick();
      expect(fake.workspace.card).toBeNull();
      expect(document.querySelector("dialog[data-waiting-card]")).toBeNull();
      expect(screen.queryByRole("button", { name: /Answer the permission/ })).toBeNull();
      fake.operator = true;
      await tick();
      expect(document.querySelector("dialog[data-waiting-card]")).toBeNull();
    },
  );

  it("clears an operator question and chooser on role loss, and shows no viewer affordance", async () => {
    const fake = enter([PERMISSION, rows(later("late"))], "#/desk/r1/agent/a", false);
    expect(screen.queryByRole("button", { name: /2 waiting/ })).toBeNull();
    fake.operator = true;
    await tick();
    await press(`${t.inConversation(2)}, ${t.stopped}`);
    fake.operator = false;
    await tick();
    fake.operator = true;
    await tick();
    expect(dialogs()).toHaveLength(1);
    await press(`${t.inConversation(2)}, ${t.stopped}`);
    await press(t.answer, top());
    await waitFor(() => expect(fake.questions.shown).toBe("late"));
    fake.operator = false;
    await tick();
    fake.operator = true;
    await tick();
    expect(fake.questions.shown).toBeNull();
    expect(dialogs()).toHaveLength(1);
  });

  it.each(["permission", "later question"])(
    "restores focus when the viewer's page reappears after closing a list %s",
    async (kind) => {
      const tool = kind === "permission";
      const fake = enter(tool ? [PERMISSION] : [agents(wire("a")), rows(later("q"))], "#/desk/r1");
      const button = screen.getByRole("button", { name: tool ? t.look : t.answer });
      button.focus();
      await fireEvent.click(button);
      expect(dialogs()).toHaveLength(1);

      fake.operator = false;
      fake.link = { ...fake.link, lobby: null, capabilities: {}, phase: "connecting" };
      await tick();
      expect(dialogs()).toHaveLength(0);
      fake.reconnected([rooms, agents(wire("a"))]);
      await waitFor(() =>
        expect(document.activeElement).toBe(
          screen.getByRole("heading", {
            level: 1,
            name: "Desk",
          }),
        ),
      );
    },
  );

  it.each(["Back", "deletion"] as const)("closes a conversation card on %s", async (reason) => {
    const fake = enter([PERMISSION]);
    await fireEvent.click(permissionOpener());
    if (reason === "Back") fake.router.place.agent = null;
    else fake.push(["agent_deleted", { agent_id: "a", version: "0" }]);
    await tick();
    expect(fake.workspace.card).toBeNull();
    expect(document.querySelector("[data-waiting-card]")).toBeNull();
  });

  it("keeps the shown card through a disconnect, changed content and settlement elsewhere", async () => {
    const fake = enter([PERMISSION]);
    await fireEvent.click(permissionOpener());
    const original = top();
    fake.link = { ...fake.link, phase: "waiting" };
    await tick();
    expect(text(original, c.offline)).toBeTruthy();
    expect(permissionButton().disabled).toBe(true);
    fake.reconnected([agents(permission("a", "p1", { input: { command: "pwd" } }))]);
    await tick();
    expect(text(original, c.unknown)).toBeTruthy();
    expect(permissionButton().disabled).toBe(true);
    fake.reconnected([PERMISSION]);
    await tick();
    expect(permissionButton().disabled).toBe(false);
    flushSync(() => fake.push(agents(wire("a"))));
    expect(text(original, c.over)).toBeTruthy();
    expect(permissionButton().disabled).toBe(true);
    expect(fake.request).not.toHaveBeenCalled();
    await dismiss();
    expect(document.activeElement).toBe(conversation().querySelector("h2"));
  });

  it.each([
    [
      { kind: "refused", reason: "agent_unavailable" },
      en.composer.refused(en.reasons.agent_unavailable!),
    ],
    [{ kind: "unconfirmed" }, c.unconfirmed],
  ] as [Outcome, string][])("keeps %j on the same card", async (result, words) => {
    const fake = enter([PERMISSION]);
    fake.request.mockResolvedValue(result);
    await fireEvent.click(permissionOpener());
    await press(c.deny, top());
    expect(text(top(), words)).toBeTruthy();
    expect(fake.request).toHaveBeenCalledTimes(1);
  });
});

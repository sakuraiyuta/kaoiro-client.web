import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { App } from "../src/app.svelte";
import { LOGGED_OUT } from "../src/auth/session";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { Leads } from "../src/leads.svelte";
import type { PersonaImages } from "../src/personas.svelte";
import type { Outcome, Phase } from "../src/protocol/connection";
import { applyEvent, emptyLobby } from "../src/protocol/lobby";
import Root from "../src/ui/Root.svelte";
import { parsePlace, placeLink, type Place } from "../src/ui/router.svelte";
import { Workspace } from "../src/workspace.svelte";
import { waitingOf } from "../src/ui/waiting";
import { FakeApp } from "./fake-app.svelte";
import { watched } from "./watch.svelte";
import { at, log, message, permission, question, result, wire } from "./envelope";

const request = vi.fn<(event: string, payload: object) => Promise<Outcome>>();

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  request.mockReset();
  request.mockResolvedValue({ kind: "done", reply: {} });
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

const EVENTS: [string, unknown][] = [
  ["snapshot", { agents: { a: wire("a"), b: wire("b", { state: "thinking" }), w: wire("w") } }],
  [
    "rooms_snapshot",
    {
      rooms: [
        { id: "lobby", name: null },
        { id: "r1", name: "Team" },
      ],
      memberships: { a: "r1", b: "r1", w: "lobby" },
    },
  ],
  [
    "status_line_snapshot",
    {
      agents: {
        a: { seq: 1, head: "**bold** plan", truncated: false, updated_at: at(1) },
        b: { seq: 7, head: "cut [link](https://exam", truncated: true, updated_at: at(1) },
      },
    },
  ],
];

function open(
  hash: string,
  { events = EVENTS, phase = "live" as Phase, operator = true, lead = null as string | null } = {},
) {
  const images = { url: () => null, load: () => {}, release: () => {} } as unknown as PersonaImages;
  const leads = new Leads(localStorage);
  if (lead !== null) leads.choose("r1", lead);
  const place = parsePlace(hash);
  const link = (change: Partial<Place>) => placeLink({ ...place, ...change });
  const router = watched({ place, link, go: vi.fn() });
  const lobby = events.reduce((state, [name, body]) => applyEvent(state, name, body), emptyLobby());
  const app: App = new FakeApp({
    session: {
      kind: "logged_in",
      id: "1",
      user: "x:y",
      role: "",
      expiresAt: Infinity,
      kept: false,
    },
    link: {
      phase,
      lobby,
      staleSince: null,
      capabilities: operator ? { action_marker: "v1", action_marker_clear: "v1" } : {},
    },
    router,
    leads,
    operator,
    workspace: new Workspace(
      images,
      request,
      () => app.link,
      () => app.reconnect(),
    ),
    request,
    reconnect: vi.fn(),
  }) as unknown as App;
  render(Root, { app });
  return { app, router };
}

describe("the list of desks", () => {
  it("shows a desk for each team, and the lobby as the waiting room", () => {
    open("#/");
    const link = screen.getByRole("link", { name: "Team" });
    expect(link.getAttribute("href")).toBe("#/desk/r1");
    expect(screen.getByRole("heading", { name: en.desks.waitingRoom })).toBeTruthy();
    expect(screen.getByRole("link", { name: en.agent.openTalk("W") }).getAttribute("href")).toBe(
      "#/agent/w",
    );
  });

  it("says that rooms have not arrived instead of showing none", () => {
    open("#/", { events: EVENTS.slice(0, 1) });
    expect(screen.getByText(en.rooms.unknown)).toBeTruthy();
    expect(screen.queryByText(en.desks.none)).toBeNull();
  });
});

describe("a desk", () => {
  it("takes nobody for the lead by itself, and then writes to nobody", async () => {
    const { app } = open("#/desk/r1");
    expect(screen.queryByRole("textbox")).toBeNull();
    await fireEvent.change(screen.getByLabelText(en.desk.chooseLead), { target: { value: "b" } });
    expect(app.leads.of("r1")).toBe("b");
    expect(screen.getByRole("textbox", { name: en.composer.label("B") })).toBeTruthy();
  });

  it("marks a status line as the agent's own words and reads a whole one as Markdown", () => {
    open("#/desk/r1", { lead: "a" });
    expect(screen.getByRole("heading", { name: en.desk.says("A") })).toBeTruthy();
    expect(screen.getByText(en.desk.ownWords)).toBeTruthy();
    expect(screen.getByText("bold").tagName).toBe("STRONG");
  });

  it("shows a cut status line as text, and all of it when asked", async () => {
    const { app } = open("#/desk/r1", { lead: "a" });
    expect(screen.getByText("cut [link](https://exam…")).toBeTruthy();
    request.mockResolvedValue({
      kind: "done",
      reply: {
        entries: [{ seq: 7, text: "cut [link](https://example.org) end", updated_at: at(1) }],
      },
    });
    await fireEvent.click(screen.getByRole("button", { name: en.desk.readAll }));
    expect(request).toHaveBeenLastCalledWith("status_line_history", { agent_id: "b" });
    expect((await screen.findByRole("link", { name: "link" })).getAttribute("href")).toBe(
      "https://example.org",
    );
    const next = { seq: 8, head: "newer", truncated: true, updated_at: at(2) };
    const lobby = applyEvent(app.link.lobby!, "status_line", { agent_id: "b", ...next });
    app.link = { ...app.link, lobby };
    expect(await screen.findByText("newer…")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "link" })).toBeNull();
  });

  it("does not take the line of another agent for the whole list", () => {
    const line = { agent_id: "a", seq: 1, head: "mine", truncated: false, updated_at: at(1) };
    open("#/desk/r1", { events: [EVENTS[0]!, EVENTS[1]!, ["status_line", line]] });
    expect(screen.getByText("mine")).toBeTruthy();
    expect(screen.getByText(en.desk.lineUnknown)).toBeTruthy();
    expect(screen.queryByText(en.desk.noLine)).toBeNull();
  });

  it("shows a downloaded text only for the agent and the version it belongs to", async () => {
    const line = { seq: 1, head: "cut", truncated: true, updated_at: at(1) };
    const events: [string, unknown][] = [
      EVENTS[0]!,
      EVENTS[1]!,
      ["status_line_snapshot", { agents: { a: line, b: line } }],
    ];
    open("#/desk/r1", { lead: "a", events });
    const [readLead] = screen.getAllByRole("button", { name: en.desk.readAll });
    request.mockResolvedValue({
      kind: "done",
      reply: { entries: [{ seq: 1, text: "all of A", updated_at: at(1) }] },
    });
    await fireEvent.click(readLead!);
    expect(await screen.findByText("all of A")).toBeTruthy();
    await fireEvent.change(screen.getByLabelText(en.desk.chooseLead), { target: { value: "b" } });
    expect(screen.getByRole("heading", { name: en.desk.says("B") })).toBeTruthy();
    expect(screen.queryByText("all of A")).toBeNull();
  });

  it("tells a line that is missing from a cut list from one that was not written", () => {
    const cut: [string, unknown] = [
      "status_line_snapshot",
      { agents: { a: { seq: 1, cleared: true, updated_at: at(1) } }, snapshot_incomplete: true },
    ];
    open("#/desk/r1", { lead: "a", events: [EVENTS[0]!, EVENTS[1]!, cut] });
    expect(screen.getByText(en.desk.noLine)).toBeTruthy();
    expect(screen.getByText(en.desk.lineUnknown)).toBeTruthy();
  });

  it("does not say that nobody is there when the list is cut", () => {
    const events: [string, unknown][] = [
      ["snapshot", { agents: {}, snapshot_incomplete: true }],
      EVENTS[1]!,
    ];
    open("#/desk/r1", { events });
    expect(screen.getByText(en.desks.nobodyKnown)).toBeTruthy();
    expect(screen.queryByText(en.desks.nobody)).toBeNull();
  });

  it("keeps the seat of a lead without a connection and takes no message for it", () => {
    const gone: [string, unknown] = ["envelope", wire("a", { state: "disconnected" })];
    open("#/desk/r1", { lead: "a", events: [...EVENTS, gone] });
    expect(screen.getByRole("link", { name: en.agent.openTalk("A") })).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText(en.desk.leadAway("A"))).toBeTruthy();
  });

  it("does not show a text that belongs to another version of the line", async () => {
    open("#/desk/r1", { lead: "a" });
    request.mockResolvedValue({
      kind: "done",
      reply: { entries: [{ seq: 8, text: "newer", updated_at: at(1) }] },
    });
    await fireEvent.click(screen.getByRole("button", { name: en.desk.readAll }));
    expect(screen.queryByText("newer")).toBeNull();
  });

  it("tells a room that is gone from a list that has not arrived", () => {
    open("#/desk/r9");
    expect(screen.getByText(en.desk.gone)).toBeTruthy();
    cleanup();
    open("#/desk/r1", { events: EVENTS.slice(0, 1) });
    expect(screen.queryByText(en.desk.gone)).toBeNull();
  });
});

describe("the conversation with an agent", () => {
  const talk: [string, unknown][] = [
    ...EVENTS,
    ["history", { agents: { b: [log("b", 1), message("a", "b", 2)] }, history_incomplete: true }],
  ];

  it("starts without the messages between agents", async () => {
    open("#/desk/r1/agent/b", { events: talk });
    expect(screen.getByText("b-1")).toBeTruthy();
    expect(screen.getByText(en.talk.incomplete)).toBeTruthy();
    expect(screen.queryByText("a>b")).toBeNull();
    await fireEvent.click(screen.getByLabelText(en.talk.messages));
    expect(screen.getByText("a>b")).toBeTruthy();
    expect(screen.getByText(en.talk.from("A"))).toBeTruthy();
  });

  it("tells an empty conversation from one that has not arrived", () => {
    open("#/agent/w");
    expect(screen.getByText(en.talk.notReceived)).toBeTruthy();
    cleanup();
    open("#/agent/w", { events: talk });
    expect(screen.getByText(en.talk.empty)).toBeTruthy();
  });

  it("sends with Ctrl + Enter, but not while a word is being composed", async () => {
    open("#/agent/w");
    const box = screen.getByRole("textbox", { name: en.composer.label("W") });
    await fireEvent.input(box, { target: { value: "hello" } });
    await fireEvent.keyDown(box, { key: "Enter" });
    await fireEvent.keyDown(box, { key: "Enter", ctrlKey: true, isComposing: true });
    expect(request).not.toHaveBeenCalled();
    await fireEvent.keyDown(box, { key: "Enter", ctrlKey: true });
    expect(request).toHaveBeenCalledExactlyOnceWith("instruction", {
      agent_id: "w",
      text: "hello",
    });
    expect(await screen.findByText(en.composer.passed_on)).toBeTruthy();
    expect((box as HTMLTextAreaElement).value).toBe("");
  });

  it("says why a message was not sent, and warns before it is sent twice", async () => {
    open("#/agent/w");
    const box = screen.getByRole("textbox");
    const send = screen.getByRole("button", { name: en.composer.send });
    await fireEvent.input(box, { target: { value: "hello" } });
    request.mockResolvedValue({ kind: "refused", reason: "agent_unavailable" });
    await fireEvent.click(send);
    expect(
      await screen.findByText(en.composer.refused(en.reasons.agent_unavailable!)),
    ).toBeTruthy();
    request.mockResolvedValue({ kind: "unconfirmed" });
    await fireEvent.click(send);
    expect(await screen.findByText(en.composer.unconfirmed)).toBeTruthy();
    expect((box as HTMLTextAreaElement).value).toBe("hello");
  });

  it("keeps the text but does not send while the connection is lost", async () => {
    open("#/agent/w", { phase: "waiting" });
    await fireEvent.input(screen.getByRole("textbox"), { target: { value: "hello" } });
    expect(screen.getByText(en.composer.offline)).toBeTruthy();
    const send = screen.getByRole<HTMLButtonElement>("button", { name: en.composer.send });
    expect(send.disabled).toBe(true);
    await fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter", ctrlKey: true });
    expect(request).not.toHaveBeenCalled();
  });

  it("offers to stop only an agent that works", async () => {
    open("#/agent/w");
    expect(screen.queryByRole("button", { name: en.agent.stop })).toBeNull();
    cleanup();
    open("#/agent/b");
    await fireEvent.click(screen.getByRole("button", { name: en.agent.stop }));
    expect(request).toHaveBeenCalledExactlyOnceWith("interrupt", { agent_id: "b" });
    expect(await screen.findByText(en.agent.stopped.done)).toBeTruthy();
  });

  it("says when it is not known whether a stop arrived", async () => {
    open("#/agent/b");
    request.mockResolvedValue({ kind: "unconfirmed" });
    await fireEvent.click(screen.getByRole("button", { name: en.agent.stop }));
    expect(await screen.findByText(en.agent.stopped.unconfirmed)).toBeTruthy();
  });

  it("keeps the outcome of a stop when the agent is idle before the answer comes", async () => {
    let answer = (_: Outcome) => {};
    request.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const { app } = open("#/agent/b");
    await fireEvent.click(screen.getByRole("button", { name: en.agent.stop }));
    const lobby = applyEvent(app.link.lobby!, "envelope", wire("b"));
    app.link = { ...app.link, phase: "waiting", lobby };
    await tick();
    expect(screen.queryByRole("button", { name: en.agent.stop })).toBeNull();
    answer({ kind: "unconfirmed" });
    expect(await screen.findByText(en.agent.stopped.unconfirmed)).toBeTruthy();
    expect(screen.queryByRole("button", { name: en.agent.stop })).toBeNull();
  });

  it("gives a viewer nothing to change", () => {
    open("#/desk/r1/agent/b", { operator: false, lead: "a" });
    expect(screen.queryByLabelText(en.desk.chooseLead)).toBeNull();
    expect(screen.getByRole("heading", { name: en.desk.says("A") })).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: en.agent.stop })).toBeNull();
  });

  it("goes back to the desk when it is closed", async () => {
    const { router } = open("#/desk/r1/agent/b");
    await fireEvent(screen.getByRole("dialog"), new Event("close"));
    expect(router.go).toHaveBeenCalledExactlyOnceWith({ desk: "r1" });
  });
});

describe("what waits for the person", () => {
  const events: [string, unknown][] = [
    ["snapshot", { agents: { a: question("a", "q1"), b: permission("b", "p1"), w: wire("w") } }],
    EVENTS[1]!,
    [
      "action_marker_snapshot",
      { agents: { w: [{ id: "m1", reason: "call me", updated_at: at(1) }] }, requests: {} },
    ],
  ];
  const push = (app: App, ...more: [string, unknown][]) => {
    const { link } = app;
    app.link = {
      ...link,
      lobby: more.reduce((state, [name, body]) => applyEvent(state, name, body), link.lobby!),
    };
  };

  it("is listed for all desks at once and at each desk for itself", () => {
    open("#/", { events });
    expect(screen.getByRole("heading", { name: en.waiting.title(3) })).toBeTruthy();
    expect(screen.getByText(en.waiting.count(2, 2))).toBeTruthy();
    cleanup();
    open("#/desk/r1", { events });
    expect(screen.getByRole("heading", { name: en.waiting.title(2) })).toBeTruthy();
    expect(screen.queryByText("call me")).toBeNull();
    expect(screen.getByRole("link", { name: en.waiting.count(2, 3) })).toBeTruthy();
  });

  it("is not shown to a viewer", () => {
    open("#/", { events, operator: false });
    expect(screen.queryByText("call me")).toBeNull();
    expect(screen.queryByRole("button", { name: en.waiting.answer })).toBeNull();
  });

  it("closes a card when the person is no longer an operator", async () => {
    const { app } = open("#/", { events, operator: false });
    app.workspace!.card = {
      kind: "permission",
      agentId: "b",
      requestId: "p1",
      since: null,
      tool: "Bash",
      input: null,
      cut: false,
    };
    await tick();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("offers to clear a mark only if the server can do it", () => {
    const { app } = open("#/", { events });
    cleanup();
    app.link = { ...app.link, capabilities: { action_marker: "v1" } };
    render(Root, { app });
    expect(screen.getByText("call me")).toBeTruthy();
    expect(screen.queryByRole("button", { name: en.waiting.clear })).toBeNull();
  });

  it("puts the desks with stopped work first", () => {
    const rooms = ["r1", "r2", "r3"].map((id) => ({ id, name: id }));
    const memberships = { a: "r1", w: "r2", b: "r3" };
    const quiet: [string, unknown][] = [
      ["snapshot", { agents: { a: wire("a"), b: permission("b", "p1"), w: wire("w") } }],
      ["rooms_snapshot", { rooms, memberships }],
      events[2]!,
    ];
    open("#/", { events: quiet });
    const names = screen.getAllByRole("link", { name: /^r\d$/ }).map((link) => link.textContent);
    expect(names).toEqual(["r3", "r2", "r1"]);
  });

  it("answers a question with one choice or with own words, never with both", async () => {
    open("#/", { events });
    await fireEvent.click(screen.getByRole("button", { name: en.waiting.answer }));
    const send = screen.getByRole<HTMLButtonElement>("button", { name: en.cards.answer });
    const words = screen.getByLabelText<HTMLTextAreaElement>(en.cards.ownWords);
    const second = screen.getByLabelText<HTMLInputElement>(/Second/);
    expect(send.disabled).toBe(true);
    expect(screen.getByText("<b>pre</b>")).toBeTruthy();
    expect(screen.getByText("Choice")).toBeTruthy();
    await fireEvent.input(words, { target: { value: "neither" } });
    await fireEvent.click(second);
    expect(words.value).toBe("");
    await fireEvent.input(words, { target: { value: "neither" } });
    expect(second.checked).toBe(false);
    await fireEvent.click(send);
    expect(request).toHaveBeenCalledExactlyOnceWith("question_response", {
      agent_id: "a",
      request_id: "q1",
      answers: { "Which one?": "neither" },
    });
    expect(await screen.findByText(en.cards.passedOn)).toBeTruthy();
    expect(send.disabled).toBe(true);
  });

  const answerFirst = async () => {
    await fireEvent.click(screen.getByRole("button", { name: en.waiting.answer }));
    await fireEvent.click(screen.getByLabelText(/First/));
    await fireEvent.click(screen.getByRole("button", { name: en.cards.answer }));
  };
  const goesOn: [string, unknown] = ["envelope", wire("a", { state: "thinking" })];

  it("says at the end that the answer was passed on, and not that it counted", async () => {
    const { app } = open("#/", { events });
    await answerFirst();
    push(app, goesOn);
    expect(await screen.findByText(en.cards.over)).toBeTruthy();
    expect(screen.getByText(en.cards.passedOnOnly)).toBeTruthy();
    expect(screen.queryByText(en.cards.passedOn)).toBeNull();
    expect(screen.queryByText(en.cards.stops)).toBeNull();
  });

  it("completes the end when the reply comes after the state", async () => {
    let answer = (_: Outcome) => {};
    request.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const { app } = open("#/", { events });
    await answerFirst();
    push(app, goesOn);
    expect(await screen.findByText(en.cards.over)).toBeTruthy();
    expect(screen.getByText(en.composer.sending)).toBeTruthy();
    answer({ kind: "done", reply: {} });
    expect(await screen.findByText(en.cards.passedOnOnly)).toBeTruthy();
  });

  it("does not claim that an answer without a reply was sent", async () => {
    request.mockResolvedValue({ kind: "unconfirmed" });
    const { app } = open("#/", { events });
    await answerFirst();
    app.link = { ...app.link, phase: "waiting" };
    await tick();
    app.link = { ...app.link, phase: "live" };
    push(app, ["snapshot", { agents: { a: wire("a") } }]);
    expect(await screen.findByText(en.cards.over)).toBeTruthy();
    expect(screen.getByText(en.cards.unconfirmed)).toBeTruthy();
    expect(screen.queryByText(en.cards.passedOnOnly)).toBeNull();
  });

  it("does not take a cut list for the end of a request", async () => {
    const { app } = open("#/", { events });
    await fireEvent.click(screen.getByRole("button", { name: en.waiting.answer }));
    await fireEvent.click(screen.getByLabelText(/First/));
    push(app, ["snapshot", { agents: { w: wire("w") }, snapshot_incomplete: true }]);
    expect(await screen.findByText(en.cards.unknown)).toBeTruthy();
    expect(screen.queryByText(en.cards.over)).toBeNull();
    expect(screen.queryByText(en.cards.notAnswered)).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>(/First/).checked).toBe(true);
    const send = screen.getByRole<HTMLButtonElement>("button", { name: en.cards.answer });
    expect(send.disabled).toBe(true);
    push(app, events[0]!);
    await vi.waitFor(() => expect(send.disabled).toBe(false));
  });

  it("keeps the card of a request that ended elsewhere, and what was written", async () => {
    const { app } = open("#/", { events });
    await fireEvent.click(screen.getByRole("button", { name: en.waiting.answer }));
    const words = screen.getByLabelText<HTMLTextAreaElement>(en.cards.ownWords);
    await fireEvent.input(words, { target: { value: "draft" } });
    push(app, ["envelope", question("a", "q2")]);
    expect(await screen.findByText(en.cards.over)).toBeTruthy();
    expect(screen.getByText(en.cards.notAnswered)).toBeTruthy();
    expect(words.value).toBe("draft");
    expect(words.readOnly).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: en.cards.answer }).disabled).toBe(
      true,
    );
    await fireEvent(screen.getByRole("dialog"), new Event("close"));
    await fireEvent.click(await screen.findByRole("button", { name: en.waiting.answer }));
    expect(screen.getByLabelText<HTMLTextAreaElement>(en.cards.ownWords).value).toBe("");
  });

  it("does not take a lost connection for the end of a request", async () => {
    const { app } = open("#/", { events });
    await fireEvent.click(screen.getByRole("button", { name: en.waiting.look }));
    app.link = { ...app.link, phase: "waiting" };
    expect(await screen.findByText(en.cards.offline)).toBeTruthy();
    expect(screen.queryByText(en.cards.over)).toBeNull();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: en.cards.allow }).disabled).toBe(
      true,
    );
  });

  it("shows what a tool would do, and says when that is missing", async () => {
    open("#/", { events });
    await fireEvent.click(screen.getByRole("button", { name: en.waiting.look }));
    expect(screen.getByText(/"command": "ls"/)).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: en.cards.deny }));
    expect(request).toHaveBeenCalledExactlyOnceWith("permission_decision", {
      agent_id: "b",
      request_id: "p1",
      allow: false,
    });
    cleanup();
    const cut = permission("b", "p1", { input: undefined, truncated: true });
    open("#/", { events: [["snapshot", { agents: { b: cut } }]] });
    await fireEvent.click(screen.getByRole("button", { name: en.waiting.look }));
    expect(screen.getByText(en.cards.inputCut)).toBeTruthy();
    expect(screen.getByText(new RegExp(en.cards.cannotAllow.slice(0, 20)))).toBeTruthy();
    const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
    expect(button(en.cards.allow).disabled).toBe(true);
    expect(button(en.cards.deny).disabled).toBe(false);
  });

  it("asks for no words that Codex would not get", async () => {
    const codex = permission("b", "p1", { tool_name: "codex:command" });
    open("#/", { events: [["snapshot", { agents: { b: codex } }]] });
    await fireEvent.click(screen.getByRole("button", { name: en.waiting.look }));
    expect(screen.queryByLabelText(en.cards.remark)).toBeNull();
    cleanup();
    open("#/", { events });
    await fireEvent.click(screen.getByRole("button", { name: en.waiting.look }));
    expect(screen.getByLabelText(en.cards.remark)).toBeTruthy();
  });

  it("keeps the note about a mark until the person closes it", async () => {
    request.mockResolvedValue({ kind: "unconfirmed" });
    const { app } = open("#/", { events });
    await fireEvent.click(screen.getByRole("button", { name: en.waiting.clear }));
    expect(await screen.findByText(en.waiting.clearUnconfirmed)).toBeTruthy();
    expect(screen.getByText(en.waiting.stillListed)).toBeTruthy();
    expect(app.reconnect).toHaveBeenCalledOnce();
    push(app, ["action_marker_snapshot", { agents: {}, requests: {} }]);
    expect(await screen.findByText(en.waiting.notListed)).toBeTruthy();
    expect(screen.queryByRole("button", { name: en.waiting.clear })).toBeNull();
    app.link = { ...app.link, phase: "waiting" };
    await tick();
    expect(screen.queryByText(en.waiting.notListed)).toBeNull();
    await fireEvent.click(screen.getByRole("button", { name: en.waiting.dismiss }));
    expect(screen.queryByText(en.waiting.clearUnconfirmed)).toBeNull();
  });

  it("does not take the marks of another agent for the whole list", async () => {
    request.mockResolvedValue({ kind: "unconfirmed" });
    const { app } = open("#/", { events });
    await fireEvent.click(screen.getByRole("button", { name: en.waiting.clear }));
    const row = { markers: [], requests: [] };
    const fresh = [events[0]!, ["action_marker_changed", { agent_id: "a", ...row }]] as const;
    const lobby = fresh.reduce(
      (state, [name, body]) => applyEvent(state, name, body),
      emptyLobby(),
    );
    app.link = { ...app.link, lobby };
    await tick();
    expect(screen.getByText(en.waiting.clearUnconfirmed)).toBeTruthy();
    expect(screen.queryByText(en.waiting.notListed)).toBeNull();
    push(app, ["action_marker_changed", { agent_id: "w", ...row }]);
    expect(await screen.findByText(en.waiting.notListed)).toBeTruthy();
    app.link = { ...app.link, lobby };
    push(app, ["action_marker_snapshot", { agents: {}, requests: {} }]);
    expect(await screen.findByText(en.waiting.notListed)).toBeTruthy();
  });

  it("starts without the old choice when a request comes back with other content", async () => {
    const { app } = open("#/", { events });
    await fireEvent.click(screen.getByRole("button", { name: en.waiting.answer }));
    await fireEvent.click(screen.getByLabelText(/First/));
    const options = [{ label: "Different" }, { label: "Second" }];
    const changed = { questions: [{ question: "Which one?", header: "Choice", options }] };
    push(app, ["envelope", question("a", "q1", changed)]);
    expect(await screen.findByText(en.cards.unknown)).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>(/First/).checked).toBe(true);
    await fireEvent(screen.getByRole("dialog"), new Event("close"));
    await fireEvent.click(await screen.findByRole("button", { name: en.waiting.answer }));
    expect(screen.getByLabelText<HTMLInputElement>(/Different/).checked).toBe(false);
    const send = screen.getByRole<HTMLButtonElement>("button", { name: en.cards.answer });
    expect(send.disabled).toBe(true);
    await fireEvent.click(screen.getByLabelText(/Second/));
    await fireEvent.click(send);
    expect(request).toHaveBeenCalledExactlyOnceWith("question_response", {
      agent_id: "a",
      request_id: "q1",
      answers: { "Which one?": "Second" },
    });
  });

  it.each([
    ["on its way", null],
    ["passed on", { kind: "done", reply: {} } as Outcome],
  ])("sends no second answer to changed content while the first is %s", async (_, outcome) => {
    request.mockImplementation(() => new Promise((resolve) => outcome && resolve(outcome)));
    const { app } = open("#/", { events });
    await answerFirst();
    const options = [{ label: "Different" }, { label: "Second" }];
    const changed = { questions: [{ question: "Which one?", header: "Choice", options }] };
    push(app, ["envelope", question("a", "q1", changed)]);
    await tick();
    await fireEvent(screen.getByRole("dialog"), new Event("close"));
    await fireEvent.click(await screen.findByRole("button", { name: en.waiting.answer }));
    expect(screen.getByText(en.cards.earlier)).toBeTruthy();
    expect(screen.queryByText(en.cards.passedOn)).toBeNull();
    const [second] = waitingOf(app.link.lobby!, new Set());
    if (second?.kind !== "card") throw new Error("no card");
    await app.workspace!.answer(second.card, { "Which one?": "Second" });
    expect(request).toHaveBeenCalledOnce();
    expect(screen.getByLabelText<HTMLInputElement>(/Second/).disabled).toBe(true);
    push(app, goesOn);
    expect(await screen.findByText(en.cards.over)).toBeTruthy();
    expect(screen.queryByText(en.cards.notAnswered)).toBeNull();
  });

  it("offers a mark for clearing only once", async () => {
    request.mockImplementation(() => new Promise(() => {}));
    open("#/", { events });
    const clear = screen.getByRole<HTMLButtonElement>("button", { name: en.waiting.clear });
    await fireEvent.click(clear);
    expect(clear.disabled).toBe(true);
  });

  it("forgets an error when the person opens the conversation", async () => {
    const failed: [string, unknown][] = [
      ...events.slice(0, 2),
      ["history", { agents: { w: [result("w", 1, true)] } }],
    ];
    const { app } = open("#/", { events: failed });
    expect(screen.getByText("limit")).toBeTruthy();
    app.router.place = parsePlace("#/agent/w");
    await vi.waitFor(() => expect(app.workspace?.seenErrors.size).toBe(1));
    app.router.place = parsePlace("#/");
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByText("limit")).toBeNull();
    expect(document.querySelectorAll("section .title")).toHaveLength(2);
  });
});

it("shows only the login to a person who is not logged in", () => {
  const { app } = open("#/desk/r1");
  cleanup();
  render(Root, { app: Object.assign(app, { session: LOGGED_OUT }) });
  expect(screen.queryByText("Team")).toBeNull();
  expect(screen.getByRole("button", { name: en.login.start })).toBeTruthy();
});

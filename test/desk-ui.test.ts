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
import { parsePlace } from "../src/ui/router.svelte";
import { Workspace } from "../src/workspace.svelte";
import { at, log, message, wire } from "./envelope";
import { FakeApp } from "./fake-app.svelte";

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
  const router = { place: parsePlace(hash), go: vi.fn() };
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
      lobby: events.reduce((state, [name, body]) => applyEvent(state, name, body), emptyLobby()),
      staleSince: null,
      capabilities: {},
    },
    router,
    leads,
    operator,
    workspace: new Workspace(images, request, () => phase === "live"),
    request,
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
    open("#/desk/r1", { lead: "a" });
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

it("shows only the login to a person who is not logged in", () => {
  const { app } = open("#/desk/r1");
  cleanup();
  render(Root, { app: Object.assign(app, { session: LOGGED_OUT }) });
  expect(screen.queryByText("Team")).toBeNull();
  expect(screen.getByRole("button", { name: en.login.start })).toBeTruthy();
});

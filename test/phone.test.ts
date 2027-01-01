import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOGGED_OUT } from "../src/auth/session";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { ja } from "../src/i18n/ja";
import type { Json } from "../src/protocol/types";
import { membersOf } from "../src/ui/members";
import type { Team } from "../src/ui/desks";
import Root from "../src/ui/Root.svelte";
import { permission, wire } from "./envelope";
import { FakeApp, state, type Events } from "./fake-app.svelte";
import { matching } from "./setup";

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  matching.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);
const NARROW = "max-width: 640px";
const FINGER = "pointer: coarse";

const LOBBY = { id: "lobby", name: null };
const MEMBERS = { a: "r1", b: "r1", w: "lobby", gone: "r1" };
const EVENTS: Events = [
  [
    "snapshot",
    {
      agents: {
        a: wire("a", { ext: { model: "opus", context: { used_percentage: 85 } } }),
        b: wire("b", { state: "thinking" }),
        w: wire("w"),
      },
    },
  ],
  ["rooms_snapshot", { rooms: [LOBBY, { id: "r1", name: "Team" }], memberships: MEMBERS }],
  [
    "directory",
    {
      entries: { gone: { persona: { id: "m", name: "M", sprite_set: "m" }, display_name: "Gone" } },
    },
  ],
];

function open(
  hash: string,
  { queries = [NARROW], operator = true, events = EVENTS, link = {} as object } = {},
) {
  matching.clear();
  for (const query of queries) matching.add(query);
  const fake = new FakeApp(hash, events, {});
  fake.operator = operator;
  fake.link = { ...fake.link, ...link };
  const app = Object.assign(fake, { logOut: vi.fn(), retry: vi.fn() });
  render(Root, { app: app.app });
  return app;
}

describe("the members of a desk", () => {
  const team = (agents: Json[], absent: string[] = []): Team => {
    const lobby = state([
      ["snapshot", { agents: Object.fromEntries(agents.map((a) => [a.agent_id, a])) }],
    ]);
    const seats = [...lobby.agents.values()];
    return { room: { id: "r", name: "R" }, seats, absent, members: [] };
  };

  it("names those who need the person, then errors, then work, and counts the rest", () => {
    const { named, others, all } = membersOf(
      team(
        [
          wire("idle"),
          wire("works", { state: "tool_running" }),
          wire("failed", { state: "error" }),
          wire("asks", { state: "waiting_question" }),
          permission("allow", "p"),
          wire("off", { state: "disconnected" }),
        ],
        ["known"],
      ),
    );
    expect(named.map(({ name }) => name)).toEqual(["ASKS", "ALLOW", "FAILED"]);
    expect([others, all]).toEqual([4, 7]);
  });

  it("names nobody who is not worth a word", () => {
    const { named, others } = membersOf(team([wire("a"), wire("b", { state: "disconnected" })]));
    expect(named).toEqual([]);
    expect(others).toBe(2);
  });

  it("are told on the tile, with everybody counted once", async () => {
    open("#/");
    expect(screen.getByText(`B: ${en.states.thinking} · and 2 more`)).toBeTruthy();
    expect(screen.getByTitle("1 more").textContent.trim()).toBe("+1");
  });

  it("are at least so many if a list was cut", async () => {
    const [snapshot, ...others] = EVENTS;
    const cut = { ...(snapshot![1] as object), snapshot_incomplete: true };
    open("#/", { events: [["snapshot", cut], ...others] });
    expect(screen.getByText(/and at least 2 more/)).toBeTruthy();
  });

  it("are at least so many also when everybody known is named", () => {
    const agents = { a: wire("a", { state: "error" }), b: wire("b", { state: "thinking" }) };
    const rooms = { rooms: [{ id: "r1", name: "Team" }], memberships: { a: "r1", b: "r1" } };
    const named = `A: ${en.states.error} · B: ${en.states.thinking}`;
    for (const cut of [true, false]) {
      const snapshot = { agents, snapshot_incomplete: cut };
      open("#/", {
        events: [
          ["snapshot", snapshot],
          ["rooms_snapshot", rooms],
        ],
      });
      expect(screen.getByText(cut ? `${named} · at least 2 agents` : named)).toBeTruthy();
      cleanup();
    }
  });
});

describe("the menu", () => {
  const toggle = () => screen.getByRole("button", { name: en.menu });
  const isOpen = () => toggle().getAttribute("aria-expanded") === "true";

  it("holds the language, the account and the logout", async () => {
    const app = open("#/");
    const update = vi.fn();
    Object.assign(app, { push: { update } });
    expect(screen.queryByRole("button", { name: en.account.logOut })).toBeNull();
    await fireEvent.click(toggle());
    expect(isOpen()).toBe(true);
    expect(screen.getByText("x:y")).toBeTruthy();
    await fireEvent.change(screen.getByLabelText(en.language), { target: { value: "ja" } });
    expect(update).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: ja.menu }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    await fireEvent.click(screen.getByRole("button", { name: ja.account.logOut }));
    expect(app.logOut).toHaveBeenCalledOnce();
  });

  it("closes with Escape and gives the focus back", async () => {
    open("#/");
    await fireEvent.click(toggle());
    const out = screen.getByRole("button", { name: en.account.logOut });
    out.focus();
    await fireEvent.keyDown(out, { key: "Escape" });
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(toggle());
  });

  it("closes when the person turns to something else, and leaves the focus there", async () => {
    open("#/");
    const link = screen.getByRole("link", { name: "Team" });
    await fireEvent.click(toggle());
    link.focus();
    await tick();
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(link);
    await fireEvent.click(toggle());
    await fireEvent.pointerDown(screen.getByLabelText(en.language));
    expect(isOpen()).toBe(true);
    await fireEvent.pointerDown(document.body);
    expect(isOpen()).toBe(false);
  });

  it("shows the logo in the bar, and only the mark on a narrow window", () => {
    open("#/");
    const name = within(screen.getByRole("banner")).getByRole("heading", { name: en.appName });
    const mark = name.querySelector("source")!;
    expect(name.querySelector("img")!.getAttribute("src")).toContain("brand-logo");
    expect(mark.getAttribute("srcset")).toContain("brand-mark");
    expect(mark.media).toBe("(max-width: 640px)");
  });

  it("stays open on a press of the bar that is on no control", async () => {
    open("#/", { link: { phase: "waiting", staleSince: 0 } });
    await fireEvent.click(toggle());
    const bar = screen.getByRole("banner");
    for (const target of [
      bar,
      within(bar).getByRole("heading", { name: en.appName }),
      within(bar).getByText(en.connection.waiting),
      within(bar).getByText(en.connection.stale(i18n.time(0))),
    ]) {
      await fireEvent.pointerDown(target);
      expect(isOpen()).toBe(true);
    }
  });

  it("closes on a press of another control of the bar or of the page", async () => {
    const events: Events = [...EVENTS, ["envelope", permission("a", "p1")]];
    open("#/", { events, link: { phase: "waiting" } });
    const bar = screen.getByRole("banner");
    for (const target of [
      within(bar).getByRole("button", { name: en.connection.retry }),
      // A press inside a link counts for the link.
      bar.querySelector("a.waits strong")!,
      screen.getByRole("main"),
    ]) {
      await fireEvent.click(toggle());
      expect(isOpen()).toBe(true);
      await fireEvent.pointerDown(target);
      expect(isOpen()).toBe(false);
    }
  });

  it("is there in a wide window too after the login", async () => {
    open("#/", { queries: [] });
    expect(screen.queryByRole("button", { name: en.account.logOut })).toBeNull();
    await fireEvent.click(toggle());
    expect(screen.getByRole("button", { name: en.account.logOut })).toBeTruthy();
  });

  it("is present in a wide window before the login", async () => {
    matching.clear();
    const app = Object.assign(new FakeApp("#/", EVENTS, {}), { session: LOGGED_OUT });
    render(Root, { app: app.app });
    expect(screen.queryByRole("combobox", { name: en.language })).toBeNull();
    await fireEvent.click(toggle());
    expect(screen.getByLabelText(en.language)).toBeTruthy();
    expect(screen.getByRole("button", { name: en.ownCss.title })).toBeTruthy();
  });

  it("leaves the state of the connection and the retry on the page", async () => {
    const app = open("#/", { link: { phase: "waiting", staleSince: 0 } });
    expect(screen.getByText(en.connection.waiting)).toBeTruthy();
    expect(screen.getByText(en.connection.stale(i18n.time(0)))).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: en.connection.retry }));
    expect(app.retry).toHaveBeenCalledOnce();
  });
});

describe("the conversation", () => {
  const panel = () => within(screen.getByRole("dialog"));

  it("has the model, the context and the id in the settings", async () => {
    open("#/agent/a");
    expect(panel().queryByText("a")).toBeNull();
    const head = screen.getByRole("dialog").querySelector("header")!;
    await fireEvent.click(panel().getByRole("button", { name: en.settings.title }));
    const settings = within(screen.getByRole("dialog", { name: en.settings.heading("A") }));
    expect(settings.getAllByText("a")).toHaveLength(1);
    expect(settings.getByText(/opus/)).toBeTruthy();
    expect(head.textContent).toContain(en.agent.context(85));
    expect(head.textContent).not.toContain("opus");
  });

  it.each([
    ["a viewer", { operator: false }],
    ["a wide window", { queries: [] }],
  ])("has them in the head for %s", async (_, options) => {
    open("#/agent/a", options);
    expect(panel().getByText("a").closest("header")).toBeTruthy();
    expect(panel().getByText(/opus/).closest("header")).toBeTruthy();
  });

  it("offers the settings also when nothing can be set", async () => {
    open("#/agent/a", { events: [EVENTS[0]!] });
    expect(panel().getByText(en.settings.title)).toBeTruthy();
    cleanup();
    const away = ["snapshot", { agents: { a: wire("a", { state: "disconnected" }) } }] as const;
    for (const queries of [[NARROW], []]) {
      open("#/agent/a", { events: [away], queries });
      await fireEvent.click(panel().getByText(en.settings.title));
      const settings = screen.getByRole("dialog", { name: en.settings.heading("A") });
      const remove = en.change.removeNamed("A");
      expect(within(settings).getByRole("button", { name: remove })).toBeTruthy();
      await fireEvent.click(within(settings).getByText(en.matters.cancel));
      expect(panel().getByRole("button", { name: remove })).toBeTruthy();
      cleanup();
    }
    open("#/agent/a", { events: [away], operator: false });
    expect(panel().queryByText(en.settings.title)).toBeNull();
  });
});

describe("the field for a message", () => {
  const field = () =>
    screen.getByRole<HTMLTextAreaElement>("textbox", { name: en.composer.label("B") });

  it("says inside whom it is for and how to send", async () => {
    open("#/agent/b", { queries: [] });
    expect(field().placeholder).toBe(en.composer.inside("B"));
    expect(field().placeholder).toContain("Ctrl + Enter");
    cleanup();
    open("#/agent/b", { queries: [FINGER] });
    expect(field().placeholder).toBe(en.composer.label("B"));
  });

  it("names the key at the button, also on a phone with text in the field", async () => {
    const app = open("#/agent/b", { queries: [NARROW, FINGER] });
    app.workspace.write("b", "text");
    await tick();
    const send = screen.getByRole("button", { name: en.composer.send });
    expect(send.title).toBe(en.composer.hint);
    const keys = document.getElementById(send.getAttribute("aria-describedby")!);
    expect(keys?.textContent).toBe(en.composer.hint);
  });

  it("shows its label on the desk, where nothing else names the agent", async () => {
    open("#/desk/r1").lead("b");
    await tick();
    expect(screen.getByText(en.composer.label("B")).classList.contains("hidden")).toBe(false);
    cleanup();
    open("#/agent/b");
    expect(screen.getByText(en.composer.label("B")).classList.contains("hidden")).toBe(true);
  });

  it("still says why nothing can be sent", async () => {
    open("#/agent/b", { link: { phase: "waiting" } });
    expect(screen.getByText(en.composer.offline)).toBeTruthy();
  });
});

it("calls the place of a team a desk everywhere", () => {
  const texts = (value: unknown): string[] => {
    if (typeof value === "string") return [value];
    if (typeof value === "function") return [String(value("1", "2", "3"))];
    return Object.values(value as object).flatMap(texts);
  };
  expect(texts(ja).filter((text) => text.includes("ルーム"))).toEqual([]);
  const rooms = texts(en).filter((text) => /\brooms?\b/i.test(text.replace(/waiting room/gi, "")));
  expect(rooms).toEqual([]);
});

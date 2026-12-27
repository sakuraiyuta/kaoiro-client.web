import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { App } from "../src/app.svelte";
import { LOGGED_OUT, type SessionView } from "../src/auth/session";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { ja } from "../src/i18n/ja";
import { applyEvent, emptyLobby } from "../src/protocol/lobby";
import Login from "../src/ui/Login.svelte";
import Rooms from "../src/ui/Rooms.svelte";
import { wire } from "./envelope";

beforeEach(() => (i18n.locale = "en"));
afterEach(cleanup);

describe("login", () => {
  const app = () => ({ logIn: vi.fn(), cancelLogin: vi.fn() }) as unknown as App;
  const show = (view: SessionView, target = app()) => {
    render(Login, { app: target, view });
    return target;
  };

  it("does not keep the login unless the person asks for it", async () => {
    const target = show(LOGGED_OUT);
    const start = screen.getByRole("button", { name: en.login.start });
    await fireEvent.click(start);
    expect(target.logIn).toHaveBeenLastCalledWith(false);
    await fireEvent.click(screen.getByRole("checkbox"));
    await fireEvent.click(start);
    expect(target.logIn).toHaveBeenLastCalledWith(true);
  });

  it("shows the code, the warning and a link that takes nothing along", () => {
    show({
      kind: "waiting",
      userCode: "BCD-FGH-JKL",
      link: "https://kaoiro.test/device#code=BCD-FGH-JKL",
      expiresAt: Date.now() + 600_000,
    });
    expect(screen.getByText("BCD-FGH-JKL")).toBeTruthy();
    expect(screen.getByText(en.login.compare)).toBeTruthy();
    const link = screen.getByRole("link", { name: en.login.open });
    expect(link.getAttribute("href")).toBe("https://kaoiro.test/device#code=BCD-FGH-JKL");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("says why it ended", () => {
    show({ ...LOGGED_OUT, failure: "denied" });
    expect(screen.getByRole("alert").textContent).toBe(en.login.failures.denied);
  });

  it("says when other tabs may still be logged in", () => {
    show({ ...LOGGED_OUT, onlyHere: true });
    expect(screen.getByRole("alert").textContent).toBe(en.login.onlyHere);
  });
});

describe("rooms", () => {
  const lobby = (events: [string, unknown][]) =>
    events.reduce((state, [name, payload]) => applyEvent(state, name, payload), emptyLobby());

  it("does not put an agent with an unknown room into the lobby", () => {
    render(Rooms, {
      lobby: lobby([
        ["snapshot", { agents: { a: wire("a"), b: wire("b", { state: "thinking" }) } }],
        [
          "rooms_snapshot",
          {
            rooms: [
              { id: "lobby", name: null },
              { id: "r1", name: "Team" },
            ],
            memberships: { a: "r1" },
            snapshot_incomplete: true,
          },
        ],
      ]),
    });
    const section = (name: string) => screen.getByRole("heading", { name }).parentElement!;
    expect(within(section(en.rooms.lobby)).getByText(en.rooms.empty)).toBeTruthy();
    expect(within(section("Team")).getByText("A")).toBeTruthy();
    expect(within(section(en.rooms.unknownRoom)).getByText("B")).toBeTruthy();
    expect(screen.getByText(en.rooms.incomplete)).toBeTruthy();
  });

  it("says that the rooms have not arrived instead of showing none", () => {
    render(Rooms, { lobby: lobby([["snapshot", { agents: { a: wire("a") } }]]) });
    expect(screen.getByText(en.rooms.unknown)).toBeTruthy();
    expect(screen.getByText("A")).toBeTruthy();
  });

  it("shows agent names as text", () => {
    render(Rooms, {
      lobby: lobby([["snapshot", { agents: { a: wire("a", { display_name: "<b>x</b>" }) } }]]),
    });
    expect(screen.getByText("<b>x</b>")).toBeTruthy();
  });
});

it("has a Japanese text for every state", () => {
  expect(Object.keys(ja.states)).toEqual(Object.keys(en.states));
});

import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CookieApp } from "../src/cookie-app.svelte";
import { i18n } from "../src/i18n/index.svelte";
import { Push } from "../src/push.svelte";
import { SetupHint } from "../src/setup-hint.svelte";
import type { Session } from "../src/auth/session";
import CookieRoot from "../src/ui/CookieRoot.svelte";
import Root from "../src/ui/Root.svelte";
import { audio } from "./audio";
import { browser, noBrowser } from "./browser";
import { FakeApp } from "./fake-app.svelte";
import { NoticeLogin } from "./notice-bar-fixture.svelte";
import { changeMedia } from "./setup";
import { wire } from "./envelope";

const choices = { language: "en" as const, turn_ends: true, excluded: [] };
let abort: AbortController;

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  changeMedia("max-width: 640px");
  browser();
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("indexedDB", {});
  abort = new AbortController();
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
  abort.abort();
  changeMedia();
  noBrowser();
});

async function setup(mode: "device" | "cookie", signedIn = true) {
  const fake = new FakeApp(
    "#/",
    [
      ["rooms_snapshot", { rooms: [], memberships: {} }],
      ["history", { agents: {} }],
      ["snapshot", { agents: { a: wire("a") } }],
    ],
    {},
  );
  const login = new NoticeLogin();
  if (!signedIn) login.end();
  Object.defineProperty(fake, "session", { configurable: true, get: () => login.session });
  Object.defineProperty(fake, "signedIn", { configurable: true, get: () => login.signedIn });
  const session = {
    saved: true,
    login: { id: "one", user: "fixture:user", expiresAt: Date.now() + 172_800_000 },
    kept: () => true,
  } as unknown as Session;
  fake.notifier.start(abort.signal);
  const push = new Push(session, fake.notifier);
  push.joined(true);
  push.state = { kind: "state", generation: "one", matches: true, choices };
  const update = vi.spyOn(push, "update").mockResolvedValue();
  vi.spyOn(push, "prepare").mockImplementation(async () => {
    push.ready = true;
  });
  vi.spyOn(push, "stop").mockResolvedValue();
  Object.assign(fake, {
    setupHint: new SetupHint(localStorage),
    push,
    login: { kind: "checking" },
    logIn: vi.fn(),
    cancelLogin: vi.fn(),
    logOut: vi.fn(),
    retry: vi.fn(),
    confirmPush: vi.fn(async () => true),
  });
  if (mode === "cookie") render(CookieRoot, { app: fake as unknown as CookieApp });
  else render(Root, { app: fake.app });
  await tick();
  const menu = screen.queryByRole("button", { name: i18n.t.menu })!;
  return { fake, login, push, update, menu };
}

async function showMenu(menu: HTMLElement) {
  if (menu.getAttribute("aria-expanded") !== "true") await fireEvent.click(menu);
}

it.each(["device", "cookie"] as const)(
  "%s: switch, entry and language share one bar",
  async (mode) => {
    const { fake, update, menu } = await setup(mode);
    await showMenu(menu);
    const toggle = screen.getByRole("switch", { name: i18n.t.notices.label });
    expect(document.getElementById(toggle.getAttribute("aria-describedby")!)).not.toBeNull();
    const press = vi.spyOn(fake.notifier, "press").mockResolvedValue();
    await fireEvent.click(toggle);
    expect(press).toHaveBeenCalledOnce();
    const entry = screen.getByRole("button", { name: i18n.t.push.title });
    expect(entry.dataset.control).toBe("push");
    await fireEvent.change(screen.getByRole("combobox", { name: "Language" }), {
      target: { value: "ja" },
    });
    expect(update).toHaveBeenCalledOnce();
    expect(i18n.locale).toBe("ja");
  },
);

it.each(["device", "cookie"] as const)(
  "%s: a wide window has the controls in the menu after the login, and none before",
  async (mode) => {
    changeMedia();
    const { fake, menu } = await setup(mode);
    await fake.notifier.press();
    await tick();
    const find = () => [
      screen.queryByRole("switch", { name: i18n.t.notices.label }),
      screen.queryByRole("button", { name: i18n.t.notices.items }),
      screen.queryByRole("button", { name: i18n.t.push.title }),
      screen.queryByRole("combobox", { name: i18n.t.language }),
      screen.queryByRole("button", { name: /^(Log out|End the login)/ }),
    ];
    expect(find()).toEqual([null, null, null, null, null]);
    await fireEvent.click(menu);
    expect(find()).not.toContain(null);
    cleanup();
    const before = await setup(mode, false);
    expect(before.menu).toBeNull();
    expect(screen.getByRole("combobox", { name: i18n.t.language })).toBeDefined();
  },
);

it.each(["device", "cookie"] as const)(
  "%s: the switch of the sound is there with the notifications and plays",
  async (mode) => {
    const heard = audio();
    const { fake, menu } = await setup(mode);
    await showMenu(menu);
    const find = () => screen.queryByRole("switch", { name: i18n.t.notices.sound });
    expect(find()).toBeNull();
    await fake.notifier.press();
    await tick();
    await fireEvent.click(screen.getByRole("button", { name: i18n.t.notices.items }));
    const sound = find()!;
    expect(sound.getAttribute("aria-checked")).toBe("true");
    await fireEvent.click(sound);
    expect(sound.getAttribute("aria-checked")).toBe("false");
    await fireEvent.click(sound);
    await vi.waitFor(() => expect(heard.played).toHaveLength(1));
  },
);

it.each(["device", "cookie"] as const)(
  "%s: warning and registration failure are direct header children",
  async (mode) => {
    const { push } = await setup(mode);
    push.failure = "limit";
    await tick();
    const header = document.querySelector("header")!;
    const button = screen.getByRole("button", { name: i18n.t.push.check });
    expect(button.parentElement).toBe(header);
    push.warning = true;
    await tick();
    expect(screen.queryByRole("button", { name: i18n.t.push.check })).toBeNull();
    const warning = screen.getByRole("alert");
    expect(warning.parentElement).toBe(header);
    expect(warning.textContent).toBe(i18n.t.push.warning);
  },
);

it.each(["device", "cookie"] as const)(
  "%s: warning stays in header and language remains before login",
  async (mode) => {
    const { push, menu } = await setup(mode, false);
    push.warning = true;
    await tick();
    expect(screen.getByRole("alert").parentElement).toBe(document.querySelector("header"));
    await showMenu(menu);
    expect(screen.getByRole("combobox", { name: "Language" })).toBeDefined();
    expect(screen.queryByRole("button", { name: i18n.t.push.title })).toBeNull();
  },
);

it.each(["device", "cookie"] as const)(
  "%s: notification controls and registration failures require the operator role",
  async (mode) => {
    const { fake, push, menu } = await setup(mode);
    push.failure = "limit";
    fake.operator = false;
    await tick();
    await showMenu(menu);
    expect(screen.queryByRole("switch", { name: i18n.t.notices.label })).toBeNull();
    expect(screen.queryByRole("button", { name: i18n.t.push.title })).toBeNull();
    expect(screen.queryByRole("button", { name: i18n.t.push.check })).toBeNull();
  },
);

it.each(["device", "cookie"] as const)(
  "%s: dialog closes when the role or login ends",
  async (mode) => {
    for (const cause of ["role", "logout"] as const) {
      const { fake, login, menu } = await setup(mode);
      await showMenu(menu);
      await fireEvent.click(screen.getByRole("button", { name: i18n.t.push.title }));
      await tick();
      expect(screen.getByRole("dialog", { name: i18n.t.push.title })).toBeDefined();
      if (cause === "role") fake.operator = false;
      else login.end();
      await tick();
      expect(screen.queryByRole("dialog", { name: i18n.t.push.title })).toBeNull();
      cleanup();
    }
  },
);

it.each(["device", "cookie"] as const)(
  "%s: focus returns to the menu after the dialog closes",
  async (mode) => {
    const { menu } = await setup(mode);
    await showMenu(menu);
    const entry = screen.getByRole("button", { name: i18n.t.push.title });
    entry.focus();
    await fireEvent.click(entry);
    await tick();
    const dialog = screen.getByRole("dialog", { name: i18n.t.push.title });
    expect(dialog.closest("header")).toBeNull();
    (dialog as HTMLDialogElement).close();
    await tick();
    await Promise.resolve();
    expect(document.activeElement).toBe(menu);
  },
);

it.each(["device", "cookie"] as const)(
  "%s: focus returns when the failure button disappears",
  async (mode) => {
    const { push, menu } = await setup(mode);
    push.failure = "limit";
    await tick();
    const button = screen.getByRole("button", { name: i18n.t.push.check });
    button.focus();
    await fireEvent.click(button);
    await tick();
    const dialog = screen.getByRole("dialog", { name: i18n.t.push.title });
    push.failure = undefined;
    await tick();
    expect(screen.queryByRole("button", { name: i18n.t.push.check })).toBeNull();
    (dialog as HTMLDialogElement).close();
    await tick();
    await Promise.resolve();
    expect(document.activeElement).toBe(menu);
  },
);

it("clears a cookie check failure when retry succeeds", async () => {
  const { fake, menu } = await setup("cookie");
  const confirm = vi.mocked(
    (fake as unknown as { confirmPush: () => Promise<boolean> }).confirmPush,
  );
  confirm.mockResolvedValueOnce(false).mockResolvedValue(true);
  await showMenu(menu);
  await fireEvent.click(screen.getByRole("button", { name: i18n.t.push.title }));
  await tick();
  const dialog = screen.getByRole("dialog", { name: i18n.t.push.title });
  expect(within(dialog).getByText(i18n.t.notices.states.failed)).toBeDefined();
  await fireEvent.click(within(dialog).getByRole("button", { name: i18n.t.push.retry }));
  await tick();
  expect(within(dialog).queryByText(i18n.t.notices.states.failed)).toBeNull();
  expect(confirm).toHaveBeenCalledTimes(2);
});

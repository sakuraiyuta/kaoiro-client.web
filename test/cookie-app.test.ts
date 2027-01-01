import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CookieApp } from "../src/cookie-app.svelte";
import { i18n } from "../src/i18n/index.svelte";
import { Notifier } from "../src/notifier.svelte";
import { SetupHint } from "../src/setup-hint.svelte";
import type { OpenTransport, TransportHandlers } from "../src/protocol/connection";
import { PRODUCT_NAME } from "../src/product";
import { Push } from "../src/push.svelte";
import CookieRoot from "../src/ui/CookieRoot.svelte";
import { directories } from "../src/ui/launch";
import { changeMedia } from "./setup";
import { question, wire } from "./envelope";
import { audio } from "./audio";
import { browser, noBrowser } from "./browser";

class LogoutChannel extends EventTarget {
  static all = new Set<LogoutChannel>();

  constructor(readonly name: string) {
    super();
    LogoutChannel.all.add(this);
  }

  postMessage(data: unknown) {
    for (const other of LogoutChannel.all) {
      if (other !== this && other.name === this.name) {
        other.dispatchEvent(new MessageEvent("message", { data }));
      }
    }
  }

  close() {
    LogoutChannel.all.delete(this);
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

const empty = (status: number) => new Response(null, { status });
const json = (body: unknown) => Response.json(body);
const reply = (user?: string) => json({ ticket: "trial-ticket", user });
const transports: TransportHandlers[] = [];
const stop: Array<() => void> = [];
const calls = vi.fn<(path: string, init: RequestInit) => Promise<Response>>();
let health: () => Promise<Response>;
let ticket: () => Promise<Response>;
let refresh: () => Promise<Response>;
let logout: () => Promise<Response>;
let methods: () => Promise<Response>;
let posts: () => Promise<Response>;

async function flush() {
  await vi.advanceTimersByTimeAsync(0);
  await tick();
}

function start() {
  const open: OpenTransport = (_, handlers) => {
    transports.push(handlers);
    return {
      push: async () => ({ kind: "ok", reply: {} }),
      offer: () => "sent",
      close: vi.fn(),
    };
  };
  const app = new CookieApp(open);
  stop.push(app.start());
  return app;
}

function joined(transport: TransportHandlers, id: string, operator = false) {
  transport.joined(operator ? { action_marker: "v1" } : {});
  transport.event("snapshot", { agents: { [id]: wire(id) } });
  transport.event("rooms_snapshot", { rooms: [], memberships: {} });
  if (operator) transport.event("history", { agents: {} });
}

const taken = (path: string) => calls.mock.calls.filter(([url]) => url === path);

beforeEach(() => {
  vi.useFakeTimers();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  changeMedia();
  directories.forget();
  localStorage.removeItem("kaoiro-client-ng.notification-setup-hint");
  vi.stubGlobal("BroadcastChannel", LogoutChannel);
  i18n.locale = "en";
  history.replaceState(null, "", "/web/index.html");
  transports.length = 0;
  health = async () => json({ build_version: "2027.01.01.1" });
  ticket = async () => empty(401);
  refresh = async () => empty(204);
  logout = async () => empty(204);
  methods = async () => json({ token: true, oauth: ["google", "unknown", "github"] });
  posts = async () => empty(204);
  calls.mockImplementation(async (path) => {
    switch (path) {
      case "/api/health":
        return health();
      case "/session/ticket":
        return ticket();
      case "/session/auth-methods":
        return methods();
      case "/session/new":
        return posts();
      case "/session/refresh":
        return refresh();
      case "/session":
        return logout();
      case "/api/personas":
        return json({ personas: {} });
      default:
        throw Error(`Unexpected request: ${path}`);
    }
  });
  vi.stubGlobal("fetch", (input: string, init: RequestInit) =>
    calls(new URL(input).pathname, init),
  );
});

afterEach(() => {
  cleanup();
  for (const end of stop.splice(0)) end();
  LogoutChannel.all.clear();
  calls.mockReset();
  noBrowser();
  vi.useRealTimers();
});

it("checks the cookie on entry, retries failure and rechecks on focus", async () => {
  ticket = async () => empty(503);
  const app = start();
  render(CookieRoot, { app });
  await flush();
  expect(app.login).toEqual({ kind: "unavailable", initial: true });
  expect(screen.getByText("Unable to reach the server. Trying again shortly.")).toBeDefined();
  expect(taken("/session/ticket")).toHaveLength(1);
  const automatic = deferred<Response>();
  ticket = () => automatic.promise;
  const retry = screen.getByRole("button", { name: "Try now" });
  retry.focus();
  const heading = document.getElementById("login-title")!;
  const focusBeforeRemoval = vi.fn(() => retry.isConnected);
  heading.addEventListener("focus", focusBeforeRemoval);
  await vi.advanceTimersByTimeAsync(1_301);
  expect(taken("/session/ticket")).toHaveLength(2);
  expect(screen.getByRole("button", { name: "Try now" })).toBe(retry);
  expect(screen.getByText("Connecting…")).toBeDefined();
  expect(document.activeElement).toBe(retry);
  automatic.resolve(empty(503));
  await flush();

  ticket = async () => empty(401);
  await fireEvent.click(retry);
  await flush();
  expect(app.login).toMatchObject({ kind: "methods", providers: ["google", "github"] });
  expect(taken("/session/ticket")).toHaveLength(3);
  expect(focusBeforeRemoval.mock.results[0]?.value).toBe(true);
  expect(heading.textContent).toBe("Log in");
  expect(document.title).toBe(PRODUCT_NAME);
  expect(document.activeElement).toBe(heading);

  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  window.dispatchEvent(new Event("focus"));
  await vi.advanceTimersByTimeAsync(30_000);
  expect(taken("/session/ticket")).toHaveLength(3);
});

it("scrubs navigation credentials and submits a typed token only as a same-origin JSON request", async () => {
  history.replaceState(
    { keep: true },
    "",
    "/web/index.html?token=x&launch_ticket=y&auth_error=not_allowed&note=1#/",
  );
  const app = start();
  render(CookieRoot, { app });
  await flush();
  expect(location.pathname + location.search + location.hash).toBe("/web/index.html?note=1#/");
  expect(history.state).toEqual({ keep: true });
  expect(taken("/session/new")).toHaveLength(0);
  expect(screen.getByText("This account is not allowed to log in.")).toBeDefined();
  expect(screen.getByRole("link", { name: "Open the legacy dashboard" }).getAttribute("href")).toBe(
    "/index.html",
  );

  ticket = async () => reply();
  const field = screen.getByLabelText("Shared token") as HTMLInputElement;
  await fireEvent.input(field, { target: { value: " example-only " } });
  await fireEvent.submit(field.form!);
  await flush();
  expect(field.value).toBe("");
  expect(app.signedIn).toBe(true);
  joined(transports.at(-1)!, "viewer");
  await flush();
  expect(app.operator).toBe(false);
  expect(taken("/session/new")).toHaveLength(1);
  expect(taken("/session/new")[0]?.[1]).toMatchObject({
    method: "POST",
    body: '{"token":"example-only"}',
    headers: { "Content-Type": "application/json" },
  });
  for (const [, init] of calls.mock.calls) {
    expect(init).toMatchObject({ credentials: "same-origin", redirect: "error" });
    expect(new Headers(init.headers).has("Authorization")).toBe(false);
  }
  await fireEvent.click(screen.getByText("Menu"));
  expect(screen.queryByRole("switch", { name: /Notifications/ })).toBeNull();
  expect(screen.getByText("2027.01.01.1")).toBeDefined();
  expect(screen.getByRole("link", { name: "Open the legacy dashboard" }).getAttribute("href")).toBe(
    "/index.html",
  );
});

it("uses advertised OAuth buttons and disables them during a token request", async () => {
  methods = async () => json({ token: true, oauth: ["google", "nextcloud", "other"] });
  const app = start();
  render(CookieRoot, { app });
  await flush();
  const google = screen.getByRole<HTMLButtonElement>("button", { name: "Log in with Google" });
  const nextcloud = screen.getByRole<HTMLButtonElement>("button", {
    name: "Log in with Nextcloud",
  });
  expect(screen.queryByRole("button", { name: "Log in with GitHub" })).toBeNull();
  expect(google.querySelector("img")?.alt).toBe("");
  expect(nextcloud.querySelector("img")?.alt).toBe("");

  const assign = vi.fn();
  vi.stubGlobal("location", { assign });
  app.provider("github");
  expect(assign).not.toHaveBeenCalled();
  await fireEvent.click(google);
  await fireEvent.click(nextcloud);
  expect(assign.mock.calls).toEqual([["/auth/google?client=web"], ["/auth/nextcloud?client=web"]]);
  assign.mockClear();

  const field = screen.getByLabelText<HTMLInputElement>("Shared token");
  field.focus();
  const pending = deferred<Response>();
  posts = () => pending.promise;
  const submit = app.logIn("example-only");
  await tick();
  expect(field.readOnly).toBe(true);
  expect(document.activeElement).toBe(field);
  expect(google.disabled).toBe(true);
  expect(nextcloud.disabled).toBe(true);
  app.provider("google");
  expect(assign).not.toHaveBeenCalled();
  pending.resolve(empty(401));
  await submit;
  await tick();
  expect(google.disabled).toBe(false);
  expect(field.readOnly).toBe(false);
  expect(document.activeElement).toBe(field);
});

it("retries only the login methods when their response fails after a 401", async () => {
  methods = async () => empty(503);
  const app = start();
  await flush();
  expect(app.login).toEqual({ kind: "unavailable" });
  expect(taken("/session/ticket")).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(1_301);
  expect(taken("/session/auth-methods")).toHaveLength(2);
  expect(taken("/session/ticket")).toHaveLength(1);
  methods = async () => json({ token: true, oauth: [] });
  app.retry();
  await flush();
  expect(app.login.kind).toBe("methods");
  expect(taken("/session/ticket")).toHaveLength(1);
});

it("announces the setup hint once and dismisses it across tabs", async () => {
  browser("default");
  vi.stubGlobal("isSecureContext", true);
  ticket = async () => reply("A");
  const app = start();
  render(CookieRoot, { app });
  const status = screen
    .getAllByRole("status")
    .find((node) => node.parentElement?.tagName === "DIV" && node.textContent === "")!;
  const changes: string[] = [];
  const observer = new MutationObserver(() => changes.push(status.textContent ?? ""));
  observer.observe(status, { childList: true, characterData: true, subtree: true });
  await flush();
  joined(transports.at(-1)!, "agent", true);
  await flush();
  expect(screen.getByText(i18n.t.setupHint.off)).toBe(status);
  expect(changes).toEqual([i18n.t.setupHint.off]);
  const before = changes.length;
  expect(before).toBe(1);
  expect(status.querySelector("button, a")).toBeNull();
  app.reconnect();
  await flush();
  joined(transports.at(-1)!, "agent", true);
  await flush();
  expect(changes.length).toBe(before);
  localStorage.setItem("kaoiro-client-ng.notification-setup-hint", "done");
  window.dispatchEvent(
    new StorageEvent("storage", { key: "kaoiro-client-ng.notification-setup-hint" }),
  );
  await flush();
  expect(screen.queryByText(i18n.t.setupHint.off)).toBeNull();
  observer.disconnect();
  noBrowser();
});

it.each([
  ["denied", true, "blocked"],
  ["default", false, "insecure"],
] as const)("shows the %s setup hint", async (permission, secure, key) => {
  if (secure) browser(permission);
  vi.stubGlobal("isSecureContext", secure);
  ticket = async () => reply("A");
  const app = start();
  render(CookieRoot, { app });
  await flush();
  joined(transports.at(-1)!, "agent", true);
  await flush();
  expect(screen.getByText(i18n.t.setupHint[key])).toBeTruthy();
  if (!secure) {
    const hint = screen.getByText(i18n.t.setupHint.insecure);
    expect(hint.textContent).toContain("open Menu, then Notification items, and turn on Sound.");
    expect(hint.parentElement!.querySelector("a")).toBeNull();
    expect(hint.getAttribute("role")).toBe("status");
  }
  await fireEvent.click(screen.getByRole("button", { name: i18n.t.setupHint.dismiss }));
  expect(localStorage.getItem("kaoiro-client-ng.notification-setup-hint")).toBe("done");
  noBrowser();
});

it.each([true, false])(
  "dismisses for Sound in another tab only on HTTP, secure %s",
  async (secure) => {
    vi.stubGlobal("isSecureContext", secure);
    const key = "kaoiro-client-ng.sound";
    localStorage.setItem(key, "off");
    ticket = async () => reply("A");
    const app = start();
    render(CookieRoot, { app });
    await flush();
    joined(transports.at(-1)!, "agent", true);
    await flush();
    const hint = () => screen.queryByRole("button", { name: i18n.t.setupHint.dismiss });
    expect(hint()).not.toBeNull();
    for (const value of ["on", "off"]) {
      localStorage.setItem(key, value);
      window.dispatchEvent(new StorageEvent("storage", { key }));
      await flush();
      expect(hint() === null).toBe(!secure);
      expect(new SetupHint(localStorage).done).toBe(!secure);
    }
    localStorage.removeItem(key);
  },
);

it("keeps a dismissal in this document when storage fails", () => {
  const storage = {
    getItem: vi.fn(() => null),
    setItem: vi.fn(() => {
      throw new Error("unavailable");
    }),
  } as unknown as Storage;
  const hint = new SetupHint(storage);
  expect(hint.done).toBe(false);
  hint.dismiss();
  hint.onStorage(new StorageEvent("storage", { key: null }));
  expect(hint.done).toBe(true);
  expect(new SetupHint(storage).done).toBe(false);
  vi.mocked(storage.getItem).mockImplementation(() => {
    throw new Error("unavailable");
  });
  expect(new SetupHint(storage).done).toBeNull();
});

it("hides the hint from a viewer and explains unavailable browser APIs to an operator", async () => {
  vi.stubGlobal("isSecureContext", true);
  ticket = async () => reply("A");
  const app = start();
  render(CookieRoot, { app });
  await flush();
  expect(screen.queryByRole("button", { name: i18n.t.setupHint.dismiss })).toBeNull();
  joined(transports.at(-1)!, "viewer");
  await flush();
  expect(screen.queryByRole("button", { name: i18n.t.setupHint.dismiss })).toBeNull();
  app.reconnect();
  await flush();
  joined(transports.at(-1)!, "operator", true);
  await flush();
  expect(screen.getByText(i18n.t.setupHint.unavailable)).toBeTruthy();
});

it("offers the hint with a closed-tab subscription while page notifications are off", async () => {
  const its = browser("granted");
  const subscription = { endpoint: "https://push.test/example" };
  const getSubscription = vi.fn(async () => subscription);
  its.found = Object.assign(its.registration, {
    scope: location.origin + "/web/",
    pushManager: { getSubscription },
  });
  vi.stubGlobal("isSecureContext", true);
  localStorage.removeItem("kaoiro-client-ng.notifications");
  ticket = async () => reply("A");
  const app = start();
  render(CookieRoot, { app });
  await flush();
  joined(transports.at(-1)!, "agent", true);
  await flush();
  expect(await navigator.serviceWorker.getRegistration("/web/")).toBe(its.found);
  expect(await getSubscription()).toBe(subscription);
  expect(app.notifier.state).toBe("off");
  expect(screen.getByText(i18n.t.setupHint.off)).toBeTruthy();
  noBrowser();
});

it("waits while the page switch is preparing", async () => {
  const its = browser("granted");
  const pending = deferred<object>();
  its.register.mockImplementation(() => pending.promise);
  vi.stubGlobal("isSecureContext", true);
  ticket = async () => reply("A");
  const app = start();
  render(CookieRoot, { app });
  await flush();
  joined(transports.at(-1)!, "agent", true);
  await flush();
  await fireEvent.click(screen.getByText("Menu"));
  await fireEvent.click(screen.getByRole("switch", { name: /Notifications/ }));
  await flush();
  expect(app.notifier.state).toBe("preparing");
  expect(screen.queryByRole("button", { name: i18n.t.setupHint.dismiss })).toBeNull();
  pending.resolve(its.registration);
  await flush();
  expect(app.notifier.state).toBe("on");
  expect(localStorage.getItem("kaoiro-client-ng.notification-setup-hint")).toBe("done");
  noBrowser();
});

it("offers page and closed-tab notifications after login", async () => {
  const its = browser("default");
  try {
    ticket = async () => reply("opaque-only");
    const app = start();
    render(CookieRoot, { app });
    await flush();
    joined(transports[0]!, "agent", true);
    await flush();
    await fireEvent.click(screen.getByText("Menu"));
    expect(screen.queryByText("opaque-only")).toBeNull();
    const toggle = screen.getByRole("switch", { name: /Notifications/ });
    expect(screen.getByText("Notifications with tabs closed")).toBeDefined();
    expect(its.register).not.toHaveBeenCalled();
    expect(its.Notification.requestPermission).not.toHaveBeenCalled();
    its.Notification.requestPermission.mockImplementation(async () => {
      its.Notification.permission = "granted";
      return "granted";
    });
    await fireEvent.click(toggle);
    await flush();
    expect(its.register).toHaveBeenCalledWith("/web/notifications.js");
    expect(localStorage.getItem("kaoiro-client-ng.notification-setup-hint")).toBe("done");
    expect(screen.queryByRole("button", { name: i18n.t.setupHint.dismiss })).toBeNull();
  } finally {
    noBrowser();
  }
});

it("tells a new wait and closes it on logout", async () => {
  const its = browser();
  its.focus(false);
  localStorage.setItem("kaoiro-client-ng.notifications", "on");
  try {
    ticket = async () => reply("first");
    const app = start();
    await flush();
    joined(transports.at(-1)!, "agent", true);
    transports.at(-1)!.event("action_marker_snapshot", { agents: {}, requests: {} });
    await flush();
    its.asked.length = 0;
    transports.at(-1)!.event("envelope", question("agent", "new"));
    expect(its.asked).toEqual([expect.objectContaining({ type: "show" })]);
    await app.logOut();
    expect(its.asked).toContainEqual({ type: "close", all: true });
    expect(its.asked).not.toContainEqual({ type: "close", all: false });
  } finally {
    noBrowser();
    localStorage.removeItem("kaoiro-client-ng.notifications");
  }
});

it.each(["shown", "logout", "401", "role", "user"])(
  "has the switch and the sound: %s",
  async (event) => {
    const its = browser();
    const heard = audio();
    its.focus(false);
    localStorage.setItem("kaoiro-client-ng.notifications", "on");
    try {
      ticket = async () => reply("first");
      const app = start();
      render(CookieRoot, { app });
      await flush();
      joined(transports.at(-1)!, "agent", true);
      transports.at(-1)!.event("action_marker_snapshot", { agents: {}, requests: {} });
      await flush();
      expect(screen.queryByRole("dialog")).toBeNull();
      transports.at(-1)!.event("envelope", question("agent", "new"));
      if (event === "logout") await app.logOut();
      if (event === "401") ticket = async () => empty(401);
      if (event === "user") ticket = async () => reply("second");
      if (["401", "role", "user"].includes(event)) app.reconnect();
      await flush();
      if (event === "role") joined(transports.at(-1)!, "agent", false);
      for (const port of its.ports.flat()) port.postMessage(null);
      await flush();
      expect(heard.played).toEqual(event === "shown" ? [[1047, 1319, 1568]] : []);
    } finally {
      noBrowser();
      localStorage.removeItem("kaoiro-client-ng.notifications");
    }
  },
);

it.each([true, false])("uses the shared notice tag when push is active: %s", async (active) => {
  const its = browser();
  its.focus(false);
  localStorage.setItem("kaoiro-client-ng.notifications", "on");
  try {
    ticket = async () => reply("A");
    const app = start();
    await flush();
    joined(transports.at(-1)!, "agent", true);
    transports.at(-1)!.event("action_marker_snapshot", { agents: {}, requests: {} });
    await flush();
    app.push.state = {
      kind: "state",
      generation: "g",
      matches: active,
      expiresAt: Date.now() + 60000,
    };
    its.asked.length = 0;
    transports.at(-1)!.event("envelope", question("agent", "new"));
    const notice = its.asked.find((item) => item.type === "show");
    expect(notice).toBeDefined();
    expect(notice!.tag === "kaoiro:wait").toBe(active);
  } finally {
    noBrowser();
    localStorage.removeItem("kaoiro-client-ng.notifications");
  }
});

it("closes it on logout even before a lobby is joined", async () => {
  const its = browser();
  localStorage.setItem("kaoiro-client-ng.notifications", "on");
  try {
    ticket = async () => reply("first");
    const app = start();
    await flush();
    expect(app.link.lobby).toBeNull();
    its.asked.length = 0;
    app.notifier.tell({ tag: "q", title: "notice", body: "waiting" });
    await app.logOut();
    expect(its.asked).toContainEqual({ type: "close", all: true });
    expect(its.asked).not.toContainEqual({ type: "close", all: false });
  } finally {
    noBrowser();
    localStorage.removeItem("kaoiro-client-ng.notifications");
  }
});

it.each(["logout", "401", "role", "user", "revoked"])(
  "closes another page's notices on %s",
  async (event) => {
    const its = browser();
    its.focus(false);
    its.found = its.registration;
    localStorage.setItem("kaoiro-client-ng.notifications", "on");
    const other = new Notifier(localStorage, "/web/");
    const lifetime = new AbortController();
    try {
      ticket = async () => reply("first");
      const app = start();
      other.start(lifetime.signal);
      await flush();
      const transport = transports.at(-1)!;
      transport.joined({ action_marker: "v1", client_list: "v1" });
      transport.event("snapshot", { agents: { agent: wire("agent") } });
      transport.event("rooms_snapshot", { rooms: [], memberships: {} });
      transport.event("history", { agents: {} });
      await flush();
      other.tell({ tag: "q", title: "another page", body: "waiting" });
      expect(its.asked).toContainEqual(expect.objectContaining({ type: "show" }));
      its.asked.length = 0;
      if (event === "logout") await app.logOut();
      else {
        if (event === "401") ticket = async () => empty(401);
        if (event === "user") ticket = async () => reply("second");
        app.reconnect();
        await flush();
        if (event === "role") joined(transports.at(-1)!, "agent", false);
        if (event === "revoked") transports.at(-1)!.joined({ action_marker: "v1" });
      }
      await flush();
      expect(its.asked).toContainEqual({ type: "close", all: true });
      if (event === "revoked") expect(app.link.lobby).toBeNull();
    } finally {
      lifetime.abort();
      noBrowser();
      localStorage.removeItem("kaoiro-client-ng.notifications");
    }
  },
);

it("closes only this page's notice when its waiting count becomes zero", async () => {
  const its = browser();
  its.focus(false);
  localStorage.setItem("kaoiro-client-ng.notifications", "on");
  try {
    ticket = async () => reply("first");
    start();
    await flush();
    const transport = transports.at(-1)!;
    joined(transport, "agent", true);
    transport.event("action_marker_snapshot", { agents: {}, requests: {} });
    await flush();
    transport.event("envelope", question("agent", "new"));
    expect(its.asked).toContainEqual(expect.objectContaining({ type: "show" }));
    its.asked.length = 0;
    transport.event("envelope", wire("agent"));
    expect(its.asked).toContainEqual({ type: "close", all: false, waiting: true });
    expect(its.asked).not.toContainEqual({ type: "close", all: true });
  } finally {
    noBrowser();
    localStorage.removeItem("kaoiro-client-ng.notifications");
  }
});

it("treats waits after role loss as the first look again", async () => {
  const its = browser();
  its.focus(false);
  localStorage.setItem("kaoiro-client-ng.notifications", "on");
  try {
    ticket = async () => reply("first");
    const app = start();
    await flush();
    joined(transports.at(-1)!, "agent", true);
    transports.at(-1)!.event("action_marker_snapshot", { agents: {}, requests: {} });
    await flush();
    transports.at(-1)!.event("envelope", question("agent", "first"));
    expect(its.asked).toContainEqual(expect.objectContaining({ type: "show" }));
    app.reconnect();
    await flush();
    joined(transports.at(-1)!, "agent", false);
    app.reconnect();
    await flush();
    its.asked.length = 0;
    const transport = transports.at(-1)!;
    transport.joined({ action_marker: "v1" });
    transport.event("snapshot", { agents: { agent: question("agent", "second") } });
    transport.event("rooms_snapshot", { rooms: [], memberships: {} });
    transport.event("action_marker_snapshot", { agents: {}, requests: {} });
    transport.event("history", { agents: {} });
    await flush();
    expect(its.asked).not.toContainEqual(expect.objectContaining({ type: "show" }));
  } finally {
    noBrowser();
    localStorage.removeItem("kaoiro-client-ng.notifications");
  }
});

it("shows the trial launcher without offering token entry and distinguishes token failures", async () => {
  methods = async () => json({ token: false, oauth: [], standalone: true });
  const app = start();
  render(CookieRoot, { app });
  await flush();
  expect(screen.getByText(`Open ${PRODUCT_NAME} from the trial launcher to log in.`)).toBeDefined();
  expect(screen.queryByLabelText("Shared token")).toBeNull();

  cleanup();
  stop.pop()!();
  methods = async () => json({ token: true, oauth: [] });
  const tokenApp = start();
  render(CookieRoot, { app: tokenApp });
  await flush();
  posts = async () => empty(401);
  await tokenApp.logIn("example-only");
  await flush();
  expect(screen.getByText("The server did not accept that token.")).toBeDefined();
  posts = async () => empty(415);
  await tokenApp.logIn("example-only");
  await flush();
  expect(screen.getByText("Unable to log in. Enter the token and try again.")).toBeDefined();
});

it("replaces the visible workspace only when a reconnect identifies a different user", async () => {
  ticket = async () => reply("first");
  const app = start();
  const close = vi.spyOn(app.notifier, "closeAll");
  await flush();
  joined(transports.at(-1)!, "first-agent", true);
  await flush();
  const first = app.workspace!;
  first.drafts.set("first-agent", "draft");
  directories.keep("host", "/work");
  app.reconnect();
  await flush();
  expect(app.workspace).toBe(first);
  expect(app.workspace!.drafts.get("first-agent")).toBe("draft");
  expect(directories.read("host")).toBe("/work");
  expect(app.link.lobby?.agents.has("first-agent")).toBe(true);
  expect(app.link.staleSince).not.toBeNull();

  ticket = async () => reply();
  close.mockClear();
  app.reconnect();
  await flush();
  expect(close).toHaveBeenCalled();
  expect(app.workspace).not.toBe(first);
  expect(app.workspace!.drafts.size).toBe(0);
  expect(directories.read("host")).toBeNull();
  expect(app.link.lobby).toBeNull();
  joined(transports.at(-1)!, "second-agent");
  expect(app.operator).toBe(false);

  const tokenWorkspace = app.workspace!;
  ticket = async () => reply("next");
  app.reconnect();
  await flush();
  expect(app.workspace).not.toBe(tokenWorkspace);
  expect(app.link.lobby).toBeNull();
});

it("clears a token workspace on 401 even if the next ticket also has no user", async () => {
  ticket = async () => reply();
  const app = start();
  const close = vi.spyOn(app.notifier, "closeAll");
  await flush();
  joined(transports.at(-1)!, "agent");
  const old = app.workspace!;
  old.drafts.set("agent", "draft");
  ticket = async () => empty(401);
  close.mockClear();
  app.reconnect();
  await flush();
  expect(close).toHaveBeenCalled();
  expect(app.signedIn).toBe(false);
  expect(app.workspace).toBeNull();
  expect(app.link.lobby).toBeNull();
  ticket = async () => reply();
  await app.logIn("example-only");
  await flush();
  expect(app.workspace).not.toBe(old);
  expect(app.workspace!.drafts.size).toBe(0);
});

it("checks for an old registration when the first ticket returns 401", async () => {
  const app = start();
  const visit = vi.spyOn(app.push, "visit");
  await flush();
  expect(visit).toHaveBeenCalledWith("open");
});

it.each(["pending", "network failure"])("does not check enrollment on ticket %s", async (phase) => {
  const pending = deferred<Response>();
  ticket = phase === "pending" ? () => pending.promise : async () => empty(503);
  const visit = vi.spyOn(Push.prototype, "visit");
  const app = start();
  const ask = vi.spyOn(app.notifier, "ask");
  await flush();
  window.dispatchEvent(new Event("focus"));
  await flush();
  expect(visit).not.toHaveBeenCalled();
  expect(ask).not.toHaveBeenCalled();
  if (phase === "pending") {
    pending.resolve(empty(401));
    await flush();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ type: "check", user: "" }));
  }
});

it("does not probe or check on focus when another tab logs in", async () => {
  const a = start();
  await flush();
  const ask = vi.spyOn(a.notifier, "ask");
  ticket = async () => reply("B");
  start();
  await flush();
  const count = taken("/session/ticket").length;
  window.dispatchEvent(new Event("focus"));
  await flush();
  expect(a.signedIn).toBe(false);
  expect(ask).not.toHaveBeenCalled();
  expect(taken("/session/ticket")).toHaveLength(count + 1);
});

it("does not stop a newer owner's enrollment when a stale tab gets focus", async () => {
  ticket = async () => reply("A");
  const a = start();
  await flush();
  joined(transports.at(-1)!, "a", true);
  const stopPush = vi.spyOn(a.push, "stop");
  const record = { owner: "B", consent: true, subscription: true };
  vi.spyOn(a.notifier, "ask").mockImplementation(async (message) => {
    if (
      (message.type === "stop" && (message.mode === "all" || message.user === record.owner)) ||
      (message.type === "check" && (!message.kept || message.user !== record.owner))
    ) {
      record.consent = record.subscription = false;
    }
    return message.type === "check"
      ? { kind: "state", generation: "b", matches: record.subscription }
      : { kind: "different" };
  });
  ticket = async () => reply("B");
  start();
  await flush();
  joined(transports.at(-1)!, "b", true);
  window.dispatchEvent(new Event("focus"));
  await flush();
  expect(stopPush).toHaveBeenCalledTimes(1);
  expect(stopPush).toHaveBeenCalledWith("owner");
  expect(a.signedIn).toBe(true);
  expect(record).toEqual({ owner: "B", consent: true, subscription: true });
});

it.each(["401", "failure"])("does not probe on logged-out focus with %s", async (result) => {
  const app = start();
  await flush();
  const ask = vi.spyOn(app.notifier, "ask");
  const count = taken("/session/ticket").length;
  ticket = async () => empty(result === "401" ? 401 : 503);
  window.dispatchEvent(new Event("focus"));
  await flush();
  expect(taken("/session/ticket")).toHaveLength(count);
  expect(ask).not.toHaveBeenCalled();
});

it("checks enrollment on focus after confirming the same cookie owner", async () => {
  ticket = async () => reply("A");
  const app = start();
  await flush();
  const ask = vi.spyOn(app.notifier, "ask");
  window.dispatchEvent(new Event("focus"));
  await flush();
  expect(ask).toHaveBeenCalledWith(
    expect.objectContaining({ type: "check", user: "A", kept: true }),
  );
});

it("retries a failed stop on focus even when the ticket read fails", async () => {
  ticket = async () => reply("A");
  const app = start();
  await flush();
  const ask = vi
    .spyOn(app.notifier, "ask")
    .mockResolvedValueOnce({ kind: "failed" })
    .mockResolvedValue({ kind: "stopped" });
  await app.push.stop("owner");
  ticket = async () => empty(503);
  window.dispatchEvent(new Event("focus"));
  await flush();
  expect(ask.mock.calls.filter(([m]) => m.type === "stop")).toHaveLength(2);
  expect(ask.mock.calls.filter(([m]) => m.type === "check")).toHaveLength(0);
});

it.each(["login", "loggingOut", "unconfirmedLogout"])(
  "does not probe on focus or restore while %s",
  async (phase) => {
    if (phase !== "login") ticket = async () => reply("A");
    const app = start();
    render(CookieRoot, { app });
    await flush();
    const pending = deferred<Response>();
    if (phase !== "login") {
      logout = () => pending.promise;
      void app.logOut();
      if (phase === "unconfirmedLogout") {
        pending.resolve(empty(503));
        await flush();
      }
    }
    await flush();
    const field = document.querySelector<HTMLInputElement>('input[type="password"]');
    if (phase === "login") {
      expect(field).not.toBeNull();
      await fireEvent.input(field!, { target: { value: "unfinished" } });
    }
    const view = app.login;
    const count = taken("/session/ticket").length;
    const ask = vi.spyOn(app.notifier, "ask");
    ticket = async () => reply("B");
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    await flush();
    expect(taken("/session/ticket")).toHaveLength(count);
    expect(ask).not.toHaveBeenCalledWith(expect.objectContaining({ type: "check" }));
    expect(app.login).toBe(view);
    if (phase === "login") {
      expect(document.querySelector('input[type="password"]')).toBe(field);
      expect(field!.value).toBe("unfinished");
    }
    pending.resolve(empty(204));
  },
);

it.each(["focus", "restore", "dialog", "refresh"])(
  "does not act for a stale owner at %s",
  async (entry) => {
    ticket = async () => reply("A");
    refresh = async () => empty(503);
    const app = start();
    await flush();
    joined(transports[0]!, "a", true);
    const record = { owner: "B", consent: true, subscription: true };
    let currentOwner = "A";
    const syncedOwners: string[] = [];
    const ask = vi.spyOn(app.notifier, "ask").mockImplementation(async (message) => {
      if (message.type === "check") currentOwner = message.user;
      if (
        (message.type === "stop" && (message.mode === "all" || message.user === record.owner)) ||
        (message.type === "check" && (!message.kept || message.user !== record.owner))
      )
        record.consent = record.subscription = false;
      return message.type === "check"
        ? { kind: "state", generation: "b", matches: record.subscription }
        : { kind: "different" };
    });
    vi.spyOn(app.push, "sync").mockImplementation(async () => {
      syncedOwners.push(currentOwner);
    });
    ticket = async () => reply("B");
    refresh = async () => empty(204);
    if (entry === "focus") window.dispatchEvent(new Event("focus"));
    else if (entry === "restore")
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    else if (entry === "dialog") expect(await app.confirmPush()).toBe(false);
    else await vi.advanceTimersByTimeAsync(12 * 60 * 60 * 1_000);
    await flush();
    expect(ask).not.toHaveBeenCalledWith(expect.objectContaining({ type: "check", user: "A" }));
    expect(app.signedIn).toBe(true);
    expect(record).toEqual({ owner: "B", consent: true, subscription: true });
    expect(syncedOwners).not.toContain("A");
  },
);

it.each(["focus", "restore", "dialog", "refresh"])(
  "ignores failed owner checks at %s",
  async (entry) => {
    ticket = async () => reply("A");
    refresh = async () => empty(503);
    const app = start();
    await flush();
    joined(transports[0]!, "a", true);
    const visit = vi.spyOn(app.push, "visit");
    const sync = vi.spyOn(app.push, "sync");
    ticket = async () => empty(503);
    refresh = async () => empty(204);
    if (entry === "focus") window.dispatchEvent(new Event("focus"));
    else if (entry === "restore")
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    else if (entry === "dialog") expect(await app.confirmPush()).toBe(false);
    else await vi.advanceTimersByTimeAsync(12 * 60 * 60 * 1_000);
    await flush();
    expect(visit).not.toHaveBeenCalled();
    expect(sync).not.toHaveBeenCalled();
    expect(app.signedIn).toBe(true);
  },
);

it.each(["focus", "restore", "dialog", "refresh"])(
  "ends the login on owner-check 401 at %s",
  async (entry) => {
    ticket = async () => reply("A");
    refresh = async () => empty(503);
    const app = start();
    await flush();
    ticket = async () => empty(401);
    refresh = async () => empty(204);
    if (entry === "focus") window.dispatchEvent(new Event("focus"));
    else if (entry === "restore")
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    else if (entry === "dialog") await app.confirmPush();
    else await vi.advanceTimersByTimeAsync(12 * 60 * 60 * 1_000);
    await flush();
    expect(app.signedIn).toBe(false);
  },
);

it.each(["focus", "restore", "dialog", "refresh"])(
  "drops owner-check replies after logout at %s",
  async (entry) => {
    ticket = async () => reply("A");
    refresh = async () => empty(503);
    const app = start();
    await flush();
    const pending = deferred<Response>();
    ticket = () => pending.promise;
    refresh = async () => empty(204);
    if (entry === "focus") window.dispatchEvent(new Event("focus"));
    else if (entry === "restore")
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    else if (entry === "dialog") void app.confirmPush();
    else await vi.advanceTimersByTimeAsync(12 * 60 * 60 * 1_000);
    await flush();
    await app.logOut();
    const visit = vi.spyOn(app.push, "visit");
    pending.resolve(empty(401));
    await flush();
    expect(app.signedIn).toBe(false);
    expect(visit).not.toHaveBeenCalled();
  },
);

it.each(["focus", "restore", "dialog", "refresh"])(
  "drops owner-check replies after user change at %s",
  async (entry) => {
    ticket = async () => reply("A");
    refresh = async () => empty(503);
    const app = start();
    await flush();
    const pending = deferred<Response>();
    ticket = () => pending.promise;
    refresh = async () => empty(204);
    if (entry === "focus") window.dispatchEvent(new Event("focus"));
    else if (entry === "restore")
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    else if (entry === "dialog") void app.confirmPush();
    else await vi.advanceTimersByTimeAsync(12 * 60 * 60 * 1_000);
    await flush();
    ticket = async () => reply("B");
    app.reconnect();
    await flush();
    const visit = vi.spyOn(app.push, "visit");
    pending.resolve(empty(401));
    await flush();
    expect(app.signedIn).toBe(true);
    expect(visit).not.toHaveBeenCalled();
  },
);

it.each(["503", "pending", "200"])(
  "opens the notification dialog immediately and allows Off with ticket %s",
  async (result) => {
    browser("granted");
    vi.stubGlobal("indexedDB", {});
    vi.stubGlobal("PushManager", class {});
    try {
      ticket = async () => reply("A");
      const app = start();
      render(CookieRoot, { app });
      await flush();
      joined(transports.at(-1)!, "a", true);
      await flush();
      app.push.state = {
        kind: "state",
        generation: "a",
        matches: true,
        choices: { language: "en", turn_ends: true, excluded: [] },
      };
      app.push.ready = true;
      const pending = deferred<Response>();
      ticket =
        result === "pending"
          ? () => pending.promise
          : async () => (result === "200" ? reply("A") : empty(503));
      const check = vi.spyOn(app.notifier, "ask");
      const stopPush = vi.spyOn(app.push, "stop").mockResolvedValue();
      const prepare = vi.spyOn(app.push, "prepare").mockResolvedValue(undefined);
      const ticketCount = taken("/session/ticket").length;
      await fireEvent.click(screen.getByText("Menu"));
      await fireEvent.click(screen.getByText("Notifications with tabs closed"));
      await flush();
      const dialog = screen.getByRole("dialog", { name: "Notifications with tabs closed" });
      expect(dialog).toBeDefined();
      expect(taken("/session/ticket")).toHaveLength(ticketCount + 1);
      if (result !== "200") {
        expect(app.push.ready).toBe(false);
        expect(check).not.toHaveBeenCalledWith(expect.objectContaining({ type: "check" }));
        expect(prepare).not.toHaveBeenCalled();
      } else expect(prepare).toHaveBeenCalledOnce();
      if (result === "503") {
        expect(within(dialog).getByText(i18n.t.notices.states.failed)).toBeDefined();
        expect(within(dialog).getByRole("button", { name: i18n.t.push.retry })).toBeDefined();
      }
      await fireEvent.click(within(dialog).getByRole("switch"));
      expect(stopPush).toHaveBeenCalledWith("off");
      pending.resolve(reply("A"));
    } finally {
      noBrowser();
    }
  },
);

it("checks the cookie before preparing an open dialog for a different user", async () => {
  browser("granted");
  vi.stubGlobal("indexedDB", {});
  vi.stubGlobal("PushManager", class {});
  try {
    ticket = async () => reply("A");
    const app = start();
    render(CookieRoot, { app });
    await flush();
    joined(transports.at(-1)!, "a", true);
    await flush();
    app.push.state = { kind: "state", generation: "a", matches: true };
    const confirm = vi.spyOn(app, "confirmPush");
    const prepare = vi.spyOn(app.push, "prepare");
    ticket = async () => reply("B");
    await fireEvent.click(screen.getByText("Menu"));
    await fireEvent.click(screen.getByText("Notifications with tabs closed"));
    await flush();
    expect(confirm).toHaveBeenCalledOnce();
    expect(prepare).not.toHaveBeenCalled();
  } finally {
    noBrowser();
  }
});

it("checks the cookie again when permission returns while the dialog is open", async () => {
  const its = browser("granted");
  vi.stubGlobal("indexedDB", {});
  vi.stubGlobal("PushManager", class {});
  try {
    ticket = async () => reply("A");
    const app = start();
    render(CookieRoot, { app });
    await flush();
    joined(transports.at(-1)!, "a", true);
    await flush();
    const confirm = vi.spyOn(app, "confirmPush");
    vi.spyOn(app.push, "prepare").mockResolvedValue(undefined);
    await fireEvent.click(screen.getByText("Menu"));
    await fireEvent.click(screen.getByText("Notifications with tabs closed"));
    await flush();
    expect(confirm).toHaveBeenCalledTimes(1);
    its.change("denied");
    await flush();
    its.change("granted");
    await flush();
    expect(confirm).toHaveBeenCalledTimes(2);
  } finally {
    noBrowser();
  }
});

it("shows saved registration failures in the bar and opens settings", async () => {
  browser("granted");
  try {
    ticket = async () => reply("A");
    const app = start();
    render(CookieRoot, { app });
    await flush();
    joined(transports.at(-1)!, "a", true);
    await flush();
    app.push.failure = "limit";
    await flush();
    expect(screen.queryByRole("button", { name: i18n.t.push.check })).toBeNull();
    app.push.state = {
      kind: "state",
      generation: "a",
      matches: true,
      choices: { language: "en", turn_ends: true, excluded: [] },
    };
    await flush();
    const failure = screen.getByRole("button", { name: i18n.t.push.check });
    expect(failure.closest("header")).not.toBeNull();
    app.push.warning = true;
    await flush();
    expect(screen.queryByRole("button", { name: i18n.t.push.check })).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe(i18n.t.push.warning);
    app.push.warning = false;
    await flush();
    await fireEvent.click(screen.getByRole("button", { name: i18n.t.push.check }));
    expect(screen.getByRole("dialog", { name: i18n.t.push.title })).toBeDefined();
    transports.at(-1)!.joined({});
    await flush();
    expect(screen.queryByRole("button", { name: i18n.t.push.check })).toBeNull();
  } finally {
    noBrowser();
  }
});

it("updates push when the cookie screen language changes", async () => {
  ticket = async () => reply("A");
  const app = start();
  render(CookieRoot, { app });
  await flush();
  joined(transports.at(-1)!, "a", true);
  await flush();
  const update = vi.spyOn(app.push, "update").mockResolvedValue();
  await fireEvent.click(screen.getByText("Menu"));
  await fireEvent.change(screen.getByRole("combobox", { name: "Language" }), {
    target: { value: "ja" },
  });
  expect(i18n.locale).toBe("ja");
  expect(update).toHaveBeenCalledOnce();
});

it("keeps a closed dialog's late owner-check failure local", async () => {
  browser("granted");
  vi.stubGlobal("indexedDB", {});
  vi.stubGlobal("PushManager", class {});
  try {
    ticket = async () => reply("A");
    const app = start();
    render(CookieRoot, { app });
    await flush();
    joined(transports.at(-1)!, "a", true);
    await flush();
    app.push.state = {
      kind: "state",
      generation: "a",
      matches: true,
      choices: { language: "en", turn_ends: true, excluded: [] },
    };
    const first = deferred<boolean>();
    const second = deferred<boolean>();
    vi.spyOn(app, "confirmPush")
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    await fireEvent.click(screen.getByText("Menu"));
    await fireEvent.click(screen.getByText(i18n.t.push.title));
    await flush();
    await fireEvent(screen.getByRole("dialog", { name: i18n.t.push.title }), new Event("close"));
    await flush();
    await fireEvent.click(screen.getByText(i18n.t.push.title));
    await flush();
    first.resolve(false);
    await flush();
    expect(app.push.failure).toBeUndefined();
    expect(screen.queryByRole("button", { name: i18n.t.push.check })).toBeNull();
    expect(screen.queryByText(i18n.t.notices.states.failed)).toBeNull();
    second.resolve(true);
  } finally {
    noBrowser();
  }
});

it("does not retain a late dialog check failure after logout", async () => {
  browser("granted");
  vi.stubGlobal("indexedDB", {});
  vi.stubGlobal("PushManager", class {});
  try {
    ticket = async () => reply("A");
    const app = start();
    render(CookieRoot, { app });
    await flush();
    joined(transports.at(-1)!, "a", true);
    await flush();
    const pending = deferred<boolean>();
    vi.spyOn(app, "confirmPush").mockReturnValue(pending.promise);
    await fireEvent.click(screen.getByText("Menu"));
    await fireEvent.click(screen.getByText(i18n.t.push.title));
    await flush();
    await app.logOut();
    pending.resolve(false);
    await flush();
    expect(app.push.failure).toBeUndefined();
  } finally {
    noBrowser();
  }
});

it("stops on privilege loss after changing users", async () => {
  ticket = async () => reply("A");
  const app = start();
  await flush();
  joined(transports.at(-1)!, "a", true);
  ticket = async () => reply("B");
  app.reconnect();
  await flush();
  const transport = transports.at(-1)!;
  transport.joined({ action_marker: "v1", client_list: "v1" });
  transport.event("snapshot", { agents: { b: wire("b") } });
  transport.event("rooms_snapshot", { rooms: [], memberships: {} });
  transport.event("history", { agents: {} });
  await flush();
  const stopPush = vi.spyOn(app.push, "stop");
  transport.joined({ action_marker: "v1" });
  expect(stopPush).toHaveBeenCalledWith("owner");
});

it("keeps a removal warning visible on the login screen", async () => {
  const app = start();
  app.push.warning = true;
  render(CookieRoot, { app });
  await flush();
  expect(screen.getByRole("alert").textContent).toBe(i18n.t.push.warning);
});

it("closes page notices on role loss", async () => {
  ticket = async () => reply("first");
  const app = start();
  const close = vi.spyOn(app.notifier, "closeAll");
  await flush();
  joined(transports.at(-1)!, "agent", true);
  app.reconnect();
  await flush();
  close.mockClear();
  joined(transports.at(-1)!, "agent", false);
  expect(close).toHaveBeenCalled();
});

it.each(["logout", "401"])("stops closed push on %s", async (cause) => {
  ticket = async () => reply("A");
  const app = start();
  await flush();
  joined(transports.at(-1)!, "agent", true);
  const stopped = vi.spyOn(app.push, "stop");
  if (cause === "logout") await app.logOut();
  else {
    ticket = async () => empty(401);
    app.reconnect();
    await flush();
  }
  expect(stopped).toHaveBeenCalledWith("all");
});

it("stops the old owner's push on a change of user", async () => {
  ticket = async () => reply("A");
  const app = start();
  await flush();
  const stopped = vi.spyOn(app.push, "stop");
  ticket = async () => reply("B");
  app.reconnect();
  await flush();
  expect(stopped).toHaveBeenCalledWith("owner");
});

it("stops push when a join loses privilege before a lobby exists", async () => {
  ticket = async () => reply("A");
  const app = start();
  await flush();
  const stopped = vi.spyOn(app.push, "stop");
  transports.at(-1)!.joined({});
  expect(stopped).toHaveBeenCalledWith("owner");
});

it("ignores delayed cookie results after another tab signs out or a new login starts", async () => {
  const lateRefresh = deferred<Response>();
  refresh = () => lateRefresh.promise;
  ticket = async () => reply("old");
  const app = start();
  await flush();
  joined(transports.at(-1)!, "old");
  const lateTicket = deferred<Response>();
  ticket = () => lateTicket.promise;
  app.reconnect();
  await flush();
  const other = new LogoutChannel("kaoiro-logout");
  other.postMessage(null);
  await flush();
  expect(app.link.phase).toBe("stopped");
  expect(app.workspace).toBeNull();
  ticket = async () => reply("new");
  refresh = async () => empty(204);
  await app.logIn("example-only");
  await flush();
  joined(transports.at(-1)!, "new");
  lateRefresh.resolve(empty(401));
  lateTicket.resolve(reply("old"));
  await flush();
  expect(app.signedIn).toBe(true);
  expect(app.link.lobby?.agents.has("new")).toBe(true);
  other.close();
});

it("broadcasts before logout is confirmed and keeps other tabs from reconnecting", async () => {
  ticket = async () => reply();
  const first = start();
  const other = start();
  const close = vi.spyOn(other.notifier, "closeAll");
  await flush();
  joined(transports[0]!, "first");
  joined(transports[1]!, "other");
  render(CookieRoot, { app: first });
  const pending = deferred<Response>();
  logout = () => pending.promise;
  const requests = taken("/session/ticket").length;
  const signOut = first.logOut();
  expect(close).toHaveBeenCalled();
  const peer = new LogoutChannel("kaoiro-logout");
  peer.postMessage(null);
  expect(first.login.kind).toBe("loggingOut");
  expect(taken("/session")[0]?.[1].signal?.aborted).toBe(false);
  expect(other.link.phase).toBe("stopped");
  expect(other.workspace).toBeNull();
  transports[1]!.ended();
  await vi.advanceTimersByTimeAsync(30_000);
  expect(taken("/session/ticket")).toHaveLength(requests);
  pending.resolve(empty(503));
  await signOut;
  await flush();
  expect(screen.getByText(/Your login may still be active/)).toBeDefined();
  peer.postMessage(null);
  await flush();
  expect(screen.getByText(/Your login may still be active/)).toBeDefined();
  const notices = vi.fn();
  peer.addEventListener("message", notices);
  logout = async () => empty(204);
  await fireEvent.click(screen.getByRole("button", { name: "Try logging out again" }));
  await flush();
  expect(taken("/session")).toHaveLength(2);
  expect(notices).toHaveBeenCalledTimes(2);
  expect(first.login.kind).toBe("methods");
});

it("refreshes every twelve hours and revalidates a signed-in restored page", async () => {
  ticket = async () => reply();
  const app = start();
  const sync = vi.spyOn(app.push, "sync");
  await flush();
  joined(transports[0]!, "agent");
  expect(taken("/session/refresh")).toHaveLength(1);
  expect(sync).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(12 * 60 * 60 * 1_000);
  expect(taken("/session/refresh")).toHaveLength(2);
  expect(sync).toHaveBeenCalledTimes(2);
  window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  await flush();
  expect(taken("/session/ticket")).toHaveLength(5);
  expect(app.signedIn).toBe(true);
});

it("ends a live login on refresh 401, forgets directories and explains the expiry", async () => {
  ticket = async () => reply("old");
  const app = start();
  render(CookieRoot, { app });
  await flush();
  joined(transports[0]!, "agent");
  await flush();
  directories.keep("host", "/work");

  refresh = async () => empty(401);
  await vi.advanceTimersByTimeAsync(12 * 60 * 60 * 1_000);
  await flush();
  expect(app.signedIn).toBe(false);
  expect(app.workspace).toBeNull();
  expect(directories.read("host")).toBeNull();
  expect(screen.getByText("Your login has ended. Please log in again.")).toBeDefined();
});

it("does not start a ticket from a token POST overtaken by logout", async () => {
  const post = deferred<Response>();
  posts = () => post.promise;
  const app = start();
  await flush();
  const signIn = app.logIn("example-only");
  await flush();
  const peer = new LogoutChannel("kaoiro-logout");
  peer.postMessage(null);
  await flush();
  const ticketCount = taken("/session/ticket").length;
  post.resolve(empty(204));
  await signIn;
  await flush();
  expect(taken("/session/ticket")).toHaveLength(ticketCount);
  expect(app.login.kind).toBe("methods");
});

it("explains a token exchange whose cookie cannot be read", async () => {
  const app = start();
  render(CookieRoot, { app });
  await flush();
  await app.logIn("example-only");
  await flush();
  expect(screen.getByText(/Unable to save your login/)).toBeDefined();
  expect(document.activeElement).toBe(screen.getByLabelText("Shared token"));
});

it("re-reads the build version on each live connection", async () => {
  ticket = async () => reply("user");
  const app = start();
  await flush();
  expect(app.serverVersion).toBe("2027.01.01.1");
  health = async () => json({ build_version: "2027.01.01.2" });
  joined(transports[0]!, "agent");
  await flush();
  expect(app.serverVersion).toBe("2027.01.01.2");
  health = async () => json({ build_version: "2027.01.01.3" });
  app.reconnect();
  await flush();
  joined(transports.at(-1)!, "agent");
  await flush();
  expect(app.serverVersion).toBe("2027.01.01.3");
});

it("uses the shared menu for language on a phone before and after login", async () => {
  changeMedia("max-width: 640px");
  const app = start();
  render(CookieRoot, { app });
  await flush();
  const menu = screen.getByRole("button", { name: "Menu" });
  expect(screen.queryByRole("combobox", { name: "Language" })).toBeNull();
  await fireEvent.click(menu);
  const language = screen.getByRole("combobox", { name: "Language" });
  expect(menu.getAttribute("aria-expanded")).toBe("true");
  await fireEvent.keyDown(language, { key: "Escape" });
  expect(document.activeElement).toBe(menu);
  await fireEvent.click(menu);
  const field = screen.getByLabelText<HTMLInputElement>("Shared token");
  field.focus();
  await tick();
  expect(menu.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(field);
  ticket = async () => reply();
  await app.logIn("example-only");
  await flush();
  await fireEvent.click(menu);
  expect(screen.getByRole("combobox", { name: "Language" })).toBeDefined();
});

it("sends one DELETE when logout is confirmed from the account menu", async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
    this.querySelector("button")?.focus();
  };
  ticket = async () => reply();
  const result = deferred<Response>();
  logout = () => result.promise;
  const app = start();
  render(CookieRoot, { app });
  await flush();

  await fireEvent.click(screen.getByRole("button", { name: "Menu" }));
  await fireEvent.click(screen.getByRole("button", { name: "Log out" }));
  const dialog = screen.getByRole("dialog", { name: "Log out" });
  expect(taken("/session")).toHaveLength(0);
  const confirm = within(dialog).getByRole("button", { name: "Log out" });
  await fireEvent.click(confirm);
  await fireEvent.click(confirm);
  expect(taken("/session")).toHaveLength(1);
  expect(taken("/session")[0]?.[1].method).toBe("DELETE");
  result.resolve(empty(204));
  await flush();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(app.login.kind).toBe("methods");
});

it("normalises cookie sprite paths before fetching them", async () => {
  ticket = async () => reply();
  const fallback = calls.getMockImplementation()!;
  calls.mockImplementation(async (path, init) => {
    if (path === "/api/personas") {
      return json({
        personas: {
          outside: { states: { idle: { url: "/personas/%2e%2e/session/refresh" } } },
          foreign: { states: { idle: { url: "//foreign.test/personas/x/idle.png" } } },
          inside: { states: { idle: { url: "/personas/x/./idle.png" } } },
        },
      });
    }
    if (path === "/personas/x/idle.png") {
      return new Response("fixture", { headers: { "Content-Type": "image/png" } });
    }
    return fallback(path, init);
  });
  const app = start();
  await flush();
  joined(transports[0]!, "agent");
  await flush();
  const images = app.workspace!.images;
  for (const id of ["outside", "foreign", "inside"]) images.load(id, "idle");
  await flush();
  expect(taken("/personas/x/idle.png")).toHaveLength(1);
  expect(taken("/session/refresh")).toHaveLength(1);
  expect(calls.mock.calls.filter(([url]) => url.startsWith("/personas/"))).toHaveLength(1);
});

it.each([true, false])("prepares completion audio without the dialog, saved: %s", async (saved) => {
  const its = browser();
  const heard = audio(false);
  its.focus(false);
  if (saved) localStorage.setItem("kaoiro-client-ng.notifications", "on");
  try {
    ticket = async () => reply("first");
    const app = start();
    render(CookieRoot, { app });
    await flush();
    const transport = transports.at(-1)!;
    joined(transport, "agent", true);
    await flush();
    if (!saved) await app.notifier.press();
    await flush();
    heard.act();
    await flush();
    expect(heard.played).toEqual([]);
    for (const state of ["thinking", "done", "waiting_input"])
      transport.event("envelope", wire("agent", { state }));
    await vi.advanceTimersByTimeAsync(2000);
    expect(its.asked.at(-1)).toMatchObject({ type: "completion", title: "Turn ended - AGENT" });
    its.ports.at(-1)![0]!.postMessage(null);
    await flush();
    expect(heard.played).toEqual([[1319, 1568, 2093]]);
  } finally {
    noBrowser();
    localStorage.removeItem("kaoiro-client-ng.notifications");
  }
});

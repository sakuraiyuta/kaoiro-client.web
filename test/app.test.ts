import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/app.svelte";
import { AuthApi } from "../src/auth/api";
import { en } from "../src/i18n/en";
import { Launches } from "../src/launches.svelte";
import type { Outcome, PushReply, TransportHandlers } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import { directories, firstDraft } from "../src/ui/launch";
import Root from "../src/ui/Root.svelte";
import { waitingOf, type Card } from "../src/ui/waiting";
import { permission, wire } from "./envelope";

interface Transport {
  on: TransportHandlers;
  pushes: { event: string; payload: Json; answer: (reply: PushReply) => void }[];
}
const { transports } = vi.hoisted(() => ({ transports: [] as Transport[] }));
vi.mock("../src/protocol/channel", () => ({
  channelTransport: () => (_: string, on: TransportHandlers) => {
    const pushes: Transport["pushes"] = [];
    transports.push({ on, pushes });
    const push = (event: string, payload: Json) =>
      new Promise<PushReply>((answer) => pushes.push({ event, payload, answer }));
    return { push, offer: () => "sent", close: () => {} };
  },
}));

const LOGIN = "kaoiro-client-ng.login.";
const login = (id: string) => ({
  id,
  token: `token-${id}`,
  role: "operator",
  user: "x:y",
  approvedAt: Date.now(),
  receivedAt: Date.now(),
  expiresAt: Date.now() + 86_400_000,
});
const flush = () => vi.advanceTimersByTimeAsync(0);
const last = () => transports.at(-1)!;
const OPERATOR = { action_marker: "v1", matters: "v1" };
function goLive(capabilities: Json = OPERATOR): void {
  last().on.joined(capabilities);
  last().on.event("snapshot", { agents: { a: wire("a") } });
  vi.advanceTimersByTime(1_000);
}
const reset = (event: string, id: string) =>
  last().on.event(`session_reset_${event}`, {
    agent_id: "a",
    mode: "new",
    request_id: id,
    origin: "operator",
  });

let app: App;
let stop: () => void;

beforeEach(async () => {
  vi.useFakeTimers();
  localStorage.clear();
  sessionStorage.clear();
  transports.length = 0;
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ ticket: "t" })));
  localStorage.setItem(`${LOGIN}1`, JSON.stringify(login("1")));
  app = new App();
  stop = app.start();
  await flush();
  goLive();
});
afterEach(() => {
  cleanup();
  location.hash = "";
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const mark = { kind: "mark", agentId: "a", id: "m", reason: "x", since: "" } as const;
const open = () =>
  app.changes!.send("open_matter", {}, { kind: "matter", roomId: "r1", tried: "secret" });

it("keeps the notes over a new connection of the same role", async () => {
  const sending = open();
  last().on.ended();
  await sending;
  expect(app.changes!.notes).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(2_000);
  goLive();
  expect(app.link.phase).toBe("live");
  expect(app.generation).toBe(2);
  expect(app.changes!.notes).toHaveLength(1);
});

it("drops the notes when a role is taken back, also one that comes later", async () => {
  const sending = open();
  last().on.ended();
  await sending;
  const before = app.changes!;
  await vi.advanceTimersByTimeAsync(2_000);
  goLive({});
  expect(app.operator).toBe(false);
  expect(app.changes!.notes).toEqual([]);
  before.add({ kind: "room" });
  expect(before.notes).toEqual([]);
  expect(app.changes!.notes).toEqual([]);
});

it("connects again once for two changes without an answer", async () => {
  const sending = [open(), app.workspace!.clearMark(mark)];
  const [first] = transports;
  for (const { answer } of first!.pushes) answer({ kind: "timeout" });
  await Promise.all(sending);
  await flush();
  expect(transports).toHaveLength(2);
  expect(app.changes!.notes).toHaveLength(1);
  expect(app.workspace!.markNotes.size).toBe(1);
});

it("follows an accepted session reset through the events of the connection", async () => {
  const sending = app.changes!.reset("a", "new");
  last().pushes[0]!.answer({ kind: "ok", reply: {} });
  await sending;
  reset("started", "r1");
  reset("completed", "r1");
  expect(app.changes!.resets.get("a")?.state).toBe("ended");
  const again = app.changes!.reset("a", "new");
  last().pushes[1]!.answer({ kind: "ok", reply: {} });
  await again;
  reset("started", "r2");
  last().on.ended();
  expect(app.changes!.notes).toEqual([{ kind: "reset", agentId: "a" }]);
});

it("leaves no notes and drafts after a logout", async () => {
  app.changes!.add({ kind: "room" });
  app.workspace!.write("a", "draft");
  const before = app.changes!;
  app.logOut();
  expect(app.changes).toBeNull();
  expect(app.workspace).toBeNull();
  expect(before.notes).toEqual([]);
  expect(app.link.phase).toBe("stopped");
});

it("leaves session events closed after logout, another login and a late reply", async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  render(Root, { app });
  const dialog = () => screen.queryByRole("dialog", { name: en.sessionEvents.title });
  app.workspace!.eventsFor = { agentId: "a" };
  await flush();
  const pending = last().pushes.at(-1)!;
  expect(pending.event).toBe("list_session_events");
  await fireEvent.click(screen.getByRole("button", { name: en.agentConversations.refresh }));
  const reply = { events: [{ at: wire("a").ts, kind: "resume_fired" }] };
  const latest = last().pushes.at(-1)!;
  expect(latest).not.toBe(pending);
  latest.answer({ kind: "ok", reply });
  await flush();
  expect(dialog()?.textContent).toContain("Resume note queued");
  app.logOut();
  expect(app.session.kind).toBe("logged_out");
  await flush();
  expect(dialog()).toBeNull();

  vi.spyOn(AuthApi.prototype, "requestCode").mockResolvedValueOnce({
    kind: "code",
    code: { deviceCode: "d", userCode: "u", link: "/", expiresInMs: 1000, intervalMs: 1 },
  });
  vi.spyOn(AuthApi.prototype, "poll").mockResolvedValueOnce({
    kind: "login",
    login: { ...login("2"), expiresInMs: 86_400_000 },
  });
  app.logIn(false);
  await vi.advanceTimersByTimeAsync(2);
  goLive();
  await flush();
  expect(app.session.kind).toBe("logged_in");
  expect(app.operator).toBe(true);
  expect(dialog()).toBeNull();
  pending.answer({ kind: "ok", reply });
  await flush();
  expect(dialog()).toBeNull();
  expect(screen.queryByText(/Resume note queued/)).toBeNull();
});

it("ends an upload as soon as the state says that something changed", async () => {
  const takes = { session_capabilities: { supports_attachments: true } };
  last().on.event("envelope", wire("a", { ext: takes }));
  app.workspace!.attachments.add("a", [new File(["x"], "p.png", { type: "image/png" })]);
  void app.workspace!.send("a");
  expect(last().pushes.at(-1)!.event).toBe("attach_open");
  reset("started", "r1");
  expect(app.workspace!.sends.get("a")).toMatchObject({
    kind: "not_sent",
    why: { code: "reset" },
  });
});

const takes = { session_capabilities: { supports_attachments: true } };
const picture = () => new File(["x"], "p.png", { type: "image/png" });

/** A message with one file that was passed on and then refused by the agent. */
async function refusedFile(): Promise<void> {
  last().on.event("envelope", wire("a", { ext: takes }));
  app.workspace!.write("a", "look");
  app.workspace!.attachments.add("a", [picture()]);
  const sending = app.workspace!.send("a");
  for (const event of ["attach_open", "attach_close", "instruction"]) {
    await vi.waitFor(() => expect(last().pushes.at(-1)!.event).toBe(event));
    last().pushes.at(-1)!.answer({ kind: "ok", reply: {} });
  }
  await sending;
  const ids = last().pushes.at(-1)!.payload.attachment_ids;
  const payload = { attachment_ids: ids, reason: "timeout" };
  last().on.event("envelope", wire("a", { type: "instruction_rejected", payload, ext: {} }));
}

it("ends the notes of refused files when a role is taken back, not the input", async () => {
  await refusedFile();
  app.workspace!.attachments.add("a", [picture()]);
  app.workspace!.write("a", "draft");
  expect(app.workspace!.attachments.notes.size).toBe(1);
  last().on.ended();
  await vi.advanceTimersByTimeAsync(2_000);
  goLive({});
  expect(app.operator).toBe(false);
  expect(app.workspace!.attachments.notes.size).toBe(0);
  expect(app.workspace!.drafts.get("a")).toBe("draft");
  expect(app.workspace!.attachments.trays.get("a")).toHaveLength(1);
});

it("keeps the note, the draft and the files over a new connection of the same role", async () => {
  await refusedFile();
  app.workspace!.attachments.add("a", [picture()]);
  app.workspace!.write("a", "draft");
  last().on.ended();
  await vi.advanceTimersByTimeAsync(2_000);
  goLive();
  expect(app.workspace!.attachments.notes.size).toBe(1);
  expect(app.workspace!.drafts.get("a")).toBe("draft");
  expect(app.workspace!.attachments.trays.get("a")).toHaveLength(1);
});

it("keeps nothing about starts after a logout, also if the answer comes later", async () => {
  const draft = { ...firstDraft(null, "lobby", () => null), host: "pc", directory: "/work/a" };
  const before = app.launches!;
  const restoring = before.ask("restore", "pc.off", "pc");
  last().pushes[0]!.answer({ kind: "ok", reply: {} });
  await restoring;
  expect(before.notes).toHaveLength(1);
  const starting = before.start(draft);
  app.logOut();
  expect(app.launches).toBeNull();
  expect(before.notes).toEqual([]);
  last().pushes[1]!.answer({ kind: "ok", reply: { agent_id: "pc.new" } });
  await starting;
  expect(before.notes).toEqual([]);
  expect(directories.read("pc")).toBeNull();
});

const DIRECTORIES = "kaoiro-client-ng.directories";
const CHOICES = ["leads", "orders", "locale", "notifications"];
const draftFor = (host: string, directory: string) => ({
  ...firstDraft(null, "lobby", () => null),
  host,
  directory,
});

it("forgets the directories when the person logs out, and keeps the choices", () => {
  directories.keep("pc", "/work/a");
  directories.keep("far", "/far");
  for (const name of CHOICES) localStorage.setItem(`kaoiro-client-ng.${name}`, "kept");
  app.logOut();
  expect(localStorage.getItem(DIRECTORIES)).toBeNull();
  for (const name of CHOICES) {
    expect(localStorage.getItem(`kaoiro-client-ng.${name}`)).toBe("kept");
  }
});

it("forgets them also when a login of the tab is logged out", async () => {
  stop();
  localStorage.clear();
  sessionStorage.setItem(`${LOGIN}2`, JSON.stringify(login("2")));
  app = new App();
  stop = app.start();
  await flush();
  expect(app.session).toMatchObject({ kind: "logged_in", kept: false });
  directories.keep("pc", "/work/a");
  app.logOut();
  expect(localStorage.getItem(DIRECTORIES)).toBeNull();
});

it("keeps them when the server refuses the token", async () => {
  directories.keep("pc", "/work/a");
  const refused = { "www-authenticate": 'Bearer error="invalid_token"' };
  vi.stubGlobal("fetch", async () => new Response("{}", { status: 401, headers: refused }));
  last().on.ended();
  await vi.advanceTimersByTimeAsync(2_000);
  expect(app.session).toMatchObject({ kind: "logged_out", ended: true });
  expect(directories.read("pc")).toBe("/work/a");
});

it("keeps them when another tab ends the login", () => {
  directories.keep("pc", "/work/a");
  const key = "kaoiro-client-ng.ended.1";
  const event = new StorageEvent("storage", { key, newValue: "1", storageArea: localStorage });
  window.dispatchEvent(event);
  expect(app.session.kind).toBe("logged_out");
  expect(directories.read("pc")).toBe("/work/a");
});

it("remembers again what a start of another login brings back after the logout", async () => {
  directories.keep("old", "/old");
  let answer!: (outcome: Outcome) => void;
  const other = new Launches(
    () => new Promise<Outcome>((resolve) => (answer = resolve)),
    () => app.link,
  );
  const starting = other.start(draftFor("pc", "/work/a"));
  app.logOut();
  expect(directories.read("old")).toBeNull();
  answer({ kind: "unconfirmed" });
  await starting;
  expect(directories.read("pc")).toBe("/work/a");
  expect(directories.read("old")).toBeNull();
  other.end();
});

it("logs out although the browser refuses to forget", () => {
  directories.keep("pc", "/work/a");
  const remove = Storage.prototype.removeItem;
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(function (this: Storage, key) {
    if (key === DIRECTORIES) throw new DOMException("no", "SecurityError");
    remove.call(this, key);
  });
  expect(() => app.logOut()).not.toThrow();
  expect(app.session.kind).toBe("logged_out");
});

it("ends everything of the input when only the ok to the own deletion arrives", async () => {
  await refusedFile();
  app.workspace!.attachments.add("a", [picture()]);
  app.workspace!.write("a", "draft");
  last().on.event("envelope", wire("a", { state: "disconnected" }));
  expect(app.workspace!.attachments.notes.size).toBe(1);
  const deleting = app.changes!.delete("a", "A");
  await vi.waitFor(() => expect(last().pushes.at(-1)!.event).toBe("delete_agent"));
  // No agent_deleted is pushed: the reply is all the client hears.
  last().pushes.at(-1)!.answer({ kind: "ok", reply: {} });
  await deleting;
  const { drafts, sends, attachments } = app.workspace!;
  expect([attachments.trays.size, attachments.notes.size, drafts.size, sends.size]).toEqual([
    0, 0, 0, 0,
  ]);
  expect(app.workspace!.gone.has("a")).toBe(true);
});

it("leaves a previous browser lead alone, including on a storage event", async () => {
  stop();
  const key = "kaoiro-client-ng.leads";
  localStorage.setItem(key, '{"r1":"b"}');
  const reads = vi.spyOn(Storage.prototype, "getItem");
  const writes = vi.spyOn(Storage.prototype, "setItem");
  const removals = vi.spyOn(Storage.prototype, "removeItem");
  app = new App();
  stop = app.start();
  await flush();
  goLive();
  last().on.event("rooms_snapshot", {
    rooms: [{ id: "r1", name: "Team", representative_agent_id: "a" }],
    memberships: { a: "r1" },
  });
  window.dispatchEvent(new StorageEvent("storage", { key, storageArea: localStorage }));
  expect(app.link.lobby?.rooms?.rooms[0]?.lead).toBe("a");
  expect(last().pushes.filter((p) => p.event === "set_room_representative")).toEqual([]);
  app.logOut();
  for (const spy of [reads, writes, removals]) {
    expect(spy.mock.calls.map(([name]) => name)).not.toContain(key);
  }
  expect(localStorage.getItem(key)).toBe('{"r1":"b"}');
});

it("checks on return, but stops only for a missing privilege or demotion", async () => {
  const ask = vi.spyOn(app.notifier, "ask");
  window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: false }));
  window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  window.dispatchEvent(new Event("focus"));
  await flush();
  expect(ask.mock.calls.map(([m]) => m.type)).toEqual(["check", "check"]);
  app.reconnect();
  await flush();
  last().on.joined({ action_marker: "v1" });
  expect(ask).toHaveBeenCalledTimes(2);
  last().on.event("snapshot", { agents: { a: wire("a") } });
  vi.advanceTimersByTime(1_000);
  const change = app.change("set_room_representative", { room_id: "r", agent_id: "a" });
  last()
    .pushes.at(-1)!
    .answer({ kind: "error", reply: { reason: "forbidden" } });
  await change;
  expect(ask).toHaveBeenLastCalledWith(expect.objectContaining({ mode: "owner" }));
  ask.mockClear();
  await flush();
  last().on.joined({});
  expect(ask).toHaveBeenLastCalledWith(expect.objectContaining({ mode: "owner" }));
});

it("never installs a worker or warns on refused registration lookup or absent APIs", async () => {
  const register = vi.fn();
  const getRegistration = vi.fn(async () => {
    throw Error("denied");
  });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { register, getRegistration },
  });
  try {
    const post = vi.fn();
    vi.stubGlobal(
      "MessageChannel",
      class {
        port2 = { postMessage: post };
      },
    );
    await app.push.visit("login");
    await app.push.visit("restore");
    await app.push.visit("focus");
    goLive({});
    app.logOut();
    await flush();
    expect(app.session.kind).toBe("logged_out");
    expect(getRegistration).toHaveBeenCalled();
    expect([register.mock.calls, post.mock.calls, app.push.warning]).toEqual([[], [], false]);
  } finally {
    Reflect.deleteProperty(navigator, "serviceWorker");
  }
});

it("checks a restored login only as an open, even when the worker fails", async () => {
  stop();
  app = new App();
  const ask = vi.spyOn(app.notifier, "ask").mockResolvedValue({ kind: "failed" });
  stop = app.start();
  await flush();
  expect(ask).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ reason: "open" }));
  expect(app.push.warning).toBe(false);
});

it("reads persona details by ID with a fresh ten-second request and its real status", async () => {
  const timed = new AbortController();
  const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timed.signal);
  const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status: 404 }));
  vi.stubGlobal("fetch", fetch);
  const owner = new AbortController();
  for (const id of ["", ".", "..", "a/b", "pack\n", "x".repeat(257)]) {
    expect(await app.readPersona(id, owner.signal)).toBe("missing");
  }
  expect(fetch).not.toHaveBeenCalled();
  expect((await app.readPersona("pack.id", owner.signal)) as Response).toHaveProperty(
    "status",
    404,
  );
  expect(timeout).toHaveBeenCalledExactlyOnceWith(10_000);
  expect(fetch).toHaveBeenCalledExactlyOnceWith("https://kaoiro.test/api/personas/pack.id", {
    cache: "no-store",
    signal: expect.any(AbortSignal),
    headers: { Authorization: "Bearer token-1" },
  });
  const signal = fetch.mock.calls[0]![1]!.signal!;
  timed.abort();
  expect(signal.aborted).toBe(true);
  timeout.mockRestore();
});

it("ends the login if the persona endpoint refuses its current token", async () => {
  vi.stubGlobal(
    "fetch",
    async () =>
      new Response(null, {
        status: 401,
        headers: { "www-authenticate": 'Bearer error="invalid_token"' },
      }),
  );
  await app.readPersona("pack", new AbortController().signal);
  expect(app.session.kind).toBe("logged_out");
});

describe("while the start of a new connection is not all there", () => {
  const cards = (): Card[] =>
    (app.link.lobby ? waitingOf(app.link.lobby, new Set()) : []).flatMap((item) =>
      item.kind === "card" ? [item.card] : [],
    );
  const ids = () => cards().map(({ agentId, requestId }) => `${agentId} ${requestId}`);
  const decisions = () => last().pushes.filter(({ event }) => event === "permission_decision");
  const rest = {
    "all of it arrives": () => {
      last().on.event("rooms_snapshot", { rooms: [], memberships: {} });
      last().on.event("history", { agents: {} });
      last().on.event("matters_snapshot", { matters: [] });
    },
    "a second is over": () => vi.advanceTimersByTime(1_000),
  };
  const came = () => last().on.event("envelope", permission("b", "new", { seq: 2 }));
  const went = (id: string) => last().on.event("envelope", wire(id, { seq: 3 }));

  it.each(
    Object.keys(rest).flatMap((end) => [
      [end, "one comes", came, ["a old", "b new"]] as const,
      [end, "the old one goes", () => went("a"), []] as const,
      [end, "one comes and goes", () => (came(), went("b")), ["a old"]] as const,
    ]),
  )("shows in the end what waits then: %s, %s", async (end, _, change, expected) => {
    last().on.event("envelope", permission("a", "old"));
    const [old] = cards();
    last().on.ended();
    await vi.advanceTimersByTimeAsync(2_000);
    const shown = new Set<string>();
    vi.spyOn(app.workspace!, "observe").mockImplementation(() =>
      ids().forEach((id) => shown.add(id)),
    );
    last().on.joined(OPERATOR);
    last().on.event("snapshot", { agents: { a: permission("a", "old"), b: wire("b") } });
    change();
    expect(app.link.phase).toBe("connecting");
    expect(ids()).toEqual(["a old"]);
    void app.workspace!.decide(old!, true);
    expect(decisions()).toEqual([]);
    rest[end as keyof typeof rest]();
    expect(app.link.phase).toBe("live");
    expect(ids()).toEqual(expected);
    expect(shown.has("b new")).toBe(expected.some((id) => id === "b new"));
    for (const card of [old!, ...cards()]) void app.workspace!.decide(card, true);
    expect(decisions().map(({ payload }) => payload.request_id)).toEqual(
      expected.map((id) => id.split(" ")[1]),
    );
  });

  it("drops all of a role with the reply to the join, also when the snapshot came first", async () => {
    last().on.event("envelope", permission("a", "old"));
    app.changes!.add({ kind: "room" });
    const before = app.changes!;
    last().on.ended();
    await vi.advanceTimersByTimeAsync(2_000);
    last().on.event("snapshot", { agents: { a: wire("a") } });
    expect(ids()).toEqual(["a old"]);
    last().on.joined({});
    expect(app.link).toMatchObject({ phase: "connecting", lobby: null, capabilities: {} });
    expect(app.operator).toBe(false);
    expect(before.notes).toEqual([]);
    vi.advanceTimersByTime(1_000);
    expect(app.link.phase).toBe("live");
    expect(ids()).toEqual([]);
  });

  it("keeps the field of a desk, its focus and the caret", async () => {
    const parts: [string, Json][] = [
      ["history", { agents: {} }],
      ["matters_snapshot", { matters: [] }],
      [
        "rooms_snapshot",
        {
          rooms: [{ id: "r", name: "Team", representative_agent_id: "a" }],
          memberships: { a: "r" },
        },
      ],
    ];
    for (const [name, body] of parts) last().on.event(name, body);
    location.hash = "#/desk/r";
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    render(Root, { app });
    await flush();
    const field = () =>
      screen.queryByRole<HTMLTextAreaElement>("textbox", { name: en.composer.label("A") });
    const before = field()!;
    before.focus();
    await fireEvent.input(before, { target: { value: "Good morning" } });
    before.setSelectionRange(4, 4);
    const same = () => {
      expect(field()).toBe(before);
      expect(document.activeElement).toBe(before);
      expect(before).toMatchObject({ value: "Good morning", selectionStart: 4, selectionEnd: 4 });
    };
    last().on.ended();
    await vi.advanceTimersByTimeAsync(2_000);
    last().on.joined(OPERATOR);
    last().on.event("snapshot", { agents: { a: wire("a") } });
    for (const [name, body] of parts) {
      await flush();
      same();
      last().on.event(name, body);
    }
    await flush();
    expect(app.link.phase).toBe("live");
    expect(app.generation).toBe(2);
    same();
  });
});

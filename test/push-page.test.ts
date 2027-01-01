import { i18n } from "../src/i18n/index.svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { AuthApi } from "../src/auth/api";
import { CookiePush } from "../src/auth/cookie-push";
import { digestOf, type PushReply, type PushRequest } from "../src/auth/enrollment";
import { Session } from "../src/auth/session";
import { LoginStore } from "../src/auth/store";
import { Notifier } from "../src/notifier.svelte";
import { Push } from "../src/push.svelte";
import { browser, noBrowser } from "./browser";

const server = "https://kaoiro.test";
const endpoint = "https://relay.test/one";
const choices = { language: "en", turn_ends: true, excluded: [] } as const;
const key = new Uint8Array(65);
key[0] = 4;
const flush = () => vi.advanceTimersByTimeAsync(0);
const invalid = () =>
  new Response(null, {
    status: 401,
    headers: { "WWW-Authenticate": 'Bearer error="invalid_token"' },
  });
const request = vi.fn<typeof fetch>();
const answer = vi.fn<(m: PushRequest) => Promise<PushReply | undefined>>();
const unsubscribe = vi.fn(async () => true);
const subscription = { endpoint, options: { applicationServerKey: key.buffer }, unsubscribe };
const manager = {
  getSubscription: vi.fn<() => Promise<typeof subscription | null>>(),
  subscribe: vi.fn(async () => subscription),
};
const stored = (user = "A") => ({
  user,
  id: user,
  token: "value",
  role: "operator",
  approvedAt: Date.now(),
  receivedAt: Date.now(),
  expiresAt: Date.now() + 200000,
});
const view = (matches = true) => ({
  kind: "state" as const,
  generation: "first",
  choices: { ...choices, excluded: [] },
  matches,
  expiresAt: Date.now() + 60000,
});
const methods = () => request.mock.calls.map(([, init]) => init?.method ?? "refresh");
const messages = () => answer.mock.calls.map(([m]) => (m.type === "stop" ? m.mode : m.type));
const ok = async (_url: RequestInfo | URL, init?: RequestInit) => {
  switch (init?.method) {
    case "GET":
      return Response.json({ public_key: Buffer.from(key).toString("base64url") });
    case "PUT":
      return Response.json({
        wait_token: "accepted",
        expires_at: Math.floor(Date.now() / 1000) + 100,
      });
    case "DELETE":
      return new Response(null, { status: 204 });
    default:
      return Response.json({ access_token: "fresh", expires_in: 259200 });
  }
};
let its: ReturnType<typeof browser>;
let store: LoginStore;
let session: Session;
let notifier: Notifier;
let push: Push;
let abort: AbortController;
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("fetch", request.mockReset().mockImplementation(ok));
  its = browser();
  manager.getSubscription.mockResolvedValue(subscription);
  its.found = Object.assign(its.registration, {
    pushManager: manager,
    update: async () => its.registration,
  });
  localStorage.clear();
  sessionStorage.clear();
  store = new LoginStore(sessionStorage, localStorage);
  store.save(stored(), true);
  session = new Session(new AuthApi(server), store, () => {});
  session.resume();
  abort = new AbortController();
  notifier = new Notifier(null);
  push = new Push(session, notifier);
  notifier.start(abort.signal);
  answer.mockReset().mockImplementation(async (m) => {
    if (m.type === "stop") return { kind: "stopped" };
    if (m.type === "save" || m.type === "choices") return { kind: "saved" };
    return view();
  });
  vi.spyOn(notifier, "ask").mockImplementation(answer);
  push.joined(true);
});
afterEach(() => {
  abort.abort();
  vi.useRealTimers();
  noBrowser();
});

it("starts with consent only on open or sign-in, waiting for privilege", async () => {
  push.reset();
  await push.visit("open");
  expect(methods()).toEqual([]);
  push.joined(true);
  await vi.waitFor(() => expect(push.active && !push.busy).toBe(true));
  expect(methods()).toEqual(["GET", "PUT"]);
  await push.visit("focus");
  await push.visit("restore");
  expect(methods()).toEqual(["GET", "PUT"]);
  await push.visit("login");
  await vi.waitFor(() => expect(methods()).toEqual(["GET", "PUT", "GET", "PUT"]));
});

it("requires another press after shared-cookie status has null expiry", async () => {
  const cookie = new CookiePush(vi.fn(), vi.fn());
  cookie.begin();
  Object.assign(cookie.login!, { token: "test", receivedAt: Date.now() });
  cookie.afterOn = vi.fn(async () => {});
  push = new Push(cookie, notifier);
  push.joined(true);
  const public_key = Buffer.from(key).toString("base64url");
  request.mockImplementation(async (_url, init) => {
    if ((init?.headers as Record<string, string>)?.["X-Push-Device"])
      return Response.json({ public_key, expires_at: null });
    return ok(_url, init);
  });
  await push.visit("open");
  await vi.waitFor(() => expect(push.busy).toBe(false));
  expect(messages()).toContain("off");
  expect(methods()).not.toContain("PUT");
  await push.prepare();
  await push.on();
  expect(methods()).toContain("PUT");
});

it("keeps dashboard registration on automatic renewal", async () => {
  const cookie = new CookiePush(vi.fn(), vi.fn());
  cookie.begin("A");
  Object.assign(cookie.login!, { token: "test", receivedAt: Date.now() });
  cookie.afterOn = vi.fn(async () => {});
  push = new Push(cookie, notifier);
  push.joined(true);
  await push.visit("open");
  await vi.waitFor(() => expect(push.active && !push.busy).toBe(true));
  expect(methods()).toContain("PUT");
  expect(cookie.afterOn).not.toHaveBeenCalled();
});

it("removes dashboard only after the bundle save, and reports a dashboard failure", async () => {
  const cookie = new CookiePush(vi.fn(), vi.fn());
  cookie.begin("A");
  Object.assign(cookie.login!, { token: "test", receivedAt: Date.now() });
  cookie.afterOn = vi.fn(async () => {
    throw Error("failed");
  });
  push = new Push(cookie, notifier);
  push.joined(true);
  await push.prepare();
  let finish!: (reply: PushReply) => void;
  const saving = new Promise<PushReply>((resolve) => (finish = resolve));
  answer.mockImplementation(async (m) => (m.type === "save" ? saving : view()));
  const job = push.on();
  await vi.waitFor(() => expect(messages()).toContain("save"));
  expect(cookie.afterOn).not.toHaveBeenCalled();
  finish({ kind: "saved" });
  await job;
  expect(cookie.afterOn).toHaveBeenCalledOnce();
  expect(push.active).toBe(true);
  expect(push.failure).toBeUndefined();
  expect(push.dashboardWarning).toBe(true);
});

it.each([true, false])("narrows a failed cookie stop retry (success: %s)", async (success) => {
  const cookie = new CookiePush(vi.fn(), vi.fn());
  cookie.begin("A");
  push = new Push(cookie, notifier);
  let finishRemoval!: (value: boolean) => void;
  const removal = new Promise<boolean>((resolve) => (finishRemoval = resolve));
  unsubscribe.mockReturnValueOnce(removal);
  answer.mockResolvedValueOnce({ kind: "failed" });
  await push.stop("all");
  expect(unsubscribe).toHaveBeenCalledOnce();
  finishRemoval(true);
  await removal;
  cookie.begin("B");
  const record = { owner: "B", consent: true, subscription: true };
  answer.mockImplementation(async (message) => {
    if (message.type === "stop" && (message.mode === "all" || message.user === record.owner))
      record.consent = record.subscription = false;
    return success ? { kind: "different" } : { kind: "failed" };
  });
  await push.retryStops();
  expect(messages()).toEqual(["all", "owner"]);
  expect(answer.mock.calls[1]![0]).toMatchObject({ user: "A", mode: "owner" });
  expect(unsubscribe).toHaveBeenCalledOnce();
  expect(record).toEqual({ owner: "B", consent: true, subscription: true });
  if (!success) {
    answer.mockResolvedValue({ kind: "different" });
    await push.retryStops();
    expect(messages()).toEqual(["all", "owner", "owner"]);
  }
  expect(push.warning).toBe(false);
});

it.each(["off", "shared logout"])("erases consent on retry after %s", async (cause) => {
  const cookie = new CookiePush(vi.fn(), vi.fn());
  cookie.begin(cause === "off" ? "A" : undefined);
  push = new Push(cookie, notifier);
  let choicesLeft = true;
  let first = true;
  answer.mockImplementation(async (message) => {
    if (message.type === "stop") {
      if (first) {
        first = false;
        return { kind: "failed" };
      }
      if (message.mode === "off" || message.erase) choicesLeft = false;
      return { kind: "stopped" };
    }
    return { ...view(), choices: choicesLeft ? { ...choices, excluded: [] } : undefined };
  });
  await push.stop(cause === "off" ? "off" : "all");
  await push.visit("focus");
  expect(choicesLeft).toBe(false);
  const retried = answer.mock.calls.filter(([m]) => m.type === "stop").at(-1)![0];
  expect(retried).toMatchObject(cause === "off" ? { mode: "off" } : { mode: "owner", erase: true });
});

it("clears the dashboard warning on reset and ignores a late failure", async () => {
  const cookie = new CookiePush(vi.fn(), vi.fn());
  cookie.begin("A");
  Object.assign(cookie.login!, { token: "test", receivedAt: Date.now() });
  let reject!: (error: Error) => void;
  cookie.afterOn = () => new Promise<void>((_, fail) => (reject = fail));
  push = new Push(cookie, notifier);
  push.joined(true);
  await push.prepare();
  const job = push.on();
  await vi.waitFor(() => expect(reject).toBeDefined());
  push.dashboardWarning = true;
  push.reset();
  expect(push.dashboardWarning).toBe(false);
  reject(Error("late"));
  await job;
  expect(push.dashboardWarning).toBe(false);
});

it("clears shared consent at logout while preserving a known user's choice", async () => {
  const cookie = new CookiePush(vi.fn(), vi.fn());
  cookie.begin();
  push = new Push(cookie, notifier);
  await push.stop("all");
  expect(answer).toHaveBeenCalledWith(
    expect.objectContaining({
      type: "stop",
      mode: "all",
      user: "~",
      erase: true,
    }),
  );
  answer.mockClear();
  await push.stop("owner");
  expect(answer).toHaveBeenCalledWith({ type: "stop", server, user: "~", mode: "owner" });
  answer.mockClear();
  cookie.begin("known");
  await push.stop("all");
  expect(answer).toHaveBeenCalledWith({ type: "stop", server, user: "known", mode: "all" });
});

it("stores the actual expiry after cookie refresh without issuing a PUT", async () => {
  const cookie = new CookiePush(vi.fn(), vi.fn());
  cookie.begin("known");
  const expiry = Date.now() + 120000;
  vi.spyOn(cookie, "status").mockResolvedValue(expiry);
  const afterOn = vi.spyOn(cookie, "afterOn");
  push = new Push(cookie, notifier);
  push.joined(true);
  await push.sync();
  expect(answer).toHaveBeenCalledWith(expect.objectContaining({ type: "save", expiresAt: expiry }));
  expect(methods()).not.toContain("PUT");
  expect(afterOn).not.toHaveBeenCalled();
  expect(push.state?.expiresAt).toBe(expiry);
  await push.sync();
  expect(cookie.status).toHaveBeenCalledTimes(2);
  expect(methods()).not.toContain("PUT");
});

it.each(["known", "~"])("handles null expiry after refresh for %s", async (user) => {
  const cookie = new CookiePush(vi.fn(), vi.fn());
  cookie.begin(user === "~" ? undefined : user);
  Object.assign(cookie.login!, { token: "test", receivedAt: Date.now() });
  vi.spyOn(cookie, "status").mockResolvedValue(null);
  push = new Push(cookie, notifier);
  push.joined(true);
  await push.sync();
  if (user === "~") {
    expect(messages()).toContain("off");
    expect(methods()).not.toContain("PUT");
  } else {
    expect(methods().filter((method) => method === "PUT")).toHaveLength(1);
  }
});

it("refreshes an old bearer once and joins a refresh without recursively renewing", async () => {
  store.save({ ...stored(), receivedAt: Date.now() - 60000 }, true);
  session.resume();
  await Promise.all([push.update(), session.refreshForPush(false)]);
  expect(methods()).toEqual(["refresh", "GET", "PUT"]);
  expect(request.mock.calls.at(-1)?.[1]?.headers).toMatchObject({ Authorization: "Bearer fresh" });
  request
    .mockClear()
    .mockImplementationOnce(ok)
    .mockResolvedValueOnce(Response.json({ error: "refresh_required" }, { status: 409 }));
  await push.update();
  expect(methods()).toEqual(["GET", "PUT", "GET", "refresh", "PUT"]);
});

it.each([false, true])(
  "renews from the refreshing tab only with a matching key (%s)",
  async (matches) => {
    answer.mockImplementation(async (m) =>
      m.type === "save" ? { kind: "saved" } : { ...view(matches), expiresAt: 1 },
    );
    await vi.advanceTimersByTimeAsync(100000);
    await vi.waitFor(() => expect(push.busy).toBe(false));
    expect(methods()).toEqual(matches ? ["refresh", "GET", "PUT"] : ["refresh"]);
    if (!matches) {
      await push.update({ ...choices, excluded: ["a"] });
      expect(messages()).toContain("choices");
      expect(methods()).toEqual(["refresh"]);
      expect(manager.subscribe).not.toHaveBeenCalled();
    }
  },
);

it("keeps exclusions on overflow and does not PUT on key change or a stale generation", async () => {
  await push.update({ ...choices, excluded: Array(257).fill("a") });
  expect([push.failure, messages()]).toEqual(["too_large", ["state"]]);
  manager.getSubscription.mockResolvedValueOnce({
    ...subscription,
    options: { applicationServerKey: new ArrayBuffer(1) },
  });
  await push.update();
  expect(messages()).toContain("owner");
  answer.mockResolvedValueOnce(view()).mockResolvedValueOnce({ ...view(), generation: "new" });
  await push.update();
  expect(methods()).toEqual(["GET", "GET"]);
});

it("clears only the stale prompt on reading an active registration", async () => {
  await push.prepare();
  answer.mockResolvedValueOnce({ kind: "stale" }).mockResolvedValueOnce({
    ...view(),
    generation: "second",
  });
  await push.on();
  expect([push.state?.generation, push.active, push.failure]).toEqual(["second", true, undefined]);
  expect(methods()).toEqual(["GET"]);

  push.failure = "again";
  answer.mockResolvedValueOnce({ ...view(), expiresAt: Date.now() });
  await push.visit("focus");
  expect(push.failure).toBe("again");
  await push.visit("focus");
  expect(push.failure).toBeUndefined();
  push.failure = "uncertain";
  await push.visit("focus");
  expect(push.failure).toBe("uncertain");
});

it("uses the generation from before the press and never saves a late PUT after Off", async () => {
  await push.prepare();
  answer.mockResolvedValueOnce({ kind: "stale" }).mockResolvedValueOnce(view(false));
  await push.on();
  expect(answer).toHaveBeenCalledWith(
    expect.objectContaining({ reason: "on", generation: "first" }),
  );
  expect(push.failure).toBe("again");
  let resolve!: (r: Response) => void;
  const held = { promise: new Promise<Response>((r) => (resolve = r)) };
  request.mockImplementationOnce(ok).mockReturnValueOnce(held.promise);
  const on = push.on();
  await vi.waitFor(() => expect(methods()).toContain("PUT"));
  await push.stop("off");
  resolve(await ok("", { method: "PUT" }));
  await on;
  expect(messages()).not.toContain("save");
});

it.each(["ticket", "refresh", "persona", "management"])(
  "stops for %s 401 only with the saved token, even after expiry",
  async (path) => {
    for (const current of [false, true]) {
      store.save(stored(), true);
      session.resume();
      store.save({ ...stored(), token: current ? "value" : "other", expiresAt: 1 }, true);
      answer.mockClear();
      request.mockImplementation(async () => invalid());
      if (path === "ticket") {
        if ((await session.ticket(abort.signal)).kind === "unauthorized") session.end();
      } else if (path === "refresh") await session.refreshForPush(true);
      else if (path === "persona") await session.get("/image", {});
      else {
        store.save(stored(), true);
        request.mockImplementationOnce(async () => {
          store.save({ ...stored(), token: current ? "value" : "other", expiresAt: 1 }, true);
          return invalid();
        });
        await push.prepare();
      }
      expect(session.view.kind).toBe("logged_out");
      expect(messages().includes("owner")).toBe(current);
    }
  },
);

it("captures the old bearer and digest for logout, warns even after fallback, retries only the stop", async () => {
  answer.mockResolvedValueOnce({ kind: "failed" });
  session.logOut();
  expect(session.view.kind).toBe("logged_out");
  await vi.waitFor(() => expect(unsubscribe).toHaveBeenCalledOnce());
  expect(request.mock.calls[0]?.[1]).toMatchObject({
    method: "DELETE",
    headers: { Authorization: "Bearer value" },
    body: JSON.stringify({ device: await digestOf(endpoint) }),
  });
  await push.visit("restore");
  expect(push.warning).toBe(true);
  await push.visit("focus");
  expect(push.warning).toBe(false);
  expect(messages()).toEqual(["all", "check", "all", "check"]);
  expect(methods()).toEqual(["DELETE"]);
});

it("checks the present login on focus after A failed and B arrived", async () => {
  answer.mockResolvedValueOnce({ kind: "failed" });
  await push.visit("login");
  expect(push.warning).toBe(true);
  store.end("A", true);
  store.save(stored("B"), true);
  session.resume();
  await push.visit("focus");
  expect(answer).toHaveBeenLastCalledWith(expect.objectContaining({ user: "B", kept: true }));
  expect(push.warning).toBe(false);
  expect(methods()).not.toContain("PUT");
});

it("checks all unexpired kept logins even for a tab-only visit", async () => {
  store.save({ ...stored(), id: "tab" }, false);
  store.save({ ...stored("B"), approvedAt: Date.now() + 1 }, true);
  session.resume();
  for (const kept of [true, false]) {
    await push.visit("focus");
    expect(answer).toHaveBeenLastCalledWith(expect.objectContaining({ user: "A", kept }));
    store.save({ ...stored(), expiresAt: Date.now() }, true);
  }
  await push.update();
  session.logOut();
  expect(messages()).toEqual(["check", "check"]);
  expect(methods()).toEqual([]);
});

it("sends named stops on permission loss, role loss and another tab's logout", async () => {
  await flush();
  its.change("denied");
  push.joined(false);
  session.onStorage(new StorageEvent("storage", { storageArea: localStorage, key: null }));
  expect(messages().filter((m) => m === "owner")).toHaveLength(3);
});

it("does not renew after a failed refresh or when the token was not actually saved", async () => {
  store.save({ ...stored(), receivedAt: Date.now() - 60000 }, true);
  session.resume();
  request.mockImplementationOnce(ok).mockResolvedValueOnce(new Response(null, { status: 503 }));
  await push.update();
  expect(methods()).toEqual(["GET", "refresh"]);
  expect(push.failure).toBe("failed");
  localStorage.clear();
  await push.prepare();
  await push.update();
  expect([push.ready, methods()]).toEqual([false, ["GET", "refresh"]]);
});

it("bounds subscription after permission, and stops if the browser needs a gesture", async () => {
  manager.getSubscription.mockResolvedValue(null);
  manager.subscribe.mockImplementationOnce(() => new Promise(() => {}));
  await push.prepare();
  const on = push.on();
  await vi.advanceTimersByTimeAsync(29999);
  expect(push.busy).toBe(true);
  expect(push.starting).toBe(true);
  await vi.advanceTimersByTimeAsync(1);
  await on;
  expect(push.failure).toBe("failed");
  manager.subscribe.mockRejectedValueOnce(new DOMException("gesture", "NotAllowedError"));
  answer.mockImplementation(async (m) => (m.type === "stop" ? { kind: "stopped" } : view(false)));
  await push.on();
  expect(push.failure).toBe("again");
  expect(messages()).toContain("off");
  expect(methods()).not.toContain("PUT");
});

it("handles a lost save reply by reading on focus and stops on management 403", async () => {
  answer
    .mockResolvedValueOnce(view())
    .mockResolvedValueOnce(view())
    .mockResolvedValueOnce({ kind: "failed" });
  await push.update();
  expect(push.failure).toBe("uncertain");
  await push.visit("focus");
  expect(push.active).toBe(true);
  expect(methods()).toEqual(["GET", "PUT"]);
  request.mockResolvedValueOnce(new Response(null, { status: 403 }));
  await push.update();
  expect(messages()).toContain("owner");
  expect(push.eligible).toBe(false);
  expect(session.view.kind).toBe("logged_in");
});

it("does not enroll on an edit, a locale change or a refresh without consent", async () => {
  answer.mockResolvedValue({ ...view(false), choices: undefined });
  await push.update({ ...choices, excluded: ["one"] });
  await push.update();
  await vi.advanceTimersByTimeAsync(100000);
  expect(messages()).toEqual(["state", "state", "state"]);
  expect(methods()).toEqual(["refresh"]);
});

it("ignores a refusal of the previous login after a new sign-in", async () => {
  let finish!: (reply: Response) => void;
  request.mockImplementationOnce(() => new Promise((r) => (finish = r)));
  answer.mockResolvedValueOnce({ kind: "stopped", digest: await digestOf(endpoint) });
  session.logOut();
  await flush();
  store.save(stored("B"), true);
  session.resume();
  finish(invalid());
  await flush();
  expect(session.login?.user).toBe("B");
  expect(messages()).toEqual(["all"]);
});

it("does not schedule another renewal on a refresh for PUT", async () => {
  const renew = vi.fn();
  session.onRefresh = renew;
  expect(await session.refreshForPush(true)).toBe(true);
  expect(renew).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(129600000);
  expect(renew).toHaveBeenCalledOnce();
});

it("keeps the removal warning until the failed Off succeeds, even over another successful stop", async () => {
  answer.mockResolvedValueOnce({ kind: "failed" });
  await push.stop("off");
  await push.stop("owner");
  expect(push.warning).toBe(true);
  await push.visit("focus");
  expect(push.warning).toBe(false);
  expect(messages()).toEqual(["off", "owner", "state", "off", "check"]);
});

const edit = (id: string) => ({ ...choices, excluded: [id] });

it.each([
  ["subscription", false],
  ["subscription", true],
  ["choices", false],
  ["choices", true],
] as const)("checks the generation at %s across focus (changed: %s)", async (at, changed) => {
  const focus = async () => {
    if (changed) answer.mockResolvedValueOnce({ ...view(), generation: "new" });
    await push.visit("focus");
  };
  if (at === "subscription")
    manager.getSubscription.mockImplementationOnce(async () => {
      await focus();
      return subscription;
    });
  else
    answer.mockResolvedValueOnce(view()).mockImplementationOnce(async () => {
      await focus();
      return { kind: "saved" };
    });
  await push.update(edit("one"));
  expect(messages().includes("choices")).toBe(!changed || at === "choices");
  if (changed) {
    expect([push.failure, methods(), push.state?.generation]).toEqual(["uncertain", [], "new"]);
  } else {
    expect(methods()).toEqual(["GET", "PUT"]);
    expect(push.state?.choices).toEqual(edit("one"));
  }
});

it.each([false, true])(
  "sends only the last edit and language after a busy PUT (%s)",
  async (editAlso) => {
    const previous = i18n.locale;
    try {
      i18n.locale = "en";
      request.mockImplementationOnce(ok).mockImplementationOnce(async (...args) => {
        if (editAlso) {
          await push.update(edit("one"));
          await push.update(edit("two"));
        }
        i18n.locale = "ja";
        await push.update();
        return ok(...args);
      });
      await push.update();
      expect(methods()).toEqual(["GET", "PUT", "GET", "PUT"]);
      expect(messages().filter((m) => m === "choices")).toHaveLength(editAlso ? 1 : 0);
      expect(JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body))).toMatchObject({
        ...(editAlso ? edit("two") : choices),
        language: "ja",
      });
    } finally {
      i18n.locale = previous;
    }
  },
);

it("reports an edit that cannot follow a PUT across generations", async () => {
  request.mockImplementationOnce(ok).mockImplementationOnce(async (...args) => {
    await push.update(edit("one"));
    answer
      .mockResolvedValueOnce({ kind: "saved" })
      .mockResolvedValueOnce({ ...view(), generation: "new" });
    return ok(...args);
  });
  await push.update();
  expect(messages()).not.toContain("choices");
  expect(push.failure).toBe("uncertain");
});

it.each(["A", "B"])(
  "accepts a successful PUT only for the same login after refresh (%s)",
  async (id) => {
    request.mockImplementationOnce(ok).mockImplementationOnce(async (...args) => {
      const fresh = { ...stored(), id, token: "updated", approvedAt: Date.now() + 1 };
      store.save(fresh, true);
      if (id === "A")
        session.onStorage(
          new StorageEvent("storage", {
            storageArea: localStorage,
            key: "kaoiro-client-ng.login.A",
            newValue: JSON.stringify(fresh),
          }),
        );
      else session.resume();
      return ok(...args);
    });
    await push.update();
    expect(session.login?.token).toBe("updated");
    expect(messages().includes("save")).toBe(id === "A");
  },
);

it("blocks starting and continuing a registration on a removal warning", async () => {
  await push.prepare();
  request.mockClear().mockImplementationOnce(async (...args) => {
    answer.mockResolvedValueOnce({ kind: "failed" });
    await push.visit("login");
    return ok(...args);
  });
  await push.on();
  expect(push.warning).toBe(true);
  expect(methods()).toEqual(["GET", "DELETE"]);
  await push.visit("restore");
  answer.mockClear();
  its.Notification.permission = "default";
  await push.on();
  expect(its.Notification.requestPermission).not.toHaveBeenCalled();
  expect(messages()).toEqual([]);
});

it("keeps a failed sign-in warning after an earlier login succeeds late", async () => {
  let release!: (reply: PushReply) => void;
  answer.mockImplementationOnce(() => new Promise((r) => (release = r)));
  const old = push.visit("login");
  store.end("A", true);
  store.save(stored("B"), true);
  session.resume();
  push.reset();
  answer.mockResolvedValueOnce({ kind: "failed" });
  await push.visit("login");
  release(view());
  await old;
  expect(push.warning).toBe(true);
  await push.visit("focus");
  expect(push.warning).toBe(false);
});

it("retries a failed open as open just once without restarting", async () => {
  answer.mockResolvedValueOnce({ kind: "failed" });
  await push.visit("open");
  await push.visit("focus");
  await push.visit("focus");
  expect(answer.mock.calls.map(([m]) => m.type === "check" && m.reason)).toEqual([
    "open",
    "open",
    "visit",
  ]);
  expect(methods()).toEqual([]);
});

it("drops failed requests and warnings when the registration has gone", async () => {
  answer.mockResolvedValue({ kind: "failed" });
  await push.stop("off");
  await push.visit("login");
  expect(push.warning).toBe(true);
  answer.mockImplementation(async () => undefined);
  await push.visit("focus");
  expect(push.warning).toBe(false);
  await push.visit("focus");
  expect(messages()).toEqual(["off", "check", "off", "check", "check"]);
});

it("requires fresh privilege after switching logins", async () => {
  store.end("A", true);
  store.save(stored("B"), true);
  session.resume();
  push.reset();
  await push.visit("login");
  expect(push.eligible).toBe(false);
  expect(methods()).toEqual([]);
  push.joined(true);
  expect(push.eligible).toBe(true);
  await vi.waitFor(() => expect(methods()).toContain("PUT"));
});

it("discards pending edits on Off before the next attempt", async () => {
  request.mockImplementationOnce(ok).mockImplementationOnce(async (...args) => {
    await push.update(edit("old"));
    await push.stop("off");
    return ok(...args);
  });
  await push.update();
  await push.prepare();
  await push.on();
  expect(messages()).not.toContain("choices");
  expect(methods()).toEqual(["GET", "PUT", "GET", "GET", "PUT"]);
});

it("reports failure if no state comes back for an edit", async () => {
  answer.mockResolvedValueOnce({ kind: "failed" });
  await push.update(edit("lost"));
  expect(push.failure).toBe("uncertain");
});

it.each(["language", "refresh", "size"])("keeps an unsaved edit across %s", async (cause) => {
  const previous = i18n.locale;
  try {
    answer.mockImplementation(async (m) => (m.type === "choices" ? { kind: "failed" } : view()));
    manager.getSubscription.mockImplementationOnce(async () => {
      if (cause === "language") i18n.locale = previous === "en" ? "ja" : "en";
      if (cause === "refresh") session.onRefresh?.();
      else await push.update();
      return subscription;
    });
    await push.update(edit(cause === "size" ? "a".repeat(129) : "a"));
    expect(push.failure).toBe(cause === "size" ? "too_large" : "uncertain");
    expect(methods()).toEqual([]);
  } finally {
    i18n.locale = previous;
  }
});

it("keeps the failed registration visible when only a queued edit succeeds", async () => {
  answer.mockImplementation(async (m) => (m.type === "choices" ? { kind: "saved" } : view(false)));
  request.mockImplementationOnce(ok).mockImplementationOnce(async () => {
    await push.update(edit("one"));
    return new Response(null, { status: 503 });
  });
  await push.visit("open");
  await vi.waitFor(() => expect(push.busy).toBe(false));
  expect(push.state?.choices).toEqual(edit("one"));
  expect(push.failure).toBe("uncertain");
});

it("does not report a lost edit for a dismissal during a language update", async () => {
  its.change("default");
  its.Notification.requestPermission.mockImplementationOnce(async () => {
    await push.update();
    return "default";
  });
  answer.mockResolvedValue({ ...view(false), choices: undefined });
  await push.prepare();
  await push.on();
  expect(its.Notification.requestPermission).toHaveBeenCalled();
  expect(push.failure).toBeUndefined();
});

it("drops queued edits when a new login resets the page", async () => {
  const before = push.update();
  await push.update(edit("old"));
  push.reset();
  push.joined(true);
  await before;
  await push.update();
  expect(methods()).toEqual(["GET", "PUT"]);
  expect(messages()).not.toContain("choices");
});

it("distinguishes local setup from a missing key and clears only those errors on retry", async () => {
  vi.spyOn(notifier, "prepare").mockResolvedValueOnce(null);
  answer.mockResolvedValueOnce({ kind: "failed" });
  request.mockResolvedValueOnce(Response.json({}));
  for (const reason of ["prepare", "prepare", "unavailable", undefined]) {
    await push.prepare();
    expect([push.ready, push.failure]).toEqual([!reason, reason]);
  }
  for (const failure of ["prepare", "again", "uncertain"] as const) {
    push.failure = failure;
    await push.prepare();
    expect(push.failure).toBe(failure === "prepare" ? undefined : failure);
  }
});

it.each(["expired", "stopped", "permission"])(
  "resumes a saved choice on reload after %s",
  async (cause) => {
    const paused = { ...view(cause === "expired"), expiresAt: 1 };
    answer.mockImplementation(async (m) => (m.type === "save" ? { kind: "saved" } : paused));
    if (cause === "permission") its.change("default");
    await push.visit("focus");
    expect(push.active).toBe(false);
    expect(methods()).toEqual([]);
    await push.visit("open");
    await vi.waitFor(() => expect(push.busy).toBe(false));
    if (cause === "permission") {
      expect(push.active).toBe(false);
      expect(its.Notification.requestPermission).not.toHaveBeenCalled();
      its.Notification.requestPermission.mockImplementationOnce(async () => {
        its.change("granted");
        return "granted";
      });
      await push.prepare();
      await push.on();
      expect(its.Notification.requestPermission).toHaveBeenCalledOnce();
    }
    expect(push.active).toBe(true);
    expect(methods()).toContain("PUT");
  },
);

it("does not renew from a tab-only login while the same owner has a kept login", async () => {
  store.save({ ...stored(), id: "tab", receivedAt: Date.now() + 1 }, false);
  session.resume();
  expect(session.view).toMatchObject({ kept: false });
  expect(session.kept("A")).toBe(true);
  await push.visit("open");
  await vi.waitFor(() => expect(push.busy).toBe(false));
  expect(push.eligible).toBe(false);
  await push.update();
  await push.update(edit("one"));
  expect(methods()).toEqual([]);
  expect(messages()).toEqual(["check"]);
});

it.each(["expired", "stopped", "rotated"])(
  "resumes %s with all the saved choices on a press",
  async (cause) => {
    const prefs = { ...edit("one"), turn_ends: false };
    const paused = { ...view(cause !== "stopped"), choices: prefs, expiresAt: 1 };
    answer.mockImplementation(async (m) => {
      if (m.type === "save") return { kind: "saved" };
      if (m.type === "stop") return { kind: "stopped" };
      return paused;
    });
    await push.prepare();
    if (cause === "rotated") {
      manager.getSubscription.mockResolvedValueOnce({
        ...subscription,
        options: { applicationServerKey: new ArrayBuffer(1) },
      });
      await push.on(prefs);
      expect(messages()).toContain("owner");
      paused.matches = false;
    }
    if (!paused.matches) manager.getSubscription.mockResolvedValueOnce(null);
    await push.on(prefs);
    expect(push.active).toBe(true);
    expect(push.state?.choices).toEqual({ ...prefs, language: i18n.locale });
    expect(JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body))).toMatchObject({
      turn_ends: false,
      excluded: ["one"],
    });
  },
);

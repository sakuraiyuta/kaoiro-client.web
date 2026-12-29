import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthApi } from "../src/auth/api";
import { Session, type SessionView } from "../src/auth/session";
import { LoginStore, type StoredLogin } from "../src/auth/store";

const SERVER = "https://kaoiro.test";
const LOGIN = "kaoiro-client-ng.login.";
const ENDED = "kaoiro-client-ng.ended.";
const DAY = 24 * 60 * 60 * 1_000;

interface Call {
  path: string;
  init: RequestInit;
  answer: (status: number, body: unknown, headers?: Record<string, string>) => void;
  fail: () => void;
}

let calls: Call[];
let view: SessionView;

const fakeFetch = ((url: string, init: RequestInit) =>
  new Promise((resolve, reject) => {
    calls.push({
      path: url.replace(SERVER, ""),
      init,
      answer: (status, body, headers) =>
        resolve(
          new Response(
            body === "" ? null : JSON.stringify(body),
            headers ? { status, headers } : { status },
          ),
        ),
      fail: () => reject(new TypeError("network")),
    });
  })) as unknown as typeof fetch;

/** A page. Two pages share localStorage, as two tabs do. */
function page(tab: Storage = new MemoryStorage()): Session {
  const store = new LoginStore(tab, localStorage);
  return new Session(new AuthApi(SERVER, fakeFetch), store, (next) => (view = next));
}

class MemoryStorage implements Storage {
  #map = new Map<string, string>();
  get length() {
    return this.#map.size;
  }
  clear = () => this.#map.clear();
  getItem = (key: string) => this.#map.get(key) ?? null;
  key = (index: number) => [...this.#map.keys()][index] ?? null;
  removeItem = (key: string) => void this.#map.delete(key);
  setItem = (key: string, value: string) => void this.#map.set(key, value);
}

const code = (more = {}) => ({
  device_code: "dev",
  user_code: "BCD-FGH-JKL",
  verification_uri: `${SERVER}/device`,
  verification_uri_complete: `${SERVER}/device#code=BCD-FGH-JKL`,
  expires_in: 600,
  interval: 5,
  ...more,
});
const granted = (token = "secret-1") => ({
  access_token: token,
  token_type: "Bearer",
  expires_in: 259_200,
  role: "operator",
  identity: { provider: "nextcloud", uid: "ao" },
});
const INVALID = { "www-authenticate": 'Bearer realm="kaoiro", error="invalid_token"' };

const flush = () => vi.advanceTimersByTimeAsync(0);
const keysOf = (area: Storage, prefix: string) =>
  Array.from({ length: area.length }, (_, index) => area.key(index)!).filter((key) =>
    key.startsWith(prefix),
  );
/** The only login in the storage, whether it ended or not. */
function stored(area: Storage = localStorage): StoredLogin | null {
  const [key, ...more] = keysOf(area, LOGIN);
  expect(more).toEqual([]);
  return key === undefined ? null : (JSON.parse(area.getItem(key)!) as StoredLogin);
}
const last = () => calls.at(-1)!;

async function logIn(session: Session, keep: boolean, token = "secret-1"): Promise<void> {
  void session.logIn(keep);
  last().answer(200, code());
  await vi.advanceTimersByTimeAsync(5_000);
  last().answer(200, granted(token));
  await flush();
}

function storageEvent(key: string | null, newValue: string | null): StorageEvent {
  return new StorageEvent("storage", { key, newValue, storageArea: localStorage });
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-27T00:00:00Z") });
  calls = [];
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("the device flow", () => {
  it("shows the code and logs in after the approval", async () => {
    const tab = new MemoryStorage();
    const session = page(tab);
    void session.logIn(false);
    expect(view.kind).toBe("requesting");
    expect(last().path).toBe("/oauth/device");
    expect(last().init.method).toBe("POST");
    expect(last().init.headers).toBeUndefined();
    expect(last().init.credentials).toBeUndefined();
    expect(String(last().init.body)).toBe("client_id=kaoiro-client-ng");
    last().answer(200, code());
    await flush();
    expect(view).toMatchObject({ kind: "waiting", userCode: "BCD-FGH-JKL" });
    await vi.advanceTimersByTimeAsync(4_999);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(last().path).toBe("/oauth/token");
    last().answer(400, { error: "authorization_pending" });
    await vi.advanceTimersByTimeAsync(5_000);
    last().answer(200, granted());
    await flush();
    expect(view).toMatchObject({ kind: "logged_in", user: "nextcloud:ao", role: "operator" });
    expect(stored(tab)?.token).toBe("secret-1");
    expect(stored()).toBeNull();
  });

  it("waits five seconds longer after each slow_down", async () => {
    void page().logIn(false);
    last().answer(200, code());
    await vi.advanceTimersByTimeAsync(5_000);
    last().answer(400, { error: "slow_down" });
    await vi.advanceTimersByTimeAsync(9_999);
    expect(calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toHaveLength(3);
    last().answer(400, { error: "slow_down" });
    await vi.advanceTimersByTimeAsync(14_999);
    expect(calls).toHaveLength(3);
  });

  it.each([
    ["access_denied", "denied"],
    ["expired_token", "expired"],
    ["invalid_grant", "invalid"],
  ])("ends with %s", async (error, failure) => {
    void page().logIn(false);
    last().answer(200, code());
    await vi.advanceTimersByTimeAsync(5_000);
    last().answer(400, { error });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(view).toMatchObject({ kind: "logged_out", failure });
    expect(calls).toHaveLength(2);
  });

  it("goes on after a network failure, until the code has expired", async () => {
    void page().logIn(false);
    last().answer(200, code({ expires_in: 12 }));
    await vi.advanceTimersByTimeAsync(5_000);
    last().fail();
    await vi.advanceTimersByTimeAsync(5_000);
    last().fail();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(calls).toHaveLength(4);
    last().fail();
    await flush();
    expect(view).toMatchObject({ kind: "logged_out", failure: "expired" });
  });

  it.each([
    [503, { error: "temporarily_unavailable" }, "unavailable"],
    [200, code({ user_code: 5 }), "network"],
    [200, code({ verification_uri_complete: "https://elsewhere.test/device" }), "network"],
    [200, code({ verification_uri_complete: "javascript:alert(1)" }), "network"],
  ])("does not show a code for %s %j", async (status, body, failure) => {
    void page().logIn(false);
    last().answer(status, body);
    await flush();
    expect(view).toMatchObject({ kind: "logged_out", failure });
  });

  it("stops polling when the person leaves, and ignores a late approval", async () => {
    const tab = new MemoryStorage();
    const session = page(tab);
    void session.logIn(false);
    last().answer(200, code());
    await vi.advanceTimersByTimeAsync(5_000);
    session.cancel();
    last().answer(200, granted());
    await vi.advanceTimersByTimeAsync(60_000);
    expect(view).toMatchObject({ kind: "logged_out", failure: null });
    expect(calls).toHaveLength(2);
    expect(stored(tab)).toBeNull();
  });
});

describe("keeping the token fresh", () => {
  it("refreshes at half of the lifetime with the token in the header", async () => {
    const session = page();
    await logIn(session, true);
    const { id } = stored()!;
    await vi.advanceTimersByTimeAsync(1.5 * DAY - 1);
    expect(calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(last().path).toBe("/session/refresh");
    expect(last().init.headers).toEqual({ Authorization: "Bearer secret-1" });
    last().answer(200, { access_token: "secret-2", token_type: "Bearer", expires_in: 3_600 });
    await flush();
    expect(session.token).toBe("secret-2");
    expect(stored()).toMatchObject({ id, token: "secret-2" });
    await vi.advanceTimersByTimeAsync(1_800_000);
    expect(last().init.headers).toEqual({ Authorization: "Bearer secret-2" });
  });

  it("tries again after a failure, and ends the login only for an invalid token", async () => {
    const session = page();
    await logIn(session, true);
    await vi.advanceTimersByTimeAsync(1.5 * DAY);
    last().fail();
    await vi.advanceTimersByTimeAsync(60_000);
    last().answer(401, "");
    await flush();
    expect(view.kind).toBe("logged_in");
    await vi.advanceTimersByTimeAsync(60_000);
    last().answer(401, "", INVALID);
    await flush();
    expect(view).toMatchObject({ kind: "logged_out", ended: true });
    expect(session.token).toBeNull();
  });

  it("logs out only this page when its token is refused", async () => {
    const session = page();
    await logIn(session, true);
    const other = page();
    other.resume();
    await vi.advanceTimersByTimeAsync(1.5 * DAY);
    const [mine, theirs] = calls.slice(-2) as [Call, Call];
    theirs.answer(200, { access_token: "secret-2", token_type: "Bearer", expires_in: 3_600 });
    await flush();
    mine.answer(401, "", INVALID);
    await flush();
    expect(session.token).toBeNull();
    expect(other.token).toBe("secret-2");
    expect(stored()?.token).toBe("secret-2");
    expect(keysOf(localStorage, ENDED)).toEqual([]);
  });

  it("removes a refused login of the tab", async () => {
    const tab = new MemoryStorage();
    const session = page(tab);
    await logIn(session, false);
    const ticket = session.ticket(new AbortController().signal);
    last().answer(401, "", INVALID);
    expect(await ticket).toEqual({ kind: "unauthorized" });
    session.end();
    expect(tab).toHaveLength(0);
  });
});

describe("answers of an earlier login or token", () => {
  it("do not bring back a login that another tab ended", async () => {
    const tab = new MemoryStorage();
    const session = page(tab);
    await logIn(session, true);
    const { id } = stored()!;
    await vi.advanceTimersByTimeAsync(1.5 * DAY);
    const refresh = last();
    const other = page();
    other.resume();
    other.logOut();
    // This page has not heard of it yet and writes its refreshed token.
    refresh.answer(200, { access_token: "secret-2", token_type: "Bearer", expires_in: 3_600 });
    await flush();
    expect(stored()?.token).toBe("secret-2");
    const reloaded = page(tab);
    reloaded.resume();
    expect(reloaded.token).toBeNull();
    expect(stored()).toBeNull();
    session.onStorage(storageEvent(ENDED + id, "1"));
    expect(session.token).toBeNull();
  });

  it("do not touch a login that was approved meanwhile", async () => {
    const session = page();
    await logIn(session, true);
    const old = stored()!;
    await vi.advanceTimersByTimeAsync(1.5 * DAY);
    const refresh = last();
    const other = page();
    other.resume();
    other.logOut();
    await logIn(other, true, "newer");
    const newer = stored()!;
    refresh.answer(200, { access_token: "secret-2", token_type: "Bearer", expires_in: 3_600 });
    await flush();
    session.onStorage(storageEvent(LOGIN + newer.id, JSON.stringify(newer)));
    expect(session.token).toBe("secret-2");
    session.onStorage(storageEvent(ENDED + old.id, "1"));
    expect(session.token).toBeNull();
    expect(localStorage.getItem(ENDED + newer.id)).toBeNull();
    expect(stored()?.token).toBe("newer");
  });

  it("discards a read that finishes after a different login starts", async () => {
    const session = page();
    await logIn(session, true);
    const first = stored()!;
    const pending = session.read("/api/personas/pack", {});
    const read = last();
    expect(read.path).toBe("/api/personas/pack");
    session.logOut();
    await logIn(session, true, "newer");
    expect(stored()?.id).not.toBe(first.id);
    read.answer(200, { id: "pack" });
    expect(await pending).toBeNull();
    expect(session.token).toBe("newer");
  });

  it("do not end a login that has a newer token", async () => {
    const session = page();
    await logIn(session, true);
    const login = stored()!;
    const ticket = session.ticket(new AbortController().signal);
    const call = last();
    expect(call.path).toBe("/session/ticket");
    session.onStorage(
      storageEvent(LOGIN + login.id, JSON.stringify({ ...login, token: "secret-2" })),
    );
    call.answer(401, { error: "unauthorized" }, INVALID);
    expect(await ticket).toEqual({ kind: "failed" });
    const second = session.ticket(new AbortController().signal);
    last().answer(401, { error: "unauthorized" }, INVALID);
    expect(await second).toEqual({ kind: "unauthorized" });
  });

  it("change nothing after a logout", async () => {
    const session = page();
    await logIn(session, true);
    await vi.advanceTimersByTimeAsync(1.5 * DAY);
    session.logOut();
    last().answer(200, { access_token: "secret-2", token_type: "Bearer", expires_in: 3_600 });
    await vi.advanceTimersByTimeAsync(3 * DAY);
    expect(view.kind).toBe("logged_out");
    expect(stored()).toBeNull();
    expect(calls).toHaveLength(3);
  });
});

describe("reading something for the page", () => {
  const read = (session: Session) => session.get("/api/personas", { cache: "reload" });

  it("sends the current token and gives only good answers", async () => {
    const session = page();
    expect(await read(session)).toBeNull();
    await logIn(session, true);
    const good = read(session);
    expect(last().path).toBe("/api/personas");
    expect(last().init).toMatchObject({
      cache: "reload",
      headers: { Authorization: "Bearer secret-1" },
    });
    last().answer(200, { ok: 1 });
    expect(await (await good)?.json()).toEqual({ ok: 1 });
    for (const status of [401, 404]) {
      const bad = read(session);
      last().answer(status, {});
      expect(await bad).toBeNull();
    }
    const dead = read(session);
    last().fail();
    expect(await dead).toBeNull();
    expect(view.kind).toBe("logged_in");
  });

  it("ends the login when the server refuses the current token, but not for an older one", async () => {
    const session = page();
    await logIn(session, true);
    const old = read(session);
    const call = last();
    const login = stored()!;
    session.onStorage(
      storageEvent(LOGIN + login.id, JSON.stringify({ ...login, token: "secret-2" })),
    );
    call.answer(401, {}, INVALID);
    expect(await old).toBeNull();
    expect(session.token).toBe("secret-2");
    const current = read(session);
    last().answer(401, {}, INVALID);
    expect(await current).toBeNull();
    expect(view).toMatchObject({ kind: "logged_out", ended: true });
  });
});

describe("logging out of a kept login", () => {
  it("ends the other kept logins of the browser, so that a reload stays logged out", async () => {
    const first = page();
    await logIn(first, true, "first");
    const second = page();
    await logIn(second, true, "second");
    expect(keysOf(localStorage, LOGIN)).toHaveLength(2);
    const reloaded = page();
    reloaded.resume();
    expect(reloaded.token).toBe("second");
    second.logOut();
    expect(stored()).toBeNull();
    expect(keysOf(localStorage, ENDED)).toHaveLength(2);
  });

  it("says that only this tab was logged out when the end cannot be recorded", async () => {
    const session = page();
    await logIn(session, true);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    session.logOut();
    expect(view).toMatchObject({ kind: "logged_out", onlyHere: true });
    expect(stored()).toBeNull();
  });

  it("forgets the ended logins after 31 days", async () => {
    const session = page();
    await logIn(session, true);
    session.logOut();
    vi.setSystemTime(Date.now() + 31 * DAY);
    page().resume();
    expect(keysOf(localStorage, ENDED)).toHaveLength(1);
    vi.setSystemTime(Date.now() + 1);
    page().resume();
    expect(keysOf(localStorage, ENDED)).toHaveLength(0);
  });
});

describe("a login of the tab next to a kept one", () => {
  it("is found first, and each logout removes only its own record", async () => {
    await logIn(page(), true, "kept");
    const tab = new MemoryStorage();
    const own = page(tab);
    await logIn(own, false, "own");
    const reloaded = page(tab);
    reloaded.resume();
    expect(reloaded.token).toBe("own");
    reloaded.onStorage(storageEvent(null, null));
    expect(reloaded.token).toBe("own");
    reloaded.logOut();
    expect(stored(tab)).toBeNull();
    expect(stored()?.token).toBe("kept");
  });
});

describe("resuming", () => {
  it("continues a stored login and refreshes one that is past its half at once", async () => {
    await logIn(page(), true);
    await vi.advanceTimersByTimeAsync(2 * DAY);
    calls = [];
    const session = page();
    session.resume();
    expect(view.kind).toBe("logged_in");
    await flush();
    expect(last().path).toBe("/session/refresh");
  });

  it("does not use an expired login, and forgets it after 31 days", async () => {
    await logIn(page(), true);
    vi.setSystemTime(Date.now() + 4 * DAY);
    const session = page();
    session.resume();
    expect(session.token).toBeNull();
    expect(stored()).not.toBeNull();
    vi.setSystemTime(Date.now() + 28 * DAY);
    page().resume();
    expect(stored()).toBeNull();
  });

  it.each(["", "{", "null", '{"token":"x"}', "[]"])("ignores an unreadable record %j", (value) => {
    localStorage.setItem(LOGIN + "x", value);
    view = { kind: "requesting" };
    page().resume();
    expect(view.kind).toBe("requesting");
    expect(localStorage).toHaveLength(0);
  });

  it("works when the browser refuses storage", async () => {
    const store = new LoginStore(null, null);
    const session = new Session(new AuthApi(SERVER, fakeFetch), store, (next) => (view = next));
    session.resume();
    await logIn(session, true);
    expect(view.kind).toBe("logged_in");
    session.logOut();
    expect(view).toMatchObject({ kind: "logged_out", onlyHere: true });
  });
});

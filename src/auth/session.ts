import type { TicketResult } from "../protocol/connection";
import { randomUUID } from "../protocol/uuid";
import { refusesToken, type AuthApi, type Login } from "./api";
import type { LoginStore, StoredLogin } from "./store";

const RETRY_REFRESH_MS = 60_000;
/** Longest delay a timer takes. */
const MAX_TIMER_MS = 2 ** 31 - 1;
/** Before anything happened. */
export const LOGGED_OUT: SessionView & { kind: "logged_out" } = {
  kind: "logged_out",
  failure: null,
  ended: false,
  onlyHere: false,
};
export const EXPIRY_WARNING_MS = 12 * 60 * 60 * 1_000;

export type LoginFailure = "unavailable" | "denied" | "expired" | "invalid" | "network";

export type SessionView =
  | {
      kind: "logged_out";
      failure: LoginFailure | null;
      /** The server refused the token, so the person did not ask for this. */
      ended: boolean;
      /** The logout could not be recorded for the other tabs. */
      onlyHere: boolean;
    }
  | { kind: "requesting" }
  | { kind: "waiting"; userCode: string; link: string; expiresAt: number }
  | {
      kind: "logged_in";
      id: string;
      user: string;
      role: string;
      expiresAt: number;
      /** Whether the browser keeps this login for other tabs. */
      kept: boolean;
    };

/** Logs in with the device flow, keeps the token fresh and ends the login. */
export class Session {
  #api: AuthApi;
  #store: LoginStore;
  #onChange: (view: SessionView) => void;
  #view: SessionView = LOGGED_OUT;
  #login: StoredLogin | null = null;
  #keep = false;
  #flow: AbortController | null = null;
  onStop?: (mode: "all" | "owner") => void;
  onRefresh?: () => void;
  #refreshing?: Promise<void>;
  #refreshTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(api: AuthApi, store: LoginStore, onChange: (view: SessionView) => void) {
    this.#api = api;
    this.#store = store;
    this.#onChange = onChange;
  }

  get view(): SessionView {
    return this.#view;
  }

  /** The token for a request, or null when logged out. */
  get token(): string | null {
    return this.#login?.token ?? null;
  }

  get login() {
    return this.#login;
  }

  kept(user?: string) {
    return this.#store
      .logins(true)
      .some((l) => (!user || l.user === user) && l.expiresAt > Date.now());
  }

  get saved() {
    return (
      this.#keep &&
      this.#store
        .logins(true)
        .some((l) => l.id === this.#login?.id && l.token === this.#login.token)
    );
  }

  /** Continues a stored login. */
  resume(): void {
    const stored = this.#store.load();
    if (stored === null) return;
    this.#keep = stored.keep;
    this.#use(stored.login);
  }

  async logIn(keep: boolean): Promise<void> {
    this.#flow?.abort();
    const flow = new AbortController();
    this.#flow = flow;
    const { signal } = flow;
    this.#publish({ kind: "requesting" });
    const result = await this.#api.requestCode(signal);
    if (signal.aborted) return;
    if (result.kind !== "code") {
      this.#logOutWith(result.kind === "unavailable" ? "unavailable" : "network");
      return;
    }
    const { code } = result;
    const expiresAt = Date.now() + code.expiresInMs;
    this.#publish({ kind: "waiting", userCode: code.userCode, link: code.link, expiresAt });

    let interval = code.intervalMs;
    for (;;) {
      await sleep(interval, signal);
      if (signal.aborted) return;
      const answer = await this.#api.poll(code.deviceCode, signal);
      if (signal.aborted) return;
      switch (answer.kind) {
        case "login": {
          this.#flow = null;
          this.#begin(answer.login, keep);
          return;
        }
        case "slow_down":
          interval += 5_000;
          break;
        case "pending":
          break;
        case "failed":
          // The server answers an expired code for ten more minutes, a dead network never.
          if (Date.now() < expiresAt) break;
          this.#logOutWith("expired");
          return;
        default:
          this.#logOutWith(answer.kind);
          return;
      }
    }
  }

  /** Leaves a login that waits for its approval. */
  cancel(): void {
    if (this.#flow !== null) this.#leave();
  }

  /** The person logs out. A kept login takes the other kept ones of the browser with it. */
  logOut(): void {
    const login = this.#login;
    if (login && this.#keep) this.onStop?.("all");
    const own = login === null || this.#store.end(login.id, this.#keep);
    const others = login === null || !this.#keep || this.#store.endKept();
    this.#leave({ onlyHere: this.#keep && !(own && others) });
  }

  /**
   * The server no longer accepts the token of this page. The kept record stays, since
   * another tab may have written a newer token of the same login.
   */
  end(): void {
    if (this.onStop && this.saved) this.onStop("owner");
    if (this.#login !== null && !this.#keep) this.#store.remove(this.#login.id, false);
    this.#leave({ ended: true });
  }

  /** Another tab ended or refreshed the kept login that this page uses. */
  onStorage(event: StorageEvent): void {
    if (!this.#keep || this.#login === null) return;
    const change = this.#store.change(event, this.#login.id);
    if (change?.kind === "refreshed") {
      this.#use(change.login);
    } else if (change?.kind === "ended") {
      this.onStop?.("owner");
      // A late refresh of this page may have written the record again.
      this.#store.remove(this.#login.id, true);
      this.#leave();
    }
  }

  async ticket(signal: AbortSignal): Promise<TicketResult> {
    const login = this.#login;
    if (login === null) return { kind: "failed" };
    const result = await this.#api.ticket(login.token, signal);
    // Only the current token can end the login.
    if (result.kind === "unauthorized" && this.#login?.token !== login.token) {
      return { kind: "failed" };
    }
    return result;
  }

  /**
   * Reads something for the page with the current token. Null if there is no good
   * answer; the login ends if the server refuses the token that is still the current one.
   */
  async get(path: string, init: RequestInit): Promise<Response | null> {
    const response = await this.read(path, init);
    return response?.ok ? response : null;
  }

  /** Keeps the status for a caller that distinguishes an absent resource. */
  async read(path: string, init: RequestInit): Promise<Response | null> {
    const login = this.#login;
    if (login === null) return null;
    const response = await this.#api.get(path, login.token, init);
    if (this.#login?.id !== login.id) return null;
    if (response && refusesToken(response) && this.#login.token === login.token) this.end();
    return response;
  }

  #begin(granted: Login, keep: boolean): void {
    const now = Date.now();
    const login: StoredLogin = {
      id: randomUUID(),
      token: granted.token,
      role: granted.role,
      user: granted.user,
      approvedAt: now,
      receivedAt: now,
      expiresAt: now + granted.expiresInMs,
    };
    this.#keep = keep;
    this.#store.save(login, keep);
    this.#use(login);
  }

  #use(login: StoredLogin): void {
    this.#refreshing = undefined;
    this.#login = login;
    const half = login.receivedAt + (login.expiresAt - login.receivedAt) / 2;
    this.#refreshAt(half);
    const { id, user, role, expiresAt } = login;
    this.#publish({ kind: "logged_in", id, user, role, expiresAt, kept: this.#keep });
  }

  #refreshAt(time: number): void {
    clearTimeout(this.#refreshTimer);
    const delay = Math.min(Math.max(time - Date.now(), 0), MAX_TIMER_MS);
    this.#refreshTimer = setTimeout(() => void this.#refresh(), delay);
  }

  /** Join the current refresh. A refresh for PUT must not trigger a second PUT. */
  async refreshForPush(force: boolean) {
    const login = this.#login;
    if (!login) return false;
    const age = Date.now() - login.receivedAt;
    if (!this.#refreshing && !force && age >= 0 && age < 60_000) return true;
    await this.#refresh(true);
    return this.#login !== login && this.#login?.id === login.id;
  }

  #refresh(forPush = false): Promise<void> {
    return (this.#refreshing ??= this.#renew(forPush));
  }

  async #renew(forPush: boolean): Promise<void> {
    const login = this.#login;
    if (login === null) return;
    const result = await this.#api.refresh(login.token, new AbortController().signal);
    if (this.#login !== login) return;
    this.#refreshing = undefined;
    if (result.kind === "grant") {
      const now = Date.now();
      const { token, expiresInMs } = result.grant;
      const fresh = { ...login, token, receivedAt: now, expiresAt: now + expiresInMs };
      this.#store.save(fresh, this.#keep);
      this.#use(fresh);
      if (!forPush) this.onRefresh?.();
    } else if (result.kind === "unauthorized") this.end();
    else this.#refreshAt(Date.now() + RETRY_REFRESH_MS);
  }

  #leave(how: { ended?: boolean; onlyHere?: boolean } = {}): void {
    this.#flow?.abort();
    this.#flow = null;
    clearTimeout(this.#refreshTimer);
    this.#login = null;
    this.#publish({ ...LOGGED_OUT, ...how });
  }

  #logOutWith(failure: LoginFailure): void {
    this.#flow = null;
    this.#publish({ ...LOGGED_OUT, failure });
  }

  #publish(view: SessionView): void {
    this.#view = view;
    this.#onChange(view);
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done);
  });
}

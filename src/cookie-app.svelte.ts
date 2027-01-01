import { CookieSession, takeLoginError, type CookieProvider } from "./auth/cookie-session";
import { CookiePush } from "./auth/cookie-push";
import { SERVER } from "./config";
import { SetupHint } from "./setup-hint.svelte";
import { Notifier } from "./notifier.svelte";
import { cookieSpritePath } from "./personas.svelte";
import { Push } from "./push.svelte";
import type { OpenTransport, TicketResult } from "./protocol/connection";
import { retryDelay } from "./protocol/connection";
import type { CookieLoginFailure, CookieLoginView } from "./ui/CookieLogin.svelte";
import { directories } from "./ui/launch";
import { News, noticeOf } from "./ui/news";
import { isStopped, waitingOf } from "./ui/waiting";
import { WorkspaceApp, storage } from "./workspace-app.svelte";

const REFRESH_MS = 12 * 60 * 60 * 1_000;
const LOGOUT_CHANNEL = "kaoiro-logout";

export class CookieApp extends WorkspaceApp {
  login = $state.raw<CookieLoginView>({ kind: "checking" });
  signedIn = $state(false);
  serverVersion = $state<string>();
  readonly setupHint = new SetupHint(storage("localStorage"));
  readonly notifier = new Notifier(storage("localStorage"), "/web/");
  #pushSession = new CookiePush(
    () => this.unauthorized(),
    () => this.demoted(),
  );
  readonly push = new Push(this.#pushSession, this.notifier);
  #news = new News();
  #everLive = $state(false);
  #session = new CookieSession(SERVER);
  #scope = new AbortController();
  #versionCheck?: AbortController;
  #broadcast?: BroadcastChannel;
  #user?: string;
  #firstCheck = true;
  #checkingTicket = false;
  #switchingUser = false;
  #failure: CookieLoginFailure | undefined;
  #methodsPending = false;
  #methodsFailures = 0;
  #methodsTimer?: ReturnType<typeof setTimeout>;
  #refreshTimer?: ReturnType<typeof setTimeout>;

  constructor(open?: OpenTransport) {
    super(open);
  }

  start(): () => void {
    const lifetime = new AbortController();
    this.#failure = takeLoginError();
    try {
      this.#broadcast = new BroadcastChannel(LOGOUT_CHANNEL);
      this.#broadcast.addEventListener(
        "message",
        () => {
          if (this.login.kind !== "loggingOut" && this.login.kind !== "unconfirmedLogout") {
            this.#signedOut();
          }
        },
        { signal: lifetime.signal },
      );
    } catch {
      // The next eligible request still checks the server session.
    }
    this.startWorkspaceListeners(lifetime.signal);
    this.notifier.start(lifetime.signal);
    window.addEventListener("focus", () => void this.#focus(), { signal: lifetime.signal });
    window.addEventListener(
      "storage",
      (event) => {
        this.notifier.onStorage(event);
        this.setupHint.onStorage(event);
      },
      {
        signal: lifetime.signal,
      },
    );
    window.addEventListener(
      "pageshow",
      (event) => {
        if (event.persisted && this.signedIn) {
          this.connection.replace();
          void this.#verifyOwner(() => this.push.visit("restore"));
        }
      },
      { signal: lifetime.signal },
    );
    this.#readVersion();
    this.#checkTicket();
    return () => {
      lifetime.abort();
      this.#versionCheck?.abort();
      this.#broadcast?.close();
      this.#broadcast = undefined;
      this.#resetRequests();
      this.connection.stop();
      this.clearWorkspace();
    };
  }

  protected ticket(signal: AbortSignal) {
    return this.#session.ticket(AbortSignal.any([signal, this.#scope.signal]));
  }

  protected override ticketAccepted({ user }: Extract<TicketResult, { kind: "ticket" }>): boolean {
    this.#checkingTicket = false;
    this.#firstCheck = false;
    const changed = this.signedIn && this.#user !== user;
    if (this.signedIn && !changed) return false;
    if (changed) {
      this.#switchingUser = true;
      this.#pushSession.stop("owner");
      this.push.reset();
      this.#clearNotices();
      this.#resetRequests();
      this.clearWorkspace();
      directories.forget();
    }
    this.#user = user;
    this.signedIn = true;
    this.#pushSession.begin(user);
    void this.push.visit("open");
    this.#failure = undefined;
    this.openWorkspace((path) => cookieSpritePath(path, SERVER));
    void this.#slide(this.#scope.signal);
    return changed;
  }

  protected async read(path: string, init: RequestInit) {
    if (!this.signedIn) return null;
    const session = this.#scope.signal;
    const signal = init.signal ? AbortSignal.any([session, init.signal]) : session;
    const response = await this.#session.read(path, { ...init, signal });
    return signal.aborted ? null : response;
  }

  protected unauthorized(): void {
    this.#firstCheck = false;
    if (!this.signedIn) void this.push.visit("open");
    this.#signedOut(this.signedIn ? "ended" : this.#failure);
  }

  async #focus() {
    void this.push.retryStops();
    await this.#verifyOwner(() => this.push.visit("focus", false));
  }

  async confirmPush(): Promise<boolean> {
    return this.#verifyOwner(() => {});
  }

  async #verifyOwner(next: () => void): Promise<boolean> {
    if (!this.signedIn) return false;
    const login = this.#pushSession.login;
    const signal = this.#scope.signal;
    const result = await this.#session.ticket(signal);
    if (signal.aborted || login !== this.#pushSession.login) return false;
    if (result.kind === "unauthorized") this.unauthorized();
    else if (result.kind === "ticket" && result.user !== this.#user) this.connection.replace();
    else if (result.kind === "ticket") {
      next();
      return true;
    }
    return false;
  }

  get initialOutage(): boolean {
    return !this.#everLive;
  }

  get session() {
    return this.signedIn
      ? { kind: "logged_in" as const, kept: true, expiresAt: Infinity }
      : { kind: "logged_out" as const };
  }

  protected override demoted(): void {
    this.#clearNotices();
    this.push.joined(false);
  }

  protected override linkChanged(becameLive: boolean, revoked: boolean): void {
    if (revoked) this.notifier.closeAll();
    if (revoked && !this.#switchingUser) this.push.joined(false);
    this.#switchingUser = false;
    this.#tell();
    if (becameLive) {
      this.push.joined(this.operator);
      this.#everLive = true;
      this.#readVersion();
    }
    if (!this.#checkingTicket) return;
    if (this.link.phase === "waiting") {
      this.login = { kind: "unavailable", initial: this.#firstCheck };
    } else if (this.link.phase === "connecting" && this.login.kind === "unavailable") {
      this.login = { ...this.login, retrying: true };
    }
  }

  override retry(): void {
    if (this.#checkingTicket || this.signedIn) super.retry();
    else if (this.login.kind === "unavailable") void this.#loadMethods();
  }

  async logIn(token: string): Promise<void> {
    const view = this.login;
    if (view.kind !== "methods" || !view.token || view.pending || !token.trim()) return;
    this.login = { ...view, pending: true, failure: undefined };
    const signal = this.#scope.signal;
    const response = await this.#session.logIn(token.trim(), signal);
    if (signal.aborted) return;
    if (response?.status === 204) {
      this.#failure = "tokenNotSaved";
      this.#resetRequests();
      this.#checkTicket();
    } else {
      const failure = response?.status === 401 ? "tokenRejected" : "tokenFailed";
      this.login = { ...view, failure };
    }
  }

  provider(provider: CookieProvider): void {
    const view = this.login;
    if (view.kind !== "methods" || view.pending || !view.providers.includes(provider)) return;
    location.assign(`/auth/${provider}?client=web`);
  }

  async logOut(): Promise<void> {
    if (!this.signedIn && this.login.kind !== "unconfirmedLogout") return;
    this.#clearLogin();
    this.login = { kind: "loggingOut" };
    const signal = this.#scope.signal;
    this.#broadcast?.postMessage(null);
    const response = await this.#session.logOut(signal);
    if (signal.aborted) return;
    if (response?.status === 204) {
      this.#broadcast?.postMessage(null);
      this.#signedOut();
    } else {
      this.login = { kind: "unconfirmedLogout" };
    }
  }

  #readVersion(): void {
    this.#versionCheck?.abort();
    this.#versionCheck = new AbortController();
    const { signal } = this.#versionCheck;
    void this.#session.serverVersion(signal).then((version) => {
      if (!signal.aborted) this.serverVersion = version;
    });
  }

  #checkTicket(): void {
    this.#checkingTicket = true;
    this.login = { kind: "checking" };
    this.connection.start();
  }

  #resetRequests(): void {
    this.#scope.abort();
    this.#scope = new AbortController();
    clearTimeout(this.#methodsTimer);
    clearTimeout(this.#refreshTimer);
    this.#methodsPending = false;
    this.#methodsFailures = 0;
  }

  #clearLogin(): void {
    const ended = this.signedIn;
    this.#pushSession.stop("all");
    this.push.reset();
    this.#clearNotices();
    this.#resetRequests();
    this.#checkingTicket = false;
    this.signedIn = false;
    this.#user = undefined;
    this.connection.stop();
    this.clearWorkspace();
    if (ended) directories.forget();
  }

  #signedOut(failure?: CookieLoginFailure): void {
    this.#clearLogin();
    this.#failure = failure;
    this.login = { kind: "checking" };
    void this.#loadMethods();
  }

  async #loadMethods(): Promise<void> {
    if (this.#methodsPending) return;
    clearTimeout(this.#methodsTimer);
    this.#methodsPending = true;
    if (this.login.kind === "unavailable") this.login = { ...this.login, retrying: true };
    const signal = this.#scope.signal;
    const methods = await this.#session.methods(signal);
    if (signal.aborted) return;
    this.#methodsPending = false;
    if (methods === null) {
      this.login = { kind: "unavailable" };
      this.#methodsTimer = setTimeout(
        () => void this.#loadMethods(),
        retryDelay(this.#methodsFailures++),
      );
    } else if (methods.standalone) {
      this.login = { kind: "trial" };
    } else {
      this.login = { kind: "methods", ...methods, failure: this.#failure };
    }
  }

  async #slide(signal: AbortSignal): Promise<void> {
    if (signal.aborted) return;
    const response = await this.#session.refresh(signal);
    if (signal.aborted) return;
    if (response?.status === 401) this.unauthorized();
    else {
      if (response?.status === 204) void this.#verifyOwner(() => this.push.sync());
      this.#refreshTimer = setTimeout(() => void this.#slide(signal), REFRESH_MS);
    }
  }

  #clearNotices(): void {
    this.notifier.closeAll();
    this.#news = new News();
  }

  #tell(): void {
    const { lobby } = this.link;
    if (lobby === null || !this.operator || this.workspace === null) return;
    if (lobby.markersIncomplete || !lobby.historyReceived) return;
    const waiting = waitingOf(lobby, this.workspace.seenErrors);
    const [first] = this.#news.look(lobby, waiting);
    if (waiting.length === 0) this.notifier.closeWaiting();
    if (first === undefined || document.hasFocus()) return;
    const notice = noticeOf(lobby, first, waiting.length, this.push.active);
    this.notifier.tell(notice, isStopped(first));
  }
}

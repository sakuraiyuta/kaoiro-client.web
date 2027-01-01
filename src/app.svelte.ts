import { AuthApi } from "./auth/api";
import { LOGGED_OUT, Session, type SessionView } from "./auth/session";
import { LoginStore } from "./auth/store";
import { SERVER } from "./config";
import { Notifier } from "./notifier.svelte";
import { Push } from "./push.svelte";
import { directories } from "./ui/launch";
import { News, noticeOf } from "./ui/news";
import { isStopped, waitingOf } from "./ui/waiting";
import { WorkspaceApp, storage } from "./workspace-app.svelte";

/** The client entry that uses the device login and its notifications. */
export class App extends WorkspaceApp {
  session = $state.raw<SessionView>(LOGGED_OUT);
  readonly notifier = new Notifier(storage("localStorage"));
  readonly push: Push;
  #session: Session;
  #restoring = true;
  #loginId: string | null = null;
  #news = new News();

  constructor() {
    super();
    const store = new LoginStore(storage("sessionStorage"), storage("localStorage"));
    this.#session = new Session(new AuthApi(SERVER), store, (view) => this.#onSession(view));
    this.push = new Push(this.#session, this.notifier);
  }

  /** Starts, and returns the function that ends everything. */
  start(): () => void {
    const abort = new AbortController();
    const { signal } = abort;
    this.startWorkspaceListeners(signal);
    this.notifier.start(signal);
    window.addEventListener(
      "storage",
      (event) => {
        this.#session.onStorage(event);
        this.notifier.onStorage(event);
      },
      { signal },
    );
    window.addEventListener("focus", () => void this.push.visit("focus"), { signal });
    window.addEventListener(
      "pageshow",
      (e) => {
        if (e.persisted) void this.push.visit("restore");
      },
      { signal },
    );
    this.#session.resume();
    this.#restoring = false;
    void this.push.visit("open");
    return () => {
      abort.abort();
      this.#session.cancel();
      this.connection.stop();
      this.clearWorkspace();
    };
  }

  logIn(keep: boolean): void {
    void this.#session.logIn(keep);
  }

  cancelLogin(): void {
    this.#session.cancel();
  }

  /** The person logs out. A login that ends in another way goes through `Session`. */
  logOut(): void {
    this.#session.logOut();
    directories.forget();
  }

  protected ticket(signal: AbortSignal) {
    return this.#session.ticket(signal);
  }

  protected read(path: string, init: RequestInit) {
    return this.#session.read(path, init);
  }

  protected unauthorized(): void {
    this.#session.end();
  }

  protected override demoted(): void {
    this.push.joined(false);
  }

  #onSession(view: SessionView): void {
    this.session = view;
    const id = view.kind === "logged_in" ? view.id : null;
    if (id === this.#loginId) return;
    this.#loginId = id;
    this.push.reset();
    if (id && !this.#restoring) void this.push.visit("login");
    this.connection.stop();
    this.clearWorkspace();
    this.#news = new News();
    if (id === null) return;
    this.openWorkspace();
    this.connection.start();
  }

  protected override linkChanged(becameLive: boolean, revoked: boolean): void {
    if (revoked) this.notifier.closeOwn();
    this.#tell();
    if (becameLive && this.operator) this.push.joined(true);
  }

  /** Tells a person who looks elsewhere what waits for them since the last look. */
  #tell(): void {
    // This state changes only while the connection is live, and has the agents from then on.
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

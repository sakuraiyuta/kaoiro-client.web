import { AuthApi } from "./auth/api";
import { Session, type SessionView } from "./auth/session";
import { LoginStore } from "./auth/store";
import { SERVER, SOCKET_URL, VERSION } from "./config";
import { Connection, type ConnectionView } from "./protocol/connection";
import { phoenixTransport } from "./protocol/phoenix";

const HIDDEN_LIMIT_MS = 60_000;

/** The one place where the login, the connection and the view meet. */
export class App {
  session = $state.raw<SessionView>({ kind: "logged_out", failure: null, ended: false });
  link = $state.raw<ConnectionView>({
    phase: "stopped",
    lobby: null,
    staleSince: null,
    capabilities: {},
  });

  #session: Session;
  #connection: Connection;
  #hiddenSince: number | null = null;
  #loginId: string | null = null;

  constructor() {
    const store = new LoginStore(storage("sessionStorage"), storage("localStorage"));
    this.#session = new Session(new AuthApi(SERVER), store, (view) => this.#onSession(view));
    this.#connection = new Connection({
      open: phoenixTransport(SOCKET_URL, VERSION),
      fetchTicket: (signal) => this.#session.ticket(signal),
      onChange: (view) => (this.link = view),
      onUnauthorized: () => this.#session.end(),
    });
  }

  /** Starts, and returns the function that ends everything. */
  start(): () => void {
    const abort = new AbortController();
    const { signal } = abort;
    window.addEventListener("storage", (event) => this.#session.onStorage(event), { signal });
    window.addEventListener("online", () => this.#connection.retryNow(), { signal });
    document.addEventListener("visibilitychange", () => this.#onVisibility(), { signal });
    this.#session.resume();
    return () => {
      abort.abort();
      this.#session.cancel();
      this.#connection.stop();
    };
  }

  /** Whether the server lets this person change things. It checks again in any case. */
  get operator(): boolean {
    return this.link.capabilities.action_marker === "v1";
  }

  logIn(keep: boolean): void {
    void this.#session.logIn(keep);
  }

  cancelLogin(): void {
    this.#session.cancel();
  }

  logOut(): void {
    this.#session.logOut();
  }

  retry(): void {
    this.#connection.retryNow();
  }

  #onSession(view: SessionView): void {
    this.session = view;
    const id = view.kind === "logged_in" ? view.id : null;
    if (id === this.#loginId) return;
    // Nothing of one login is shown to the next, also when another tab changed it.
    this.#loginId = id;
    this.#connection.stop();
    if (id !== null) this.#connection.start();
  }

  #onVisibility(): void {
    if (document.visibilityState === "hidden") {
      this.#hiddenSince = Date.now();
      return;
    }
    const hiddenFor = this.#hiddenSince === null ? 0 : Date.now() - this.#hiddenSince;
    this.#hiddenSince = null;
    if (hiddenFor >= HIDDEN_LIMIT_MS) this.#connection.replace();
    else this.#connection.retryNow();
  }
}

function storage(name: "sessionStorage" | "localStorage"): Storage | null {
  try {
    return window[name];
  } catch {
    return null;
  }
}

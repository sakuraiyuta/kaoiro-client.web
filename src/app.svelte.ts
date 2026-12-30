import { AuthApi } from "./auth/api";
import { LOGGED_OUT, Session, type SessionView } from "./auth/session";
import { LoginStore } from "./auth/store";
import { Changes } from "./changes.svelte";
import { SERVER, SOCKET_URL, VERSION } from "./config";
import { Launches } from "./launches.svelte";
import { Notifier } from "./notifier.svelte";
import { Push } from "./push.svelte";
import { Orders } from "./orders.svelte";
import { OwnCss } from "./own-css.svelte";
import { PersonaImages } from "./personas.svelte";
import { LaterQuestions } from "./questions.svelte";
import { channelTransport } from "./protocol/channel";
import { Connection, type Channel, type ConnectionView, type Outcome } from "./protocol/connection";
import type { Json } from "./protocol/types";
import { directories } from "./ui/launch";
import { News, noticeOf } from "./ui/news";
import { Router } from "./ui/router.svelte";
import { waitingOf } from "./ui/waiting";
import { Workspace } from "./workspace.svelte";

const HIDDEN_LIMIT_MS = 60_000;

/** The one place where the login, the connection and the view meet. */
export class App {
  session = $state.raw<SessionView>(LOGGED_OUT);
  link = $state.raw<ConnectionView>({
    phase: "stopped",
    lobby: null,
    staleSince: null,
    capabilities: {},
  });

  readonly router = new Router();
  readonly orders = new Orders(storage("localStorage"));
  readonly notifier = new Notifier(storage("localStorage"));
  readonly ownCss = new OwnCss(storage("localStorage"));
  /** Everything that belongs to one login and ends with it. */
  workspace = $state.raw<Workspace | null>(null);
  changes = $state.raw<Changes | null>(null);
  launches = $state.raw<Launches | null>(null);
  questions = $state.raw<LaterQuestions | null>(null);
  /** Counts the connections that went live; answers count for one only. */
  generation = $state(0);

  readonly push: Push;
  #session: Session;
  #restoring = true;
  #connection: Connection;
  #hiddenSince: number | null = null;
  #loginId: string | null = null;
  #news = new News();

  constructor() {
    const store = new LoginStore(storage("sessionStorage"), storage("localStorage"));
    this.#session = new Session(new AuthApi(SERVER), store, (view) => this.#onSession(view));
    this.push = new Push(this.#session, this.notifier);
    this.#connection = new Connection({
      onDemotion: () => this.push.joined(false),
      open: channelTransport(SOCKET_URL, VERSION),
      fetchTicket: (signal) => this.#session.ticket(signal),
      onChange: (view) => this.#onLink(view),
      onUnauthorized: () => this.#session.end(),
    });
  }

  /** Starts, and returns the function that ends everything. */
  start(): () => void {
    const abort = new AbortController();
    const { signal } = abort;
    this.router.start(signal, storage("sessionStorage"));
    this.notifier.start(signal);
    window.addEventListener("storage", (event) => this.#onStorage(event), { signal });
    window.addEventListener("online", () => this.#connection.retryNow(), { signal });
    document.addEventListener("visibilitychange", () => this.#onVisibility(), { signal });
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
      this.#connection.stop();
      this.workspace?.end();
      this.#endChanges();
    };
  }

  /** Whether the server lets this person change things. It checks again in any case. */
  get operator(): boolean {
    return this.link.capabilities.action_marker === "v1";
  }

  readPersona(id: string, signal: AbortSignal): Promise<Response | null | "missing"> {
    if (!this.operator) return Promise.resolve(null);
    if (!/^[A-Za-z0-9._-]{1,256}$/.test(id) || id === "." || id === "..") {
      return Promise.resolve("missing");
    }
    return this.#session.read(`/api/personas/${id}`, {
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    });
  }

  request(event: string, payload: Json): Promise<Outcome> {
    return this.#connection.request(event, payload);
  }

  /** A request that changes something; see `Connection.change`. */
  change(event: string, payload: Json): Promise<Outcome> {
    return this.#connection.change(event, payload);
  }

  /** For requests that must not move to a new connection; null while none is live. */
  channel(): Channel | null {
    return this.#connection.channel();
  }

  /** Reads everything again on a new connection. */
  reconnect(): void {
    this.#connection.replace();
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

  retry(): void {
    this.#connection.retryNow();
  }

  #onSession(view: SessionView): void {
    this.session = view;
    const id = view.kind === "logged_in" ? view.id : null;
    if (id === this.#loginId) return;
    // Nothing of one login is shown to the next, also when another tab changed it.
    this.#loginId = id;
    this.push.reset();
    if (id && !this.#restoring) void this.push.visit("login");
    this.#connection.stop();
    this.workspace?.end();
    this.workspace = null;
    this.#endChanges();
    this.#news = new News();
    if (id === null) return;
    const images = new PersonaImages((path, init) => this.#session.get(path, init));
    this.workspace = new Workspace(
      images,
      (event, payload) => this.request(event, payload),
      () => this.link,
      (event, payload) => this.change(event, payload),
      () => this.#connection.channel(),
    );
    this.#renewChanges();
    this.#connection.start();
  }

  #onLink(view: ConnectionView): void {
    const becameLive = view.phase === "live" && this.link.phase !== "live";
    // The connection forgets the state of a role that was taken back. The notes hold texts
    // of that role, and an answer that is still on its way must not bring them back.
    const revoked = this.link.lobby !== null && view.lobby === null;
    this.link = view;
    if (revoked && this.changes !== null) this.#renewChanges();
    if (revoked) this.workspace?.revoke();
    this.changes?.observe();
    this.questions?.observe();
    this.workspace?.observe();
    this.launches?.observe();
    // Also at the end of the login.
    if (revoked) this.notifier.closeOwn();
    this.#tell();
    if (becameLive) {
      if (this.operator) this.push.joined(true);
      this.generation += 1;
      void this.workspace?.images.refresh();
    }
  }

  /** Tells a person who looks elsewhere what waits for them since the last look. */
  #tell(): void {
    // This state changes only while the connection is live, and has the agents from then on.
    const { lobby } = this.link;
    if (lobby === null || !this.operator || this.workspace === null) return;
    if (lobby.markersIncomplete || !lobby.historyReceived) return;
    const waiting = waitingOf(lobby, this.workspace.seenErrors);
    const [first] = this.#news.look(lobby, waiting);
    if (waiting.length === 0) this.notifier.closeOwn();
    if (first === undefined || document.hasFocus()) return;
    this.notifier.tell(noticeOf(lobby, first, waiting.length, this.push.active));
  }

  #renewChanges(): void {
    this.#endChanges();
    const change = (event: string, payload: Json) => this.change(event, payload);
    this.changes = new Changes(change, () => this.link);
    this.launches = new Launches(change, () => this.link);
    this.questions = new LaterQuestions({
      link: () => this.link,
      channel: () => this.#connection.channel(),
      reconnect: () => this.#connection.replace(),
      revoke: () => this.#connection.revoke(),
    });
  }

  #endChanges(): void {
    this.changes?.end();
    this.changes = null;
    this.launches?.end();
    this.launches = null;
    this.questions?.end();
    this.questions = null;
  }

  #onStorage(event: StorageEvent): void {
    this.#session.onStorage(event);
    this.orders.read();
    this.notifier.onStorage(event);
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

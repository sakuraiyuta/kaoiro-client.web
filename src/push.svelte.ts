import { digestOf, type PushRequest, type PushReply } from "./auth/enrollment";
import { deletePush, pushBody, pushKey, putPush, type PushSettings } from "./auth/push";
import type { Session } from "./auth/session";
import type { StoredLogin } from "./auth/store";
import { SERVER as server } from "./config";
import { i18n } from "./i18n/index.svelte";
import { within, type Notifier } from "./notifier.svelte";

type Stop = Extract<PushRequest, { type: "stop" }>;
type State = Extract<PushReply, { kind: "state" }>;
type Failure =
  | Exclude<Awaited<ReturnType<typeof putPush>>["kind"], "registered">
  | "unavailable"
  | "again"
  | "failed";

/** One page's view of the worker record. Only a fresh open, sign-in or press can start. */
export class Push {
  state = $state.raw<State>();
  failure = $state<Failure>();
  busy = $state(false);
  warning = $state(false);
  ready = $state(false);
  #session: Session;
  #notifier: Notifier;
  #operator = $state(false);
  #pending?: State;
  #attempt = 0;
  #stops = new Set<Stop>();
  #retry = false;

  constructor(session: Session, notifier: Notifier) {
    this.#session = session;
    this.#notifier = notifier;
    notifier.onLoss = () => void this.stop("owner");
    session.onStop = (mode) => void this.stop(mode);
    session.onRefresh = () => void this.update();
  }

  get active() {
    return this.state?.matches && (this.state.expiresAt ?? 0) > Date.now();
  }

  get eligible() {
    return (
      this.#operator && this.#session.saved && (this.#session.login?.expiresAt ?? 0) > Date.now()
    );
  }

  reset() {
    this.#operator = this.ready = this.busy = false;
    this.#pending = this.state = this.failure = undefined;
    this.#attempt++;
  }

  joined(operator: boolean) {
    this.#operator = operator;
    if (!operator) void this.stop("owner");
    else this.#resume();
  }

  #resume() {
    if (!this.#operator || !this.#pending) return;
    const state = this.#pending;
    this.#pending = undefined;
    if (state.choices) void this.#register(state, "start");
  }

  async visit(reason: "open" | "login" | "focus" | "restore" | "dialog") {
    const attempt = this.#attempt;
    if (reason === "focus") {
      for (const stop of [...this.#stops]) await this.#request(stop);
      if (attempt !== this.#attempt) return;
    }
    const login = this.#session.login;
    const user = login?.user ?? "";
    const open = reason === "open" || reason === "dialog";
    const signIn = reason === "login" || (reason === "focus" && this.#retry);
    const kept = this.#session.kept(user);
    const reply = await this.#request(
      { type: "check", server, user, kept, reason: open ? "open" : "visit" },
      login,
      signIn,
    );
    if (attempt !== this.#attempt) return;
    this.state = reply?.kind === "state" ? reply : undefined;
    if (this.state?.lost) this.failure = "again";
    if (reason === "open" || reason === "login") {
      this.#pending = this.state;
      this.#resume();
    }
  }

  async stop(mode: Stop["mode"]) {
    const login = this.#session.login;
    if (!login) return;
    this.#attempt++;
    this.#pending = undefined;
    this.busy = false;
    const { user } = login;
    const reply = await this.#request({ type: "stop", server, user, mode }, login);
    if (reply && reply.kind !== "failed" && this.#session.login?.id === login.id)
      await this.#read();
  }

  // R8. Retry the stop without its bearer, or check whoever is now signed in.
  async #request(message: PushRequest, login?: StoredLogin | null, signIn = false) {
    const reply = await this.#notifier.ask(message);
    if (!reply) return;
    let digest = "digest" in reply ? reply.digest : undefined;
    if (message.type === "stop" || signIn) {
      const failed = reply.kind === "failed";
      if (signIn && (failed || login?.id === this.#session.login?.id)) this.#retry = failed;
      if (message.type === "stop") {
        if (failed) this.#stops.add(message);
        else this.#stops.delete(message);
      }
      this.warning = this.#retry || this.#stops.size > 0;
      if (failed) {
        const registration = await this.#notifier.registration();
        const sub = await registration?.pushManager?.getSubscription().catch(() => null);
        if (sub) {
          digest = await digestOf(sub.endpoint).catch(() => undefined);
          void sub.unsubscribe().catch(() => false);
        }
      }
    }
    if (digest && login && login.expiresAt > Date.now())
      void deletePush(server, login.token, digest).then((r) => this.#refused(login, r.kind));
    return reply;
  }

  #refused(login: StoredLogin, kind: string) {
    if (login !== this.#session.login) return;
    if (kind === "unauthorized") this.#session.end();
    if (kind === "forbidden") this.joined(false);
  }

  async #read() {
    const login = this.#session.login;
    if (!login) return;
    const reply = await this.#notifier.ask({ server, user: login.user, type: "state" });
    if (this.#session.login?.id !== login.id) return;
    return (this.state = reply?.kind === "state" ? reply : undefined);
  }

  async #key(login: StoredLogin) {
    const result = await pushKey(server, login.token);
    if (result.kind === "key" && login.id === this.#session.login?.id) return result.key;
    if (login !== this.#session.login || result.kind === "key") return;
    this.failure = result.kind;
    this.#refused(login, result.kind);
  }

  async prepare() {
    this.ready = false;
    const login = this.#session.login;
    if (!login || !this.eligible) return;
    if (!(await this.#notifier.prepare())) return (this.failure = "unavailable");
    if (login !== this.#session.login) return;
    if (!this.state) await this.visit("dialog");
    if (!this.state) return (this.failure = "unavailable");
    if (login === this.#session.login && (await this.#key(login))) this.ready = true;
  }

  async on(choices?: PushSettings) {
    if (this.ready && this.state) await this.#register(this.state, "on", choices);
  }

  async update(choices?: PushSettings) {
    if (!this.eligible || this.busy) return;
    const state = await this.#read();
    if (!state?.choices || !this.eligible) return;
    if (choices) {
      const { generation } = state;
      const user = this.#session.login!.user;
      const manager = (await this.#notifier.registration())?.pushManager;
      const sub = await manager?.getSubscription().catch(() => null);
      const body = pushBody(sub?.endpoint ?? "", choices);
      if (typeof body !== "string") return (this.failure = body.kind);
      if (!this.eligible || state !== this.state) return;
      const request = { server, user, generation, choices };
      const saved = await this.#notifier.ask({ type: "choices", ...request });
      if (saved?.kind !== "saved") return (this.failure = "uncertain");
      if (state !== this.state) return;
      this.state = { ...state, choices };
    }
    if (state.matches) await this.#register(state, "update", choices);
  }

  async #register(state: State, mode: "start" | "on" | "update", edits?: PushSettings) {
    const first = this.#session.login;
    if (!first || !this.eligible || this.busy || this.warning) return;
    const attempt = ++this.#attempt;
    const { generation } = state;
    const { user } = first;
    const current = () => attempt === this.#attempt && this.eligible && !this.warning;
    const base = edits ?? state.choices ?? { turn_ends: true, excluded: [] };
    const choices = { ...base, language: i18n.locale };
    this.busy = true;
    this.failure = undefined;
    try {
      if (mode === "on") {
        const permission =
          Notification.permission === "default"
            ? await Notification.requestPermission()
            : Notification.permission;
        if (!current() || permission !== "granted") return;
        const reply = await this.#request(
          { type: "check", server, user, kept: true, reason: "on", generation },
          first,
        );
        if (!current()) return;
        if (reply?.kind !== "state" || reply.generation !== generation) {
          this.failure = "again";
          await this.#read();
          return;
        }
      }
      const manager = (await this.#notifier.registration())?.pushManager;
      if (!current()) return;
      if (!manager) return (this.failure = "unavailable");
      if (Notification.permission !== "granted") return await this.stop("owner");
      for (const retry of [false, true]) {
        if (!current()) return;
        const key = await this.#key(this.#session.login!);
        if (!key || !current()) return;
        let sub = await manager.getSubscription();
        if (!sub && mode !== "update" && current()) {
          const job = manager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
          const result = await within(
            job.catch((e) => (e?.name === "NotAllowedError" ? ("gesture" as const) : null)),
            30000,
          );
          if (!current()) return;
          if (result === "gesture") {
            this.failure = "again";
            return await this.stop("off");
          }
          if (!result) return (this.failure = "failed");
          sub = result;
        }
        if (!sub || !current()) return;
        const digest = await digestOf(sub.endpoint);
        if (!current()) return;
        const fresh = await this.#session.refreshForPush(retry);
        if (!current()) return;
        if (!fresh) return (this.failure = "unavailable");
        const latest = await this.#read();
        if (!current() || latest?.generation !== generation) return;
        if (mode === "update" && !latest.matches) return;
        const login = this.#session.login!;
        const result = await putPush(server, login, key, sub, choices);
        this.#refused(login, result.kind);
        if (!current() || login !== this.#session.login) return;
        if (result.kind === "refresh_required" && !retry) continue;
        if (result.kind === "mismatch") {
          this.failure = "again";
          return await this.stop("owner");
        }
        if (result.kind !== "registered") {
          this.failure = result.kind;
          return;
        }
        const { waitToken, expiresAt } = result;
        const binding = { generation, choices, digest, waitToken, expiresAt };
        const saved = await this.#notifier.ask({ type: "save", server, user, ...binding });
        if (!current()) return;
        if (saved?.kind !== "saved") this.failure = "uncertain";
        else this.state = { kind: "state", choices, generation, matches: true, expiresAt };
        return;
      }
    } catch {
      if (current()) this.failure = "failed";
    } finally {
      if (attempt === this.#attempt) this.busy = false;
    }
  }
}

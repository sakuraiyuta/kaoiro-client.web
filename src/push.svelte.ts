import { digestOf, type PushRequest, type PushReply } from "./auth/enrollment";
import { deletePush, pushBody, pushKey, putPush, type PushSettings } from "./auth/push";
import type { StoredLogin } from "./auth/store";
import { SERVER as server } from "./config";
import { i18n } from "./i18n/index.svelte";
import { within, type Notifier } from "./notifier.svelte";

type Stop = Extract<PushRequest, { type: "stop" }>;
type State = Extract<PushReply, { kind: "state" }>;
type PushLogin = Pick<StoredLogin, "id" | "user" | "expiresAt"> &
  Partial<Pick<StoredLogin, "token" | "receivedAt">>;
interface PushSession {
  readonly login: PushLogin | null;
  readonly saved: boolean;
  readonly narrowStops?: boolean;
  kept(user?: string): boolean;
  end(): void;
  refreshForPush(force: boolean): Promise<boolean>;
  onStop?: (mode: "all" | "owner") => void;
  onRefresh?: () => void;
  beforeAutomatic?: (digest: string) => Promise<"proceed" | "clear" | "defer">;
  afterOn?: () => Promise<void>;
  status?: (digest: string) => Promise<number | null | undefined>;
}
type Failure =
  | Exclude<Awaited<ReturnType<typeof putPush>>["kind"], "registered">
  | "unavailable"
  | "again"
  | "prepare"
  | "failed";

/** One page's view of the worker record. Only a fresh open, sign-in or press can start. */
export class Push {
  state = $state.raw<State>();
  failure = $state<Failure>();
  busy = $state(false);
  starting = $state(false);
  warning = $state(false);
  dashboardWarning = $state(false);
  ready = $state(false);
  #session: PushSession;
  #notifier: Notifier;
  #operator = $state(false);
  #pending?: State;
  #attempt = 0;
  #stops = new Set<Stop>();
  #retry = false;
  #retryOpen = false;
  #later?: PushSettings | true;

  constructor(session: PushSession, notifier: Notifier) {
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
    this.#operator = this.ready = this.starting = this.busy = this.#retryOpen = false;
    this.dashboardWarning = false;
    this.#later = undefined;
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

  async visit(reason: "open" | "login" | "focus" | "restore" | "dialog", retry = true) {
    const attempt = this.#attempt;
    if (reason === "focus" && retry) {
      await this.retryStops();
      if (attempt !== this.#attempt) return;
    }
    const login = this.#session.login;
    const user = login?.user ?? "";
    const open =
      reason === "open" || reason === "dialog" || (reason === "focus" && this.#retryOpen);
    const signIn = reason === "login" || (reason === "focus" && this.#retry);
    const kept = this.#session.kept(user);
    const reply = await this.#request(
      { type: "check", server, user, kept, reason: open ? "open" : "visit" },
      login,
      signIn,
    );
    if (attempt !== this.#attempt) return;
    if (open) this.#retryOpen = reply?.kind === "failed";
    this.#observe(reply);
    if (reason === "open" || reason === "login") {
      this.#pending = this.state;
      this.#resume();
    }
  }

  async retryStops() {
    for (const stop of [...this.#stops]) {
      if (this.#session.narrowStops) {
        this.#stops.delete(stop);
        await this.#request(
          { ...stop, mode: stop.mode === "all" ? "owner" : stop.mode },
          null,
          false,
          true,
        );
      } else await this.#request(stop);
    }
  }

  async stop(mode: Stop["mode"]) {
    const login = this.#session.login;
    if (!login) return;
    if (mode === "off" && this.failure !== "again") this.failure = undefined;
    this.#attempt++;
    this.#pending = this.#later = undefined;
    this.starting = this.busy = false;
    const { user } = login;
    const erase = user === "~" && mode === "all" ? { erase: true } : {};
    const reply = await this.#request({ type: "stop", server, user, mode, ...erase }, login);
    if (reply && reply.kind !== "failed" && this.#session.login?.id === login.id)
      await this.#read();
  }

  // R8. Retry the stop without its bearer, or check whoever is now signed in.
  async #request(message: PushRequest, login?: PushLogin | null, signIn = false, retry = false) {
    const reply = await this.#notifier.ask(message);
    let digest = reply && "digest" in reply ? reply.digest : undefined;
    if (message.type === "stop" || signIn) {
      const failed = reply?.kind === "failed";
      if (signIn && (failed || login?.id === this.#session.login?.id)) this.#retry = failed;
      if (message.type === "stop") {
        if (failed) this.#stops.add(message);
        else this.#stops.delete(message);
      }
      this.warning = this.#retry || this.#stops.size > 0;
      if (failed && !retry) {
        const registration = await this.#notifier.registration();
        const sub = await registration?.pushManager?.getSubscription().catch(() => null);
        if (sub) {
          digest = await digestOf(sub.endpoint).catch(() => undefined);
          void sub.unsubscribe().catch(() => false);
        }
      }
    }
    if (digest && login && login.expiresAt > Date.now())
      void deletePush(server, login.token ?? "", digest).then((r) => this.#refused(login, r.kind));
    return reply;
  }

  #refused(login: PushLogin, kind: string) {
    if (login !== this.#session.login) return;
    if (kind === "unauthorized") this.#session.end();
    if (kind === "forbidden") this.joined(false);
  }

  #observe(reply: PushReply | undefined) {
    this.state = reply?.kind === "state" ? reply : undefined;
    if (this.state?.lost) this.failure = "again";
    else if (this.failure === "again" && this.active) this.failure = undefined;
    return this.state;
  }

  async #read() {
    const login = this.#session.login;
    if (!login) return;
    const reply = await this.#notifier.ask({ server, user: login.user, type: "state" });
    if (this.#session.login?.id !== login.id) return;
    return this.#observe(reply);
  }

  async #key(login: PushLogin) {
    const result = await pushKey(server, login.token ?? "");
    if (result.kind === "key" && login.id === this.#session.login?.id) return result.key;
    if (login !== this.#session.login || result.kind === "key") return;
    this.failure = result.kind;
    this.#refused(login, result.kind);
  }

  async prepare() {
    this.ready = false;
    const login = this.#session.login;
    if (!login || !this.eligible) return;
    const worker = await this.#notifier.prepare();
    if (login !== this.#session.login) return;
    if (worker && !this.state) await this.visit("dialog");
    if (login !== this.#session.login) return;
    if (!worker || !this.state) return (this.failure = "prepare");
    if ((await this.#key(login)) && login.id === this.#session.login?.id) {
      if (this.failure === "prepare" || this.failure === "unavailable") this.failure = undefined;
      this.ready = true;
    }
  }

  async on(choices?: PushSettings) {
    if (this.ready && this.state) await this.#register(this.state, "on", choices);
  }

  async update(choices?: PushSettings) {
    if (this.busy) {
      // A language change uses the latest edits, even if the earlier PUT is still running.
      this.#later = choices ?? this.#later ?? true;
      return;
    }
    await this.#register(undefined, "update", choices);
  }

  async sync() {
    const login = this.#session.login;
    if (!login || !this.#session.status || !this.eligible) return;
    const attempt = this.#attempt;
    const state = await this.#read();
    if (!state?.matches || !state.choices || attempt !== this.#attempt) return;
    const sub = await (
      await this.#notifier.registration()
    )?.pushManager
      .getSubscription()
      .catch(() => null);
    if (!sub || attempt !== this.#attempt) return;
    const digest = await digestOf(sub.endpoint).catch(() => undefined);
    if (!digest || attempt !== this.#attempt) return;
    const expiresAt = await this.#session.status(digest);
    if (attempt !== this.#attempt || login !== this.#session.login) return;
    if (expiresAt === undefined) return;
    if (expiresAt === null) {
      if (login.user === "~") await this.stop("off");
      else await this.#register(state, "start");
      return;
    }
    const { generation, choices } = state;
    const saved = await this.#notifier.ask({
      type: "save",
      server,
      user: login.user,
      generation,
      choices,
      digest,
      waitToken: digest,
      expiresAt,
    });
    if (attempt === this.#attempt && saved?.kind === "saved") this.state = { ...state, expiresAt };
  }

  async #edit(state: State, user: string, choices: PushSettings, current: () => boolean) {
    const { generation } = state;
    const manager = (await this.#notifier.registration())?.pushManager;
    const sub = await manager?.getSubscription().catch(() => null);
    const body = pushBody(sub?.endpoint ?? "", choices);
    if (typeof body !== "string") return body.kind;
    if (!current() || generation !== this.state?.generation) return "uncertain";
    const saved = await this.#notifier.ask({ type: "choices", server, user, generation, choices });
    if (!current() || saved?.kind !== "saved" || generation !== this.state?.generation)
      return "uncertain";
    this.state = { ...this.state, choices };
  }

  async #register(state: State | undefined, mode: "start" | "on" | "update", edits?: PushSettings) {
    const first = this.#session.login;
    if (!first || !this.eligible || this.busy || this.warning) return;
    const attempt = ++this.#attempt;
    const { user } = first;
    const current = () => attempt === this.#attempt && this.eligible && !this.warning;
    this.busy = true;
    this.starting = mode === "on";
    try {
      if (mode === "update") {
        const latest = await this.#read();
        if (!current()) return;
        if (!latest?.choices || (state && state.generation !== latest.generation)) {
          if (edits || state?.choices || (this.#later && this.#later !== true))
            this.failure ??= "uncertain";
          return;
        }
        state = latest;
        if (edits) {
          const failure = await this.#edit(state, user, edits, current);
          if (!current()) return;
          if (failure) return (this.failure = failure);
        }
        if (!state.matches) return;
      }
      if (!state) return;
      const { generation } = state;
      const base = edits ?? state.choices ?? { turn_ends: true, excluded: [] };
      const choices = { ...base, language: i18n.locale };
      this.failure = undefined;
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
      if (!manager) return (this.failure = "failed");
      if (Notification.permission !== "granted") return await this.stop("owner");
      for (const retry of [false, true]) {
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
        if (!fresh) return (this.failure = "failed");
        const latest = await this.#read();
        if (!current() || latest?.generation !== generation) return;
        if (mode === "update" && !latest.matches) return;
        if (mode !== "on" && this.#session.beforeAutomatic) {
          const decision = await this.#session.beforeAutomatic(digest);
          if (!current()) return;
          if (decision === "clear") return await this.stop("off");
          if (decision === "defer") return;
        }
        const login = this.#session.login!;
        const result = await putPush(
          server,
          { token: login.token ?? "", receivedAt: login.receivedAt ?? 0 },
          key,
          sub,
          choices,
        );
        this.#refused(login, result.kind);
        if (!current() || login.id !== this.#session.login?.id) return;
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
        else {
          this.state = { kind: "state", choices, generation, matches: true, expiresAt };
          if (mode === "on") {
            this.dashboardWarning = false;
            try {
              await this.#session.afterOn?.();
            } catch {
              if (current()) this.dashboardWarning = true;
            }
          }
        }
        return;
      }
    } catch {
      if (current()) this.failure = "failed";
    } finally {
      if (attempt === this.#attempt) {
        this.starting = this.busy = false;
        const later = this.#later;
        this.#later = undefined;
        if (later && state) {
          if (!current()) this.failure ??= "uncertain";
          else await this.#register(state, "update", later === true ? edits : later);
        }
      }
    }
  }
}

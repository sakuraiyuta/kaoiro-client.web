import type { PushReply, PushRequest } from "./auth/enrollment";
import { Sound } from "./sound.svelte";
import type { Notice } from "./ui/news";

const KEY = "kaoiro-client-ng.notifications";
export const items = ["permission", "question", "later", "mark", "error", "own", "peer"] as const;
export const columns = ["notice", "sound"] as const;
type Item = (typeof items)[number];
type Column = (typeof columns)[number];
const itemKey = (item: Item, column: Column) => `${KEY}.${item}.${column}`;
const READY_MS = 10_000;

export type SwitchState = "unavailable" | "blocked" | "off" | "preparing" | "failed" | "on";

/**
 * The switch for the notifications of the browser, and what this page asks the service worker
 * for. See docs/specs/notifications.md.
 */
export class Notifier {
  readonly insecure = window.isSecureContext === false;
  readonly sound: Sound;
  #choices = $state<Record<string, boolean>>({});
  #storage: Storage | null;
  /** What was chosen in this browser, as far as this page knows. */
  #chosen = $state(false);
  /** Null if this browser cannot do it. */
  #permission = $state<NotificationPermission | null>(null);
  #setup = $state<"idle" | "running" | "failed">("idle");
  #worker = $state.raw<ServiceWorkerRegistration | null>(null);
  #attempt = 0;
  #updated?: Promise<unknown>;
  onLoss?: () => void;
  /** Whether this page asked for a notification that it did not ask to close yet. */
  #waiting = false;
  #completion = false;

  constructor(
    storage: Storage | null,
    private readonly scope = "/",
  ) {
    this.#storage = storage;
    this.sound = new Sound(storage, this.insecure);
    this.#readItems(null);
  }

  enabled(item: Item, column: Column): boolean {
    return this.#choices[itemKey(item, column)] ?? item !== "peer";
  }

  choose(item: Item, column: Column, value: boolean) {
    const key = itemKey(item, column);
    this.#choices[key] = value;
    try {
      this.#storage?.setItem(key, value ? "on" : "off");
    } catch {
      // This page keeps the choice until reload.
    }
  }

  #readItems(changed: string | null) {
    for (const item of items)
      for (const column of columns) {
        if (this.insecure && column === "notice") continue;
        const key = itemKey(item, column);
        if (changed !== null && changed !== key) continue;
        try {
          const value = this.#storage?.getItem(key);
          if (value === "on" || value === "off") {
            this.#choices[key] = value === "on";
            continue;
          }
        } catch {
          // Use the same default as for a missing value.
        }
        delete this.#choices[key];
      }
  }

  /** The Home Screen advice also applies to an iPad reporting itself as a Mac. */
  get unavailable() {
    const { userAgent, maxTouchPoints } = navigator;
    return /iPhone|iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
      ? "homeScreen"
      : "unavailable";
  }

  get state(): SwitchState {
    if (this.#permission === null) return "unavailable";
    if (this.#permission === "denied") return "blocked";
    if (this.#setup === "running") return "preparing";
    if (this.#setup === "failed") return "failed";
    return this.#chosen && this.#permission === "granted" && this.#worker?.active ? "on" : "off";
  }

  start(signal: AbortSignal): void {
    this.#look();
    if (this.#permission === null) return;
    const again = () => {
      this.#look();
      this.#resume();
    };
    const onfocus = () => {
      again();
      this.#close(true);
    };
    window.addEventListener("focus", onfocus, { signal });
    // Not every browser tells when the person changes the permission in its settings.
    void navigator.permissions?.query({ name: "notifications" }).then(
      (status) => {
        status.addEventListener("change", again, { signal });
        // It could change before this was heard.
        if (!signal.aborted) again();
      },
      () => {},
    );
    this.#read();
    // One that is left from an earlier choice still has to close what it showed.
    void this.registration().then((found) => {
      if (found) this.#use(found);
    });
  }

  /** Another tab may have changed the choice. */
  onStorage(event: StorageEvent): void {
    const { key } = event;
    this.sound.onStorage(event);
    this.#readItems(key);
    if (this.#permission !== null && (key === KEY || key === null)) this.#read();
  }

  #read(): void {
    let chosen = false;
    try {
      chosen = this.#storage?.getItem(KEY) === "on";
    } catch {
      // Unreadable means that nothing was chosen.
    }
    this.#chosen = chosen;
    if (!chosen) {
      this.#end();
      this.closeOwn();
    } else this.#resume();
  }

  /** Turned off, here or in another tab: also what this page began before that is over. */
  #end(): void {
    this.#attempt += 1;
    this.#setup = "idle";
  }

  /** Sets up what was chosen before, once the browser allows it. */
  #resume(): void {
    const isWaiting = this.#chosen && this.#setup === "idle" && !this.#worker?.active;
    if (isWaiting && this.#permission === "granted") void this.#setUp();
  }

  async press(): Promise<void> {
    this.#look();
    if (this.state === "on") {
      this.#end();
      this.#choose(false);
      this.#close(true);
      return;
    }
    if (this.state !== "off" && this.state !== "failed") return;
    const attempt = this.#attempt;
    // Only this asks the person.
    if (this.#permission === "default") await Notification.requestPermission();
    this.#look();
    if (attempt !== this.#attempt || this.#permission !== "granted") return;
    if (await this.#setUp()) this.#choose(true);
  }

  /** With a sound if it can play: of an agent that is stopped, or of something else. */
  tell(notice: Notice, stopped = false, { completion = false, audible = true } = {}): void {
    this.#look();
    if (this.state !== "on") return;
    if (completion) this.#completion = true;
    else this.#waiting = true;
    const message = { type: completion ? "completion" : "show", ...notice };
    this.#worker!.active!.postMessage(message, audible ? this.sound.ask(stopped, completion) : []);
  }

  closeWaiting(): void {
    if (!this.#waiting) return;
    this.#waiting = false;
    this.sound.drop(true);
    this.#worker?.active?.postMessage({ type: "close", all: false, waiting: true });
  }

  /** Closes the notification that this page asked for. */
  closeOwn(): void {
    if (this.insecure || this.#waiting || this.#completion) this.#close(false);
  }

  closeAll(): void {
    this.#close(true);
  }

  #close(all: boolean): void {
    this.#waiting = this.#completion = false;
    this.sound.drop();
    this.#worker?.active?.postMessage({ type: "close", all });
  }

  /** At a page that has the focus already, nothing else closes what was shown before. */
  #use(worker: ServiceWorkerRegistration): void {
    this.#worker = worker;
    if (document.hasFocus()) this.#close(true);
  }

  #look(): void {
    const isThere = !this.insecure && "Notification" in window && "serviceWorker" in navigator;
    const previous = this.#permission;
    this.#permission = isThere ? Notification.permission : null;
    if (previous !== "granted" || this.#permission === previous) return;
    this.sound.drop();
    this.onLoss?.();
  }

  #choose(chosen: boolean): void {
    this.#chosen = chosen;
    try {
      this.#storage?.setItem(KEY, chosen ? "on" : "off");
    } catch {
      // The choice lasts for this page.
    }
  }

  async prepare() {
    const worker = await within(activeWorker(this.scope), READY_MS);
    if (worker) this.#use(worker);
    return worker;
  }

  async registration() {
    try {
      const found = await navigator.serviceWorker?.getRegistration(this.scope);
      return matchesScope(found, this.scope) ? found : undefined;
    } catch {
      return undefined;
    }
  }

  async ask(message: PushRequest): Promise<PushReply | undefined> {
    const registration = await this.registration();
    if (!registration) return;
    this.#updated ??= within(update(registration), 2000);
    if (message.type === "check") await this.#updated;
    const failed = { kind: "failed" } as const;
    const send = async (repeat: boolean): Promise<PushReply> => {
      const worker = registration.active;
      if (!worker) return failed;
      const { port1, port2 } = new MessageChannel();
      const replaced = () => worker !== registration.active;
      let changed = () => {};
      let poll: ReturnType<typeof setInterval> | undefined;
      const reply = new Promise<PushReply>((resolve) => {
        port1.onmessage = (event) => resolve(event.data);
        changed = () => {
          if (replaced()) resolve(failed);
          // Chrome can report redundant just before it updates registration.active.
          else if (worker.state === "redundant") poll ??= setInterval(changed, 50);
        };
        if (repeat) worker.addEventListener("statechange", changed);
        worker.postMessage(message, [port2]);
      });
      const answer = await within(reply, 5000);
      clearInterval(poll);
      if (repeat) worker.removeEventListener("statechange", changed);
      port1.close();
      if (repeat && (answer === null || answer === failed) && replaced()) return send(false);
      return answer ?? failed;
    };
    return send(message.type === "stop");
  }

  /** Whether the service worker is active in time, and nothing else was chosen meanwhile. */
  async #setUp(): Promise<boolean> {
    const attempt = (this.#attempt += 1);
    this.#setup = "running";
    const worker = await within(activeWorker(this.scope), READY_MS);
    if (attempt !== this.#attempt) return false;
    this.#look();
    this.#setup = worker === null ? "failed" : "idle";
    if (worker !== null) this.#use(worker);
    return worker !== null;
  }
}

async function activeWorker(scope: string): Promise<ServiceWorkerRegistration | null> {
  const candidate = await navigator.serviceWorker.getRegistration(scope);
  const found = matchesScope(candidate, scope) ? candidate : undefined;
  if (found?.active) return found;
  if (found?.installing || found?.waiting) return activated(found);
  const registration = await navigator.serviceWorker.register(`${scope}notifications.js`);
  if (registration.active) return registration;
  return activated(registration);
}

function matchesScope(found: ServiceWorkerRegistration | undefined, scope: string) {
  return scope === "/" || found?.scope === new URL(scope, location.origin).href;
}

async function update(registration: ServiceWorkerRegistration) {
  await registration.update();
  return activated(registration);
}

function activated(
  registration: ServiceWorkerRegistration,
): Promise<ServiceWorkerRegistration | null> {
  const next = registration.installing ?? registration.waiting;
  return new Promise((resolve) => {
    const settle = () => {
      if (next?.state === "activated") resolve(registration);
      if (next == null || next.state === "redundant") resolve(null);
    };
    next?.addEventListener("statechange", settle);
    settle();
  });
}

export async function within<T>(job: Promise<T>, ms: number) {
  let timer;
  const late = new Promise<null>((resolve) => (timer = setTimeout(resolve, ms, null)));
  const result = await Promise.race([job.catch(() => null), late]);
  clearTimeout(timer);
  return result;
}

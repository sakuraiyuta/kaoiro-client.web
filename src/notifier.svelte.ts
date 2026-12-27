import type { Notice } from "./ui/news";

const KEY = "kaoiro-client-ng.notifications";
const WORKER = "/notifications.js";
const READY_MS = 10_000;

export type SwitchState = "unavailable" | "blocked" | "off" | "preparing" | "failed" | "on";

/**
 * The switch for the notifications of the browser, and what this page asks the service worker
 * for. See docs/specs/notifications.md.
 */
export class Notifier {
  #storage: Storage | null;
  /** What was chosen in this browser, as far as this page knows. */
  #chosen = $state(false);
  /** Null if this browser cannot do it. */
  #permission = $state<NotificationPermission | null>(null);
  #setup = $state<"idle" | "running" | "failed">("idle");
  #worker = $state.raw<ServiceWorkerRegistration | null>(null);
  #attempt = 0;
  /** Whether this page asked for a notification that it did not ask to close yet. */
  #hasTold = false;

  constructor(storage: Storage | null) {
    this.#storage = storage;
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
    void navigator.serviceWorker.getRegistration().then(
      (found) => {
        if (found !== undefined) this.#use(found);
      },
      () => {},
    );
  }

  /** Another tab may have changed the choice. */
  onStorage({ key }: StorageEvent): void {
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

  tell(notice: Notice): void {
    this.#look();
    if (this.state !== "on") return;
    this.#hasTold = true;
    this.#worker!.active!.postMessage({ type: "show", ...notice });
  }

  /** Closes the notification that this page asked for. */
  closeOwn(): void {
    if (this.#hasTold) this.#close(false);
  }

  #close(all: boolean): void {
    this.#hasTold = false;
    this.#worker?.active?.postMessage({ type: "close", all });
  }

  /** At a page that has the focus already, nothing else closes what was shown before. */
  #use(worker: ServiceWorkerRegistration): void {
    this.#worker = worker;
    if (document.hasFocus()) this.#close(true);
  }

  #look(): void {
    const isThere = "Notification" in window && "serviceWorker" in navigator;
    this.#permission = isThere ? Notification.permission : null;
  }

  #choose(chosen: boolean): void {
    this.#chosen = chosen;
    try {
      this.#storage?.setItem(KEY, chosen ? "on" : "off");
    } catch {
      // The choice lasts for this page.
    }
  }

  /** Whether the service worker is active in time, and nothing else was chosen meanwhile. */
  async #setUp(): Promise<boolean> {
    const attempt = (this.#attempt += 1);
    this.#setup = "running";
    let timer;
    const late = new Promise<null>((resolve) => (timer = setTimeout(resolve, READY_MS, null)));
    const worker = await Promise.race([activeWorker().catch(() => null), late]);
    clearTimeout(timer);
    if (attempt !== this.#attempt) return false;
    this.#look();
    this.#setup = worker === null ? "failed" : "idle";
    if (worker !== null) this.#use(worker);
    return worker !== null;
  }
}

async function activeWorker(): Promise<ServiceWorkerRegistration | null> {
  const registration = await navigator.serviceWorker.register(WORKER);
  if (registration.active) return registration;
  const next = registration.installing ?? registration.waiting;
  return new Promise((resolve) => {
    const settle = () => {
      if (next?.state === "activated") resolve(registration);
      if (next === null || next.state === "redundant") resolve(null);
    };
    next?.addEventListener("statechange", settle);
    settle();
  });
}

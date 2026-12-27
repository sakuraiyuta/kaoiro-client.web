import { isRecord } from "../protocol/parse";

export interface StoredLogin {
  /** Made by this client for every approval. A refresh keeps it. */
  id: string;
  token: string;
  role: string;
  user: string;
  approvedAt: number;
  receivedAt: number;
  expiresAt: number;
}

export type StoreEvent = { kind: "ended" } | { kind: "refreshed"; login: StoredLogin };

const LOGIN = "kaoiro-client-ng.login.";
const ENDED = "kaoiro-client-ng.ended.";
/** Longer than any token of a login can be valid. */
const FORGET_MS = 31 * 24 * 60 * 60 * 1_000;

/**
 * Keeps logins in the tab, or in the browser if the person chose that.
 *
 * Tabs have no order between a read and a later write of the shared storage. So no
 * write here depends on a read: each login has its own record, and its end is a
 * second record that a late refresh does not touch. See "The life of a login" in
 * docs/specs/connection.md. Without storage a login lasts as long as the page.
 */
export class LoginStore {
  #tab: Storage | null;
  #browser: Storage | null;

  constructor(tab: Storage | null, browser: Storage | null) {
    this.#tab = tab;
    this.#browser = browser;
  }

  load(): { login: StoredLogin; keep: boolean } | null {
    for (const keep of [false, true]) {
      const [login] = this.#logins(keep)
        .filter((each) => each.expiresAt > Date.now())
        .sort((a, b) => b.approvedAt - a.approvedAt);
      if (login !== undefined) return { login, keep };
    }
    return null;
  }

  save(login: StoredLogin, keep: boolean): void {
    write(this.#area(keep), LOGIN + login.id, JSON.stringify(login));
  }

  /** The person logged out. No other cause may end a login for all tabs. */
  end(id: string, keep: boolean): void {
    write(this.#area(keep), ENDED + id, String(Date.now()));
    this.remove(id, keep);
  }

  remove(id: string, keep: boolean): void {
    this.#area(keep)?.removeItem(LOGIN + id);
  }

  /** Ends every login kept in the browser. */
  endKept(): void {
    for (const login of this.#logins(true)) this.end(login.id, true);
  }

  /** What another tab did to the kept login `id`, or null if the event is about something else. */
  change(event: StorageEvent, id: string): StoreEvent | null {
    if (this.#browser === null || event.storageArea !== this.#browser) return null;
    if (event.key === null) return { kind: "ended" };
    if (event.key === ENDED + id && event.newValue !== null) return { kind: "ended" };
    if (event.key !== LOGIN + id) return null;
    const login = parse(event.newValue);
    return login === null ? { kind: "ended" } : { kind: "refreshed", login };
  }

  #area(keep: boolean): Storage | null {
    return keep ? this.#browser : this.#tab;
  }

  /** The logins that have not ended. Clears away what is over. */
  #logins(keep: boolean): StoredLogin[] {
    const area = this.#area(keep);
    if (area === null) return [];
    const keys = Array.from({ length: area.length }, (_, index) => area.key(index) ?? "");
    const ended = new Set<string>();
    for (const key of keys) {
      if (!key.startsWith(ENDED)) continue;
      ended.add(key.slice(ENDED.length));
      if (Date.now() - Number(area.getItem(key)) > FORGET_MS) area.removeItem(key);
    }
    const logins: StoredLogin[] = [];
    for (const key of keys) {
      if (!key.startsWith(LOGIN)) continue;
      const login = parse(area.getItem(key));
      if (login === null || ended.has(login.id) || Date.now() - login.approvedAt > FORGET_MS) {
        area.removeItem(key);
      } else {
        logins.push(login);
      }
    }
    return logins;
  }
}

function write(area: Storage | null, key: string, value: string): void {
  try {
    area?.setItem(key, value);
  } catch {
    // Full or forbidden storage: the login lasts until the page is closed.
  }
}

function parse(json: string | null): StoredLogin | null {
  if (json === null) return null;
  try {
    const value: unknown = JSON.parse(json);
    if (
      isRecord(value) &&
      typeof value.id === "string" &&
      typeof value.token === "string" &&
      typeof value.role === "string" &&
      typeof value.user === "string" &&
      typeof value.approvedAt === "number" &&
      typeof value.receivedAt === "number" &&
      typeof value.expiresAt === "number"
    ) {
      return value as unknown as StoredLogin;
    }
  } catch {
    // Unreadable means not logged in.
  }
  return null;
}

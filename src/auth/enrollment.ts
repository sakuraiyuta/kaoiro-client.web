import { SERVER } from "../config";
import { notices } from "../notification-queues";
import type { PushSettings } from "./push";

declare const self: { registration: ServiceWorkerRegistration };

type Binding = { digest: string; waitToken: string; expiresAt: number };
type Owner = { server: string; user: string };
type Settings = { generation: string; choices: PushSettings };

export type PushRequest = Owner &
  (
    | { type: "check"; kept: boolean; reason: "visit" | "open" | "on"; generation?: string }
    | { type: "stop"; mode: "owner" | "off" | "all"; erase?: boolean }
    | { type: "state" }
    | ({ type: "save" } & Settings & Binding)
    | ({ type: "choices" } & Settings)
  );

type State = { generation: string; choices?: PushSettings };
type Status = { matches: boolean; expiresAt?: number; lost?: boolean; digest?: string };
export type PushReply =
  | ({ kind: "state" } & State & Status)
  | { kind: "stopped"; digest?: string }
  | { kind: "saved" | "stale" | "different" | "failed" };

export const sharedTag = "kaoiro:wait";
const text = (x: unknown) => typeof x === "string" && x.length > 0;

// An empty user means the login screen.
export function accepts(m: PushRequest) {
  if (m?.server !== SERVER || typeof m.user !== "string") return false;
  if (m.type === "check") {
    if (typeof m.kept !== "boolean") return false;
    if (m.reason === "on") return text(m.user) && text(m.generation);
    return m.reason === "visit" || m.reason === "open";
  }
  if (!text(m.user)) return false;
  if (m.type === "stop")
    return (
      ["owner", "off", "all"].includes(m.mode) &&
      (m.erase === undefined || typeof m.erase === "boolean")
    );
  if (m.type === "state") return true;
  if (!text(m.generation) || !m.choices) return false;
  const { language, turn_ends, excluded } = m.choices;
  if (
    (language !== "ja" && language !== "en") ||
    typeof turn_ends !== "boolean" ||
    !Array.isArray(excluded) ||
    ![...excluded].every(text)
  )
    return false;
  return (
    m.type === "choices" ||
    (m.type === "save" &&
      text(m.waitToken) &&
      /^[!-~]+$/.test(m.waitToken) &&
      text(m.digest) &&
      /^[a-f0-9]{64}$/.test(m.digest) &&
      Number.isSafeInteger(m.expiresAt))
  );
}

type Row = Owner & State & { key?: Binding; pending?: boolean };

// Compare and write together, including after a new worker takes over.
type Change = (row: Row) => Row | undefined;
async function record(change: Change, generation?: string) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("kaoiro-push", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("push");
    open.onerror = reject;
    open.onsuccess = () => resolve(open.result);
  });
  try {
    return await new Promise<Row>((resolve, reject) => {
      const tx = db.transaction("push", "readwrite");
      const store = tx.objectStore("push");
      const read = store.get(1);
      let row: Row;
      read.onsuccess = () => {
        row = read.result ?? { server: "", user: "", generation: "" };
        if (generation !== undefined && row.generation !== generation) return tx.abort();
        const next = change(row);
        if (next) {
          row = next;
          store.put(row, 1);
        }
      };
      tx.onabort = reject;
      tx.oncomplete = () => resolve(row);
    });
  } finally {
    db.close();
  }
}

export async function digestOf(endpoint: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

const subscription = () => self.registration.pushManager.getSubscription();
async function current() {
  const sub = await subscription();
  return sub && digestOf(sub.endpoint);
}

async function cleanup(row: Row) {
  const sub = await subscription();
  const digest = sub && (await digestOf(sub.endpoint));
  if (sub && !(await sub.unsubscribe()) && (await subscription())) throw Error("Removal failed");
  await notices(async () => {
    for (const n of await self.registration.getNotifications({ tag: sharedTag })) n.close();
  });
  await record((r) => ({ ...r, pending: false }), row.generation);
  return digest;
}

async function resume(change?: Change): Promise<Row> {
  let replay = false;
  const row = await record((r) => {
    replay = !!r.pending;
    if (!replay) return change?.(r);
  });
  if (!replay) return row;
  await cleanup(row);
  return resume(change);
}

export async function answer(m: PushRequest): Promise<PushReply> {
  const same = (r: Row) => r.user === m.user && r.server === SERVER;
  const stale = { kind: "stale" } as const;
  const stopped = (r: Row, user: string, erase: boolean) => ({
    server: user === r.user && !erase ? r.server : SERVER,
    user,
    generation: crypto.randomUUID(),
    choices: erase ? undefined : r.choices,
    pending: true,
  });
  let previous: Row | undefined;
  const row = await resume((r) => {
    previous = r;
    if (m.type === "stop" && (same(r) || m.mode === "all"))
      return stopped(r, r.user, m.mode === "off" || m.erase === true);
    if (m.type !== "check" || (m.reason === "on" && m.generation !== r.generation)) return;
    if (m.user && !same(r)) return stopped(r, m.user, true);
    if (!m.kept) return stopped(r, r.user, r.user === "~");
  });
  const { generation, key, choices } = row;
  if (row.pending && previous) {
    const removed = await cleanup(row);
    if (m.type === "check" && m.user && !same(previous))
      return { kind: "state", generation, matches: false };
    const digest = same(previous) ? (previous.key?.digest ?? removed ?? undefined) : undefined;
    return { kind: "stopped", digest };
  }
  if (m.type === "check" && m.reason === "on" && m.generation !== generation) return stale;
  if (!same(row) || !m.user || m.type === "stop") return { kind: "different" };
  if (m.type === "check" || m.type === "state") {
    const digest = await current();
    const matches = key?.digest === digest;
    if (m.type === "check" && (key ? !matches : m.reason === "open" && !choices && digest)) {
      const next = await record((r) => stopped(r, r.user, true), generation);
      const removed = await cleanup(next);
      return {
        kind: "state",
        generation: next.generation,
        matches: false,
        lost: true,
        digest: key?.digest ?? removed ?? undefined,
      };
    }
    return { kind: "state", generation, choices, matches, expiresAt: key?.expiresAt };
  }
  if (m.generation !== generation) return stale;
  const { language, turn_ends, excluded } = m.choices;
  const next = { ...row, choices: { language, turn_ends, excluded: [...excluded] } };
  if (m.type === "save") {
    const { digest, waitToken, expiresAt } = m;
    if (expiresAt <= Date.now() || digest !== (await current())) return stale;
    next.key = { digest, waitToken, expiresAt };
  } else if (!choices) return stale;
  await record(() => next, generation);
  return { kind: "saved" };
}

export async function liveKey() {
  const { server, generation, key } = await resume();
  if (server === SERVER && key && key.digest === (await current()) && key.expiresAt > Date.now())
    return { generation, ...key };
}

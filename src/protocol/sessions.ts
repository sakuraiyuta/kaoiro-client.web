import { isRecord } from "./parse";
import type { Json, LobbyState } from "./types";

export interface SessionScope {
  host: string;
  directory: string;
  engine: string | undefined;
}

export type SessionChoice = SessionScope & { id: string; generation: number; engine: string };

export function chosenSession(
  choice: SessionChoice | null,
  scope: SessionScope | null,
  generation: number,
): string | null {
  return choice && scope && choice.generation === generation && sameSessionScope(choice, scope)
    ? choice.id
    : null;
}

export interface SessionRow {
  id: string;
  summary: string;
  modified: number | null;
}

export type SessionList = SessionScope & {
  engine: string;
  rows: readonly SessionRow[] | null;
  truncated: boolean;
  at: number;
};

export function sessionList(payload: Json): SessionList | null {
  const { host_id: host, cwd: directory, engine, sessions, truncated } = payload;
  if (typeof host !== "string" || typeof directory !== "string" || typeof engine !== "string") {
    return null;
  }
  const rows: SessionRow[] = [];
  let malformed = !Array.isArray(sessions);
  for (const row of Array.isArray(sessions) ? sessions : []) {
    if (!isRecord(row) || typeof row.session_id !== "string") {
      malformed = true;
      break;
    }
    const summary = typeof row.summary === "string" ? row.summary.trim().replace(/\s+/gu, " ") : "";
    const modified = typeof row.mtime === "string" ? Date.parse(row.mtime) : NaN;
    rows.push({
      id: row.session_id,
      summary: Array.from(summary).slice(0, 100).join(""),
      modified: Number.isFinite(modified) ? modified : null,
    });
  }
  rows.sort((a, b) => (b.modified ?? -Infinity) - (a.modified ?? -Infinity));
  return {
    host,
    directory,
    engine,
    rows: malformed ? null : rows,
    truncated: truncated === true,
    at: Date.now(),
  };
}

/** A detail request can leave the engine for the server to resolve. */
export const sameSessionScope = (reported: SessionScope, wanted: SessionScope): boolean =>
  reported.host === wanted.host &&
  reported.directory === wanted.directory &&
  (wanted.engine === undefined ? !!reported.engine : reported.engine === wanted.engine);

export const validSession = (id: string): boolean =>
  id.length >= 1 && id.length <= 128 && !/[^A-Za-z0-9-]/.test(id);

/** The host in the id of an agent. */
export function hostOf(agentId: string): string {
  const end = agentId.lastIndexOf(".");
  return end < 0 ? agentId : agentId.slice(0, end);
}

export function sessionOwners(lobby: LobbyState | null, host: string): ReadonlyMap<string, string> {
  const owners = new Map<string, string>();
  if (lobby === null) return owners;
  for (const [id, agent] of lobby.agents) {
    if (agent.state === "disconnected" || hostOf(id) !== host) continue;
    const session = lobby.sessions.get(id);
    if (session) owners.set(session, agent.displayName);
  }
  return owners;
}

export function withoutSessionList(lobby: LobbyState): LobbyState {
  return lobby.sessionList === null ? lobby : { ...lobby, sessionList: null };
}

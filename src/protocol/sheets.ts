/**
 * The state sheets of the rooms: what is asked for, which answer counts and what goes;
 * see docs/specs/state-sheets.md. The connection sends the requests.
 */
import type { Reducer } from "./lobby";
import { parsePanel, parsePanels } from "./panels";
import { parseSheetRow } from "./parse";
import { LOBBY, type AskedRoom, type Json, type LobbyState } from "./types";
import type { Sheet, SheetRow, Sheets } from "./types";

export type SheetRead = { room_id: string; request_id: string };

export const noSheets = (): Sheets => ({ unavailable: false, rooms: new Map() });

/** Whether the server has sheets, by its answer to the join. */
export const hasSheets = (capabilities: Json): boolean =>
  capabilities.state_sheet === "v1" && capabilities.matters === "v1";

export function sheetOf({ sheets }: LobbyState, roomId: string): Sheet {
  if (sheets.unavailable) return { kind: "unavailable" };
  return sheets.rooms.get(roomId)?.sheet ?? { kind: "unconfirmed" };
}

/**
 * Keeps the rooms that can be asked for, and no other. One that is new among them, or
 * has another open matter than when it was asked for, gets a new request. The caller
 * has to send these. The state is the same object if nothing changes.
 */
export function askSheets(
  state: LobbyState,
  newId: () => string,
): { lobby: LobbyState; reads: SheetRead[] } {
  const rooms = new Map<string, AskedRoom>();
  const reads: SheetRead[] = [];
  for (const [roomId, matterId] of askable(state)) {
    let asked = state.sheets.rooms.get(roomId);
    if (asked === undefined || asked.matterId !== matterId) {
      const requestId = newId();
      asked = { matterId, requestId, sheet: { kind: "unconfirmed" } };
      reads.push({ room_id: roomId, request_id: requestId });
    }
    rooms.set(roomId, asked);
  }
  if (reads.length === 0 && rooms.size === state.sheets.rooms.size) return { lobby: state, reads };
  return { lobby: { ...state, sheets: { ...state.sheets, rooms } }, reads };
}

/** The rooms that can be asked for, each with the id of its open matter. */
function askable({ rooms, matters, sheets }: LobbyState): [string, string | null][] {
  if (sheets.unavailable || matters.kind !== "known") return [];
  const ids = new Set([LOBBY, ...(rooms?.rooms ?? []).map(({ id }) => id)]);
  return [...ids].flatMap((id): [string, string | null][] => {
    const open = matters.open.find((matter) => matter.roomId === id);
    // A row that was left out could have been the matter of this room.
    return open === undefined && matters.incomplete ? [] : [[id, open?.id ?? null]];
  });
}

/**
 * The reply to a request that did not say that it was taken. After a refusal nothing
 * follows. A missing reply leaves the request open: the server may have taken it.
 */
export function sheetNotTaken(
  state: LobbyState,
  { room_id: roomId, request_id: requestId }: SheetRead,
  refused: boolean,
): LobbyState {
  const asked = state.sheets.rooms.get(roomId);
  if (asked?.requestId !== requestId) return state;
  return withRoom(state, roomId, {
    ...asked,
    requestId: refused ? null : requestId,
    sheet: { kind: "unavailable" },
  });
}

/** What is kept of the sheets lives with its connection. */
export function withoutSheets(state: LobbyState): LobbyState {
  const { unavailable, rooms } = state.sheets;
  return unavailable || rooms.size > 0 ? { ...state, sheets: noSheets() } : state;
}

export const SHEET_REDUCERS: Record<string, Reducer> = {
  state_sheet_snapshot(state, payload) {
    if (payload.unavailable === true) return unavailable(state, payload);
    const { room_id: roomId, request_id: requestId, target, rows: list } = payload;
    if (typeof roomId !== "string" || typeof requestId !== "string") return null;
    if (typeof target !== "string" || !Array.isArray(list)) return null;
    const rows = new Map<string, SheetRow>();
    for (const row of list.map(parseSheetRow)) {
      if (row !== null && !rows.has(row.agentId)) rows.set(row.agentId, row);
    }
    const counted = { ...state, dropped: state.dropped + list.length - rows.size };
    const asked = state.sheets.rooms.get(roomId);
    if (asked?.requestId !== requestId || !fits(target, roomId, asked.matterId)) return counted;
    const sheet: Sheet = {
      kind: "ready",
      target,
      rows: [...rows.values()],
      panels: parsePanels(payload.panels),
    };
    return withRoom(counted, roomId, { ...asked, requestId: null, sheet });
  },

  state_sheet_changed(state, payload) {
    const { room_id: roomId, target, removed } = payload;
    const row = parseSheetRow(payload.row);
    if (typeof roomId !== "string" || typeof target !== "string" || row === null) return null;
    if (!Array.isArray(removed) || !removed.every((id) => typeof id === "string")) return null;
    const asked = state.sheets.rooms.get(roomId);
    if (asked?.sheet.kind !== "ready") return state;
    // For another target: what is kept goes, and the room is asked for again.
    if (asked.sheet.target !== target) return withRoom(state, roomId, null);
    const gone = new Set<unknown>([...removed, row.agentId]);
    const rows = [...asked.sheet.rows.filter(({ agentId }) => !gone.has(agentId)), row];
    return withRoom(state, roomId, { ...asked, sheet: { ...asked.sheet, rows } });
  },

  panel_changed(state, payload) {
    const { room_id: roomId, target, removed } = payload;
    if (typeof roomId !== "string" || typeof target !== "string") return state;
    const asked = state.sheets.rooms.get(roomId);
    if (asked?.sheet.kind !== "ready") return state;
    const sheet = asked.sheet;
    if (payload.unavailable === true) {
      if (target !== sheet.target) return withRoom(state, roomId, null);
      return withRoom(state, roomId, { ...asked, sheet: { ...sheet, panels: null } });
    }
    const row = parsePanel(payload.row);
    if (!row || !Array.isArray(removed) || !removed.every((id) => typeof id === "string"))
      return state;
    if (target !== sheet.target) return withRoom(state, roomId, null);
    if (!sheet.panels) return state;
    const panels = new Map(sheet.panels);
    for (const id of removed) panels.delete(id);
    panels.delete(row.agentId);
    panels.set(row.agentId, row);
    return withRoom(state, roomId, { ...asked, sheet: { ...sheet, panels } });
  },

  state_sheet_reset(state) {
    return { ...state, sheets: noSheets() };
  },
};

/** For one request, for one target or for all rooms, by what the event names. */
function unavailable(state: LobbyState, payload: Json): LobbyState | null {
  const { room_id: roomId, request_id: requestId, target } = payload;
  const named = [roomId, requestId, target].filter((value) => value !== undefined);
  if (!named.every((value) => typeof value === "string")) return null;
  // No room can be asked for now, so `askSheets` lets all of them go.
  if (named.length === 0) return { ...state, sheets: { ...state.sheets, unavailable: true } };
  if (typeof roomId !== "string" || named.length !== 2) return null;
  const asked = state.sheets.rooms.get(roomId);
  if (asked === undefined) return state;
  const meant =
    requestId !== undefined
      ? asked.requestId === requestId
      : asked.sheet.kind === "ready" && asked.sheet.target === target;
  if (!meant) return state;
  return withRoom(state, roomId, { ...asked, requestId: null, sheet: { kind: "unavailable" } });
}

/**
 * Whether rows for this target are those of the room now. Which matter was closed last
 * is not known here at the start.
 */
function fits(target: string, roomId: string, matterId: string | null): boolean {
  if (matterId !== null) return target === matterId;
  const closed = "none:closed:";
  return target === `none:room:${roomId}` || (target.startsWith(closed) && target !== closed);
}

/** With null, nothing is kept of the room any more. */
function withRoom(state: LobbyState, roomId: string, asked: AskedRoom | null): LobbyState {
  const rooms = new Map(state.sheets.rooms);
  if (asked === null) rooms.delete(roomId);
  else rooms.set(roomId, asked);
  return { ...state, sheets: { ...state.sheets, rooms } };
}

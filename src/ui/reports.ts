/**
 * Where the reports of a room stand at its desk, and what a reading of the reports of a
 * closed matter brought; see docs/specs/desk-sheet.md.
 */
import type { Outcome } from "../protocol/connection";
import { parseSheetRow } from "../protocol/parse";
import type { LobbyState, Matter, SheetRow } from "../protocol/types";
import { byName } from "./desks";

export interface Placed {
  /** The report of the chosen lead, if the lead has a seat. */
  lead: SheetRow | undefined;
  /** The reports of the others that have a seat, by agent. */
  seats: ReadonlyMap<string, SheetRow>;
  /** The reports of agents without a seat, each with whether it is not at this desk any more. */
  apart: readonly { row: SheetRow; left: boolean }[];
}

/** Whether an agent without a seat is not at this desk any more. */
function hasLeft(lobby: LobbyState, roomId: string, agentId: string): boolean {
  if (lobby.deleted.has(agentId)) return true;
  const room = lobby.rooms?.memberships.get(agentId);
  if (room !== undefined) return room !== roomId;
  const { agents, agentsIncomplete, directory, directoryIncomplete } = lobby;
  if (agentsIncomplete || directory === null || directoryIncomplete) return false;
  return !agents.has(agentId) && !directory.has(agentId);
}

/** Each report is at exactly one place: the first that fits. */
export function placeReports(
  lobby: LobbyState,
  roomId: string,
  rows: readonly SheetRow[],
  seated: readonly { agentId: string }[],
  leadId: string | null,
): Placed {
  const seats = new Set(seated.map(({ agentId }) => agentId));
  let lead: SheetRow | undefined;
  const others = new Map<string, SheetRow>();
  const apart: SheetRow[] = [];
  for (const row of rows) {
    if (!seats.has(row.agentId)) apart.push(row);
    else if (row.agentId === leadId) lead = row;
    else others.set(row.agentId, row);
  }
  return {
    lead,
    seats: others,
    apart: apart.sort(byName).map((row) => ({ row, left: hasLeft(lobby, roomId, row.agentId) })),
  };
}

export type Reading =
  { kind: "rows"; rows: readonly SheetRow[] } | { kind: "none" } | { kind: "failed" };

/** What a reply to `read_closed_sheet` brought for the matter that was asked about. */
export function readingOf(outcome: Outcome, matter: Matter): Reading {
  if (outcome.kind !== "done") return { kind: "failed" };
  const { target, room_id: roomId, rows: list } = outcome.reply;
  if (target !== matter.id || roomId !== matter.roomId || !Array.isArray(list)) {
    return { kind: "failed" };
  }
  if (list.length === 0) return { kind: "none" };
  const rows = new Map<string, SheetRow>();
  for (const row of list.map(parseSheetRow)) {
    if (row !== null && !rows.has(row.agentId)) rows.set(row.agentId, row);
  }
  if (rows.size === 0) return { kind: "failed" };
  return { kind: "rows", rows: [...rows.values()].sort(byName) };
}

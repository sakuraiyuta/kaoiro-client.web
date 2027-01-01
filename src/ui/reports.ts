/**
 * Where the reports of a room stand at its desk, and what a reading of the reports of a
 * closed matter brought; see docs/specs/desk-sheet.md.
 */
import type { Outcome } from "../protocol/connection";
import { parsePanels, type Panels } from "../protocol/panels";
import { parseSheetRow } from "../protocol/parse";
import type { LobbyState, Matter, SheetRow } from "../protocol/types";
import { byName, nameOf, type Team } from "./desks";

/** The union of the two lists. Only the lobby uses seat names in this ordering. */
export function authors(lobby: LobbyState, rows: readonly SheetRow[], panels: Panels, team?: Team) {
  const reports = new Map(rows.map((row) => [row.agentId, row]));
  const seats = new Map(team?.seats.map((seat) => [seat.agentId, seat.displayName]));
  const ids = new Set([...reports.keys(), ...(panels?.keys() ?? [])]);
  return [...ids]
    .map((agentId) => {
      const report = reports.get(agentId);
      const displayName = seats.get(agentId) ?? report?.displayName ?? nameOf(lobby, agentId);
      return { agentId, displayName, report, panel: panels?.get(agentId) };
    })
    .sort(byName);
}

type Author = ReturnType<typeof authors>[number];

export interface Placed {
  /** The report of the confirmed lead, if the lead has a seat. */
  lead: SheetRow | undefined;
  /** The reports of the others that have a seat, by agent. */
  seats: ReadonlyMap<string, SheetRow>;
  /** The reports of agents without a seat, each with whether it is not at this desk any more. */
  apart: readonly { row: Author; left: boolean }[];
}

/**
 * Whether an agent without a seat is not at this desk any more. By the membership itself, unlike
 * in `deskOf`: the table in docs/specs/desk-sheet.md is about what the list has.
 */
export function hasLeft(lobby: LobbyState, roomId: string, agentId: string): boolean {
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
  panels?: Panels,
): Placed {
  const seats = new Set(seated.map(({ agentId }) => agentId));
  let lead: SheetRow | undefined;
  const others = new Map<string, SheetRow>();
  const apart: Author[] = [];
  for (const row of authors(lobby, rows, panels)) {
    if (!seats.has(row.agentId)) apart.push(row);
    else if (row.agentId === leadId) lead = row.report;
    else if (row.report) others.set(row.agentId, row.report);
  }
  return {
    lead,
    seats: others,
    apart: apart.map((row) => ({ row, left: hasLeft(lobby, roomId, row.agentId) })),
  };
}

export type Reading = { panels?: Panels } & (
  { kind: "rows"; rows: readonly SheetRow[] } | { kind: "none" } | { kind: "failed" }
);

/** What a reply to `read_closed_sheet` brought for the matter that was asked about. */
export function readingOf(outcome: Outcome, matter: Matter, offered = false): Reading {
  if (outcome.kind !== "done") return { kind: "failed" };
  const { target, room_id: roomId, rows: list } = outcome.reply;
  if (target !== matter.id || roomId !== matter.roomId || !Array.isArray(list)) {
    return { kind: "failed" };
  }
  const panels = offered ? parsePanels(outcome.reply.panels) : undefined;
  if (list.length === 0) return { kind: "none", panels };
  const rows = new Map<string, SheetRow>();
  for (const row of list.map(parseSheetRow)) {
    if (row !== null && !rows.has(row.agentId)) rows.set(row.agentId, row);
  }
  if (rows.size === 0) return { kind: "failed", panels };
  return { kind: "rows", panels, rows: [...rows.values()].sort(byName) };
}

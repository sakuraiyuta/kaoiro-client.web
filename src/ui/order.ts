import type { WorkspaceApp } from "../workspace-app.svelte";
import type { AgentOrder } from "../orders.svelte";
import type { Envelope, LobbyState } from "../protocol/types";
import { nameOf, teamsOf, type Team, type Teams } from "./desks";
import { agentOf, isStopped, waitingOf, type Waiting } from "./waiting";

const known = new WeakMap<readonly Envelope[], string | null>();

/** When the agent last finished a turn, as far as its transcript tells. */
export function lastAnswer(lobby: LobbyState, agentId: string): string | null {
  const entries = lobby.transcripts.get(agentId);
  if (entries === undefined) return null;
  let at = known.get(entries);
  if (at === undefined) {
    const own = (entry: Envelope) => entry.type === "result" && entry.agentId === agentId;
    at = entries.findLast(own)?.ts ?? null;
    known.set(entries, at);
  }
  return at;
}

interface Ranked {
  id: string;
  name: string;
  at: string | null;
}

/** The newest first, those without a time last, then by name and id. */
function compare(a: Ranked, b: Ranked): number {
  if (a.at !== b.at) {
    if (a.at === null) return 1;
    if (b.at === null) return -1;
    return a.at > b.at ? -1 : 1;
  }
  return a.name.localeCompare(b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

function sorted<T>(items: readonly T[], rank: (item: T) => Ranked): T[] {
  return items
    .map((item) => ({ item, rank: rank(item) }))
    .sort((a, b) => compare(a.rank, b.rank))
    .map(({ item }) => item);
}

export interface Row extends Team {
  waits: { stopped: number; all: number };
}

export interface Listing extends Teams {
  desks: readonly Row[];
  waiting: readonly Waiting[];
  /** Whether the order by the latest answer can be offered. */
  answers: boolean;
}

/** All desks and agents in the order that the person chose. */
export function listingOf(app: WorkspaceApp, lobby: LobbyState): Listing {
  const answers = app.operator && lobby.historyReceived;
  const by: AgentOrder = answers ? app.orders.agents : "name";
  const desksBy = !answers && app.orders.desks === "answer" ? "waiting" : app.orders.desks;
  const waiting = app.operator ? waitingOf(lobby, app.workspace?.seenErrors ?? new Set()) : [];

  const agent = (id: string): Ranked => ({
    id,
    name: nameOf(lobby, id),
    at: by === "answer" ? lastAnswer(lobby, id) : null,
  });
  const ordered = (team: Team): Team => ({
    ...team,
    seats: sorted(team.seats, ({ agentId }) => agent(agentId)),
    absent: sorted(team.absent, agent),
  });
  const waitsAt = (roomId: string) => {
    const here = waiting.filter((item) => lobby.rooms?.memberships.get(agentOf(item)) === roomId);
    return { stopped: here.filter(isStopped).length, all: here.length };
  };

  const teams = teamsOf(lobby);
  const rows = teams.desks.map((team): Row => ({ ...ordered(team), waits: waitsAt(team.room.id) }));
  const newest = ({ seats, absent }: Team) =>
    [...seats.map(({ agentId }) => agentId), ...absent]
      .map((id) => lastAnswer(lobby, id))
      .reduce((a, b) => (a === null || (b !== null && b > a) ? b : a), null);
  const desks =
    desksBy === "waiting"
      ? rows.sort((a, b) => b.waits.stopped - a.waits.stopped || b.waits.all - a.waits.all)
      : sorted(rows, (team) => ({
          id: team.room.id,
          name: team.room.name ?? team.room.id,
          at: desksBy === "answer" ? newest(team) : null,
        }));
  return {
    ...teams,
    desks,
    lobby: teams.lobby && ordered(teams.lobby),
    unplaced: sorted(teams.unplaced, ({ agentId }) => agent(agentId)),
    waiting,
    answers,
  };
}

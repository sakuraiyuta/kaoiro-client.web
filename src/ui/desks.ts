import { isRecord } from "../protocol/parse";
import type { Envelope, LobbyState, Persona, Room } from "../protocol/types";

export const LOBBY = "lobby";

export interface Team {
  room: Room;
  /** Agents with a connection, in an order that does not depend on their state. */
  present: readonly Envelope[];
  /** Agents the server knows that have no connection. */
  absent: readonly string[];
}

export interface Teams {
  desks: readonly Team[];
  /** The waiting room, or null while the rooms are not known. */
  lobby: Team | null;
  /** Agents whose room is not known. */
  unplaced: readonly Envelope[];
}

export function teamsOf(lobby: LobbyState): Teams {
  const { rooms, agents, directory } = lobby;
  const present = [...agents.values()].filter(isPresent).sort(byName);
  if (rooms === null) return { desks: [], lobby: null, unplaced: present };
  const ids = new Set([...agents.keys(), ...(directory?.keys() ?? [])]);
  const teams = rooms.rooms.map((room): Team => {
    const inRoom = (id: string) => rooms.memberships.get(id) === room.id;
    return {
      room,
      present: present.filter((agent) => inRoom(agent.agentId)),
      absent: [...ids]
        .filter((id) => inRoom(id) && !isPresent(agents.get(id)))
        .sort((a, b) => nameOf(lobby, a).localeCompare(nameOf(lobby, b)) || (a < b ? -1 : 1)),
    };
  });
  const known = new Set(rooms.rooms.map((room) => room.id));
  return {
    desks: teams.filter(({ room }) => room.id !== LOBBY),
    lobby: teams.find(({ room }) => room.id === LOBBY) ?? null,
    unplaced: present.filter(({ agentId }) => !known.has(rooms.memberships.get(agentId) ?? "")),
  };
}

export function roomLabel(room: Room, waitingRoom: string): string {
  return room.name ?? (room.id === LOBBY ? waitingRoom : room.id);
}

export function isPresent(agent: Envelope | undefined): agent is Envelope {
  return agent !== undefined && agent.state !== "disconnected";
}

function byName(a: Envelope, b: Envelope): number {
  return a.displayName.localeCompare(b.displayName) || (a.agentId < b.agentId ? -1 : 1);
}

export function nameOf(lobby: LobbyState, agentId: string): string {
  return (
    lobby.agents.get(agentId)?.displayName ?? lobby.directory?.get(agentId)?.displayName ?? agentId
  );
}

export function personaOf(lobby: LobbyState, agentId: string): Persona | null {
  return lobby.agents.get(agentId)?.persona ?? lobby.directory?.get(agentId)?.persona ?? null;
}

const WORKING = new Set(["sending", "thinking", "tool_running"]);

export function isWorking(agent: Envelope | undefined): boolean {
  return agent !== undefined && WORKING.has(agent.state);
}

/** How full the context of an agent is, in percent, or null if it does not say. */
export function contextUse(agent: Envelope): number | null {
  const context = agent.ext.context;
  const used = isRecord(context) ? context.used_percentage : undefined;
  return typeof used === "number" && Number.isFinite(used) ? Math.round(used) : null;
}

export function modelOf(agent: Envelope): string | null {
  return typeof agent.ext.model === "string" ? agent.ext.model : null;
}

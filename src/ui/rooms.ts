import type { LobbyState, Room } from "../protocol/types";

export interface RoomMembers {
  room: Room;
  agentIds: readonly string[];
}

/** Every room with its live agents. Agents whose room is not known are kept apart. */
export function membersByRoom(lobby: LobbyState): {
  rooms: readonly RoomMembers[];
  unplaced: readonly string[];
} {
  const { rooms } = lobby;
  const live = [...lobby.agents.values()]
    .sort((a, b) => a.displayName.localeCompare(b.displayName) || (a.agentId < b.agentId ? -1 : 1))
    .map((agent) => agent.agentId);
  if (rooms === null) return { rooms: [], unplaced: live };
  const known = new Set(rooms.rooms.map((room) => room.id));
  const roomOf = (id: string) => rooms.memberships.get(id);
  return {
    rooms: rooms.rooms.map((room) => ({
      room,
      agentIds: live.filter((id) => roomOf(id) === room.id),
    })),
    unplaced: live.filter((id) => !known.has(roomOf(id) ?? "")),
  };
}

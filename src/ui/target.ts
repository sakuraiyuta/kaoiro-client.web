/** What the server's lists tell about an agent that the person is asked about. */
import { connected, isListed } from "../launches.svelte";
import type { LobbyState } from "../protocol/types";
import { LOBBY } from "./desks";
import { hostOf } from "./launch";

/** Null is what the lists do not tell now. That is no change of the agent. */
export interface Target {
  exists: boolean | null;
  isConnected: boolean | null;
  /** Whether its host is connected. */
  host: boolean | null;
  room: string | null;
}

export function targetOf(lobby: LobbyState, agentId: string): Target {
  const { rooms, hosts, directory } = lobby;
  const cut = lobby.agentsIncomplete || lobby.directoryIncomplete;
  const tells = lobby.deleted.has(agentId) || (directory !== null && !cut);
  const listed = isListed(lobby, agentId);
  const host = hosts?.hosts.has(hostOf(agentId)) === true;
  return {
    exists: listed || (tells ? false : null),
    isConnected: connected(lobby, agentId),
    host: host || (hosts?.incomplete === false ? false : null),
    room: rooms?.memberships.get(agentId) ?? (rooms?.incomplete === false ? LOBBY : null),
  };
}

const FACTS = ["exists", "isConnected", "host", "room"] as const;

/** Whether something is known now that is not what the person was asked about. */
export const isChanged = (asked: Target, now: Target) =>
  FACTS.some((fact) => now[fact] !== null && asked[fact] !== null && now[fact] !== asked[fact]);

/** Whether all that the person was asked about is known to be so. */
export const isConfirmed = (asked: Target, now: Target) =>
  FACTS.every((fact) => now[fact] === asked[fact]);

/** What was asked about, with what became known since. */
export const learned = (asked: Target, now: Target): Target => ({
  exists: asked.exists ?? now.exists,
  isConnected: asked.isConnected ?? now.isConnected,
  host: asked.host ?? now.host,
  room: asked.room ?? now.room,
});

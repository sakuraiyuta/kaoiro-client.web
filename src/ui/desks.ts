import { isRecord } from "../protocol/parse";
import type { AgentBuild, Envelope, LobbyState, Matter, Persona, Room } from "../protocol/types";
import { LOBBY } from "../protocol/types";
import { carriesRequest } from "../protocol/lobby";
import { since } from "./clock.svelte";

export { LOBBY };

export interface Team {
  room: Room;
  /**
   * The agents of the room, in an order that does not depend on their state. One that
   * loses its connection keeps its place.
   */
  seats: readonly Envelope[];
  /** Agents that the server knows only by name. */
  absent: readonly string[];
  /** All that the list of the desks has here, also those whose name has not arrived. */
  members: readonly string[];
}

export interface Teams {
  desks: readonly Team[];
  /** The waiting room, or null while the rooms are not known. */
  lobby: Team | null;
  /** Agents whose room is not known. */
  unplaced: readonly Envelope[];
  /** The server cut a list, so there may be more agents than are shown. */
  incomplete: boolean;
}

/**
 * The desk of an agent, or null if it is not known. The whole list of an operator names every
 * agent of its time, and each change of a desk brings a new one. So an agent that it leaves out
 * was started since, in the waiting room. Only operators get the directory. See "Unknown is not
 * empty" in docs/specs/connection.md. Where the waiting room cannot be the answer, as at a desk,
 * the membership itself is enough.
 */
export function deskOf(lobby: LobbyState, agentId: string): string | null {
  const { rooms, agents, directory } = lobby;
  const named = rooms?.memberships.get(agentId);
  if (named !== undefined) return named;
  if (rooms === null || rooms.incomplete || directory === null) return null;
  return agents.has(agentId) || directory.has(agentId) ? LOBBY : null;
}

export function teamsOf(lobby: LobbyState): Teams {
  const { rooms, agents, directory } = lobby;
  const seats = [...agents.values()].sort(byName);
  const cut = lobby.agentsIncomplete || lobby.directoryIncomplete;
  const incomplete = cut || rooms?.incomplete === true;
  if (rooms === null) return { desks: [], lobby: null, unplaced: seats, incomplete };
  const named = [...(directory?.keys() ?? [])].filter((id) => !agents.has(id));
  const teams = rooms.rooms.map((room): Team => {
    const inRoom = (id: string) => deskOf(lobby, id) === room.id;
    const members = [...rooms.memberships.keys()];
    return {
      room,
      seats: seats.filter(({ agentId }) => inRoom(agentId)),
      absent: named.filter(inRoom),
      members: members.filter((id) => inRoom(id) && !lobby.deleted.has(id)),
    };
  });
  const known = new Set(rooms.rooms.map((room) => room.id));
  return {
    desks: teams.filter(({ room }) => room.id !== LOBBY),
    lobby: teams.find(({ room }) => room.id === LOBBY) ?? null,
    unplaced: seats.filter(({ agentId }) => !known.has(deskOf(lobby, agentId) ?? "")),
    incomplete,
  };
}

/** The open matters that no desk shows; all of them while the rooms are not known. */
export function withoutDesk({ matters, rooms }: LobbyState): readonly Matter[] {
  if (matters.kind !== "known") return [];
  if (rooms === null) return matters.open;
  const ids = new Set(rooms.rooms.map((room) => room.id));
  // The waiting room has no desk, and another client can open a matter there.
  return matters.open.filter((matter) => matter.roomId === LOBBY || !ids.has(matter.roomId));
}

/** What to say of a desk at which nobody is shown. Only the list of the desks knows it empty. */
export function emptiness({ members }: Team, incomplete: boolean) {
  if (incomplete) return "nobodyKnown";
  return members.length === 0 ? "nobody" : "nobodyYet";
}

/** The name of a room. With `all` rooms, one that shares its name also shows its id. */
export function roomLabel(room: Room, waitingRoom: string, all: readonly Room[] = []): string {
  const nameOfRoom = ({ id, name }: Room) => name ?? (id === LOBBY ? waitingRoom : id);
  const label = nameOfRoom(room);
  const twins = all.filter((other) => other.id !== room.id && nameOfRoom(other) === label);
  if (twins.length === 0) return label;
  const short = room.id.slice(0, 8);
  return `${label} (${twins.some(({ id }) => id.startsWith(short)) ? room.id : short})`;
}

/**
 * Even the lobby needs an explicit membership, unlike in `deskOf`: docs/specs/desk-lead.md wants
 * it for a lead. A cut list can still confirm a name.
 */
export function member(lobby: LobbyState, room: string, id: string): boolean {
  return (
    lobby.rooms?.memberships.get(id) === room &&
    !lobby.deleted.has(id) &&
    listedName(lobby, id) !== null
  );
}

export function leadOf(lobby: LobbyState, room?: Room): string | null {
  return room?.lead && member(lobby, room.id, room.lead) ? room.lead : null;
}

export function isPresent(agent: Envelope | undefined): boolean {
  return agent !== undefined && agent.state !== "disconnected";
}

/**
 * Whether the agent may be connected: it has a state that is not "disconnected", or none
 * only because the list was cut off. An input for it is there, and takes files, only then.
 */
export function mayBeConnected(lobby: LobbyState, agentId: string): boolean {
  const agent = lobby.agents.get(agentId);
  if (agent !== undefined) return isPresent(agent);
  return lobby.agentsIncomplete && personaOf(lobby, agentId) !== null;
}

type Named = Pick<Envelope, "agentId" | "displayName">;

export function byName(a: Named, b: Named): number {
  return a.displayName.localeCompare(b.displayName) || (a.agentId < b.agentId ? -1 : 1);
}

/** The name that a list has for an agent. It can be the same text as the id. */
export function listedName(lobby: LobbyState, agentId: string): string | null {
  const { agents, directory } = lobby;
  return agents.get(agentId)?.displayName ?? directory?.get(agentId)?.displayName ?? null;
}

/** What to call an agent: its name, or the id while no list has it. */
export function nameOf(lobby: LobbyState, agentId: string): string {
  return listedName(lobby, agentId) ?? agentId;
}

/**
 * What to call each of the agents that are shown together, given by id with an earlier name.
 * It is the present name, with the id behind it where two are the same. One that no list has
 * keeps the earlier name, which can be old, and so always shows its id.
 */
export function labelsOf(
  lobby: LobbyState | null,
  shown: ReadonlyMap<string, string>,
): (agentId: string) => string {
  const present = (id: string) => lobby && listedName(lobby, id);
  const names = new Map([...shown].map(([id, earlier]) => [id, present(id) ?? earlier]));
  const all = [...names.values()];
  return (id) => {
    const name = names.get(id) ?? id;
    const isOnly = all.indexOf(name) === all.lastIndexOf(name);
    return isOnly && (present(id) !== null || name === id) ? name : `${name} (${id})`;
  };
}

export function personaOf(lobby: LobbyState, agentId: string): Persona | null {
  return lobby.agents.get(agentId)?.persona ?? lobby.directory?.get(agentId)?.persona ?? null;
}

const WORKING = new Set(["sending", "thinking", "tool_running"]);

export function isWorking(agent: Pick<Envelope, "state"> | undefined): boolean {
  return agent !== undefined && WORKING.has(agent.state);
}

/** How full the context of an agent is, in percent, or null if it does not say. */
export function contextUse(agent: Envelope): number | null {
  const context = agent.ext.context;
  const used = isRecord(context) ? context.used_percentage : undefined;
  return typeof used === "number" && Number.isFinite(used) ? Math.round(used) : null;
}

/**
 * Whether the context of an agent is full enough for the tired picture, as the bundled dashboard
 * decides it (docs/specs/faces.md). The number counts as sent, not rounded.
 */
export function isTired(agent: Envelope | undefined): boolean {
  if (agent === undefined) return false;
  const { session_capabilities: capabilities, context } = agent.ext;
  if (!isRecord(capabilities) || capabilities.supports_context_usage !== true) return false;
  const used = isRecord(context) ? context.used_percentage : undefined;
  return typeof used === "number" && Number.isFinite(used) && used >= 60;
}

/**
 * The state whose picture a face asks for. No persona has one for waiting for an answer, so that
 * takes the one of waiting for a permission.
 */
export function pictureState(state: string, tired: boolean): string {
  if (state === "waiting_question") return "waiting_permission";
  return tired && (state === "idle" || state === "waiting_input") ? "fatigued" : state;
}

/** What is known of a build, or null. See docs/specs/agent-software-version.md. */
export function buildWords(build: AgentBuild | undefined): string | null {
  const { version = "unknown", branch = null, revision = "unknown" } = build ?? {};
  const parts = [
    version === "unknown" || version === "untagged" ? version : `v${version}`,
    branch ?? "unknown",
    revision.slice(0, 7),
  ];
  return parts.filter((part) => part !== "unknown").join(" / ") || null;
}

const KEPT_MS = 3 * 60_000;

/**
 * The picture of a face of an agent's state of now: a request first, then the end of a turn that
 * is still kept, then tired, then the state (docs/specs/faces-after-a-turn.md).
 */
export function pictureOf(lobby: LobbyState | null, agent: Envelope): string {
  if (lobby !== null && carriesRequest(lobby, agent)) return "waiting_permission";
  const end = lobby?.ends.get(agent.agentId);
  if (end !== undefined && since(end.at) < KEPT_MS) return end.state;
  return pictureState(agent.state, isTired(agent));
}

export function modelOf(agent: Envelope): string | null {
  return typeof agent.ext.model === "string" ? agent.ext.model : null;
}

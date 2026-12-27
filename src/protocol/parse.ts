import type {
  AgentMarkers,
  DirectoryEntry,
  Envelope,
  Json,
  Marker,
  Matter,
  OperatorRequest,
  Persona,
  Room,
  StatusLine,
} from "./types";

export function isRecord(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const text = (value: unknown): value is string => typeof value === "string";
const filled = (value: unknown): value is string => text(value) && value !== "";
const textOrNull = (value: unknown): value is string | null => value === null || text(value);

function parsePersona(value: unknown): Persona | null {
  if (!isRecord(value) || !filled(value.id)) return null;
  return {
    id: value.id,
    // The directory of the server names only the id when the pack is gone.
    name: filled(value.name) ? value.name : value.id,
    spriteSet: filled(value.sprite_set) ? value.sprite_set : value.id,
  };
}

export function parseEnvelope(value: unknown): Envelope | null {
  if (!isRecord(value)) return null;
  if (!filled(value.agent_id) || !filled(value.type) || !text(value.ts) || !text(value.state)) {
    return null;
  }
  // The server writes some notices itself; they carry no persona of a pack.
  const persona = parsePersona(value.persona) ?? {
    id: value.agent_id,
    name: value.agent_id,
    spriteSet: value.agent_id,
  };
  return {
    agentId: value.agent_id,
    sessionId: filled(value.session_id) ? value.session_id : null,
    persona,
    displayName: filled(value.display_name) ? value.display_name : persona.name,
    ts: value.ts,
    seq: typeof value.seq === "number" ? value.seq : 0,
    type: value.type,
    state: value.state,
    payload: isRecord(value.payload) ? value.payload : {},
    ext: isRecord(value.ext) ? value.ext : {},
  };
}

export function parseRoom(value: unknown): Room | null {
  if (!isRecord(value) || !filled(value.id) || !textOrNull(value.name)) return null;
  return { id: value.id, name: value.name };
}

export function parseMatter(value: unknown): Matter | null {
  if (!isRecord(value)) return null;
  const { id, room_id, room_name, title, goal, opened_at, closed_at } = value;
  if (!filled(id) || !filled(room_id) || !textOrNull(room_name) || !filled(title)) return null;
  if (!textOrNull(goal) || !filled(opened_at) || !textOrNull(closed_at)) return null;
  return {
    id,
    roomId: room_id,
    roomName: room_name,
    title,
    goal,
    openedAt: opened_at,
    closedAt: closed_at,
  };
}

export function parseStatusLine(value: unknown): StatusLine | null {
  if (!isRecord(value) || typeof value.seq !== "number" || !text(value.updated_at)) return null;
  const base = { seq: value.seq, updatedAt: value.updated_at };
  if (value.cleared === true) return { ...base, head: null, truncated: false };
  if (!text(value.head)) return null;
  return { ...base, head: value.head, truncated: value.truncated === true };
}

function parseMarker(value: unknown): Marker | null {
  if (!isRecord(value) || !filled(value.id) || !filled(value.reason) || !text(value.updated_at)) {
    return null;
  }
  return { id: value.id, reason: value.reason, updatedAt: value.updated_at };
}

const REQUEST_KINDS: readonly string[] = [
  "permission",
  "question",
  "permission_recovery",
] satisfies OperatorRequest[];

export function parseMarkers(markers: unknown, requests: unknown): AgentMarkers {
  return {
    markers: list(markers).flatMap((row) => parseMarker(row) ?? []),
    requests: list(requests).flatMap((row) =>
      isRecord(row) && text(row.kind) && REQUEST_KINDS.includes(row.kind)
        ? (row.kind as OperatorRequest)
        : [],
    ),
  };
}

export function parseDirectoryEntry(value: unknown): DirectoryEntry | null {
  if (!isRecord(value)) return null;
  const persona = parsePersona(value.persona);
  if (persona === null) return null;
  return {
    persona,
    displayName: filled(value.display_name) ? value.display_name : persona.name,
  };
}

export function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

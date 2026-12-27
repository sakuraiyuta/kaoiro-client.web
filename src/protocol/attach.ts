/** What may be attached and how a file goes on the wire. See docs/specs/attachments.md. */
import { isRecord } from "./parse";
import type { Envelope, Kind, LobbyState } from "./types";

export const PIECE_BYTES = 64 * 1024;
/** The most that uploading leaves waiting in the socket. */
export const QUEUE_LIMIT_BYTES = 256 * 1024;
export const MAX_FILES = 10;
export const MAX_FILE_BYTES = 128 * 1024 * 1024;
/** From the first `attach_open` to the dispatch; the agent's computer keeps five minutes. */
export const UPLOAD_LIMIT_MS = 270_000;

export type Takes = ReadonlySet<Kind>;

const IMAGES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const TEXTS = [
  "application/json",
  "application/xml",
  "application/yaml",
  "application/x-yaml",
  "application/javascript",
  "application/typescript",
  "application/sql",
];
const OOXML = "application/vnd.openxmlformats-officedocument.";
const OFFICE = [
  `${OOXML}wordprocessingml.document`,
  `${OOXML}spreadsheetml.sheet`,
  `${OOXML}presentationml.presentation`,
];
/** Names of text files that browsers often give no type, or a wrong one. */
const TEXT_ENDINGS = "md txt log csv json yaml yml toml ts tsx js py ex exs clj rs go sh".split(
  " ",
);

export function kindOf(type: string): Kind | null {
  if (IMAGES.includes(type)) return "image";
  if (type.startsWith("text/") || TEXTS.includes(type)) return "text";
  if (type === "application/pdf") return "pdf";
  return OFFICE.includes(type) ? "office" : null;
}

/** The type a file is sent as. */
export function typeOf({ name, type }: { name: string; type: string }): string {
  if (kindOf(type) !== null) return type;
  const ending = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  return name.includes(".") && TEXT_ENDINGS.includes(ending) ? "text/plain" : type;
}

/** What the chooser of the system is asked for. */
export function accept(takes: Takes): string {
  const types: Record<Kind, readonly string[]> = {
    image: IMAGES,
    text: ["text/*", ...TEXTS, ...TEXT_ENDINGS.map((ending) => `.${ending}`)],
    pdf: ["application/pdf"],
    office: OFFICE,
  };
  return [...takes].flatMap((kind) => types[kind]).join(",");
}

/** What an envelope says that the agent takes; undefined if it does not say. */
export function namedTakes(envelope: Envelope): Takes | undefined {
  const capabilities = envelope.ext.session_capabilities;
  if (!isRecord(capabilities)) return undefined;
  const { supports_attachments: supports, attachment_types: listed } = capabilities;
  if (typeof supports !== "boolean") return undefined;
  if (!supports) return new Set();
  if (listed === undefined) return new Set(["image", "text", "pdf", "office"]);
  const kinds = Array.isArray(listed) ? listed : [];
  return new Set((["image", "text"] as const).filter((kind) => kinds.includes(kind)));
}

/** Envelopes that say nothing about the agent itself. */
const REPORTS = new Set([
  "attach_rejected",
  "instruction_rejected",
  "permission_request",
  "question_request",
]);

/**
 * The one rule for what may be attached: null while it is not known. See "What an
 * agent takes".
 */
export function takesOf(lobby: LobbyState | null, agentId: string): Takes | null {
  const agent = lobby?.agents.get(agentId);
  if (lobby === null || agent === undefined) return null;
  // What the latest report says belongs to an earlier session, if another was seen.
  if (lobby.sessions.get(agentId) !== agent.sessionId) return null;
  const named = namedTakes(agent);
  if (named !== undefined) return named;
  return REPORTS.has(agent.type) ? (lobby.takes.get(agentId)?.takes ?? null) : null;
}

/** The data of one `attach_chunk` frame: `<u32 length><id><u32 index><bytes>`. */
export function pieceData(id: string, index: number, bytes: Uint8Array): Uint8Array {
  const name = new TextEncoder().encode(id);
  const data = new Uint8Array(8 + name.length + bytes.length);
  const view = new DataView(data.buffer);
  view.setUint32(0, name.length);
  data.set(name, 4);
  view.setUint32(4 + name.length, index);
  data.set(bytes, 8 + name.length);
  return data;
}

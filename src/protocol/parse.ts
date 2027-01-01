import type {
  AgentBuild,
  AgentMarkers,
  Delivery,
  DirectoryEntry,
  Envelope,
  Host,
  HostReport,
  Json,
  LaunchEngine,
  LaunchModel,
  Marker,
  Matter,
  OperatorQuestion,
  OperatorRequest,
  Persona,
  QuestionContent,
  QuestionExchange,
  Room,
  SheetRow,
  SheetStep,
  StatusEntry,
  StatusLimit,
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
  const persona: Persona = parsePersona(value.persona) ?? {
    id: value.agent_id,
    name: value.agent_id,
    spriteSet: value.agent_id,
    placeholder: true,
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
  const lead = value.representative_agent_id;
  const room = { id: value.id, name: value.name };
  return lead === null || filled(lead) ? { ...room, lead } : room;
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

const STEP_STATES: readonly string[] = ["done", "active", "planned"] satisfies SheetStep["state"][];

/** A field that is absent if there is nothing to say, never null. */
const textOrAbsent = (value: unknown): value is string | undefined =>
  value === undefined || text(value);

function parseSheetStep(value: unknown): SheetStep | null {
  if (!isRecord(value)) return null;
  const { name, state, note } = value;
  if (!text(name) || !text(state) || !STEP_STATES.includes(state) || !textOrAbsent(note)) {
    return null;
  }
  return { name, state: state as SheetStep["state"], note: note ?? null };
}

/** The limits of the server are not checked again. */
export function parseSheetRow(value: unknown): SheetRow | null {
  if (!isRecord(value)) return null;
  const { agent_id, display_name, reported_at, revision, reached, next, course } = value;
  if (!filled(agent_id) || !text(display_name) || !text(reported_at) || !text(reached)) return null;
  if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 1) return null;
  if (!textOrAbsent(next) || !Array.isArray(course)) return null;
  const steps = course.flatMap((step) => parseSheetStep(step) ?? []);
  if (steps.length !== course.length) return null;
  return {
    agentId: agent_id,
    displayName: display_name,
    reportedAt: reported_at,
    revision,
    reached,
    next: next ?? null,
    course: steps,
  };
}

const DELIVERIES: readonly string[] = [
  "kept",
  "handed_over",
  "accepted",
  "impossible",
  "not_needed",
] satisfies Delivery[];
const QUESTION_STATES: readonly string[] = [
  "open",
  "answered",
  "withdrawn",
  "closed",
] satisfies OperatorQuestion["state"][];

const isDelivery = (value: unknown): value is Delivery => text(value) && DELIVERIES.includes(value);
const count = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 1;

function parseContent(value: unknown): QuestionContent | null {
  if (!isRecord(value) || typeof value.waiting !== "boolean") return null;
  const { decision, background, recommendation, meanwhile, needed_by, cost_of_change } = value;
  if (!text(decision) || !text(background) || !text(recommendation) || !text(meanwhile))
    return null;
  if (!textOrAbsent(needed_by) || !textOrAbsent(cost_of_change)) return null;
  const rows = value.options ?? [];
  if (!Array.isArray(rows)) return null;
  const options = rows.flatMap((row) =>
    isRecord(row) && text(row.label) && text(row.description)
      ? [{ label: row.label, description: row.description }]
      : [],
  );
  if (options.length !== rows.length) return null;
  if (value.order != null && (value.order !== true || options.length === 0)) return null;
  return {
    order: value.order === true,
    decision,
    background,
    recommendation,
    waiting: value.waiting,
    meanwhile,
    neededBy: needed_by ?? null,
    costOfChange: cost_of_change ?? null,
    options,
  };
}

function parseExchange(value: unknown): QuestionExchange | null {
  if (!isRecord(value)) return null;
  const { text: asked, reply, delivery } = value;
  if (!text(asked) || !textOrNull(reply) || !isDelivery(delivery)) return null;
  return { text: asked, reply, delivery };
}

export function completeOrder(value: unknown, size: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === size &&
    value.every((n) => count(n) && n <= size) &&
    new Set(value).size === size
  );
}

function parseAnswer(
  value: unknown,
  content: QuestionContent,
): OperatorQuestion["answer"] | undefined {
  if (value === null) return null;
  if (!isRecord(value) || !text(value.at) || !textOrNull(value.comment)) return undefined;
  const option = content.order ? null : value.option;
  if (option !== null && !count(option)) return undefined;
  const order = value.order ?? null;
  if (order !== null && (!content.order || !completeOrder(order, content.options.length)))
    return undefined;
  return { option, order, comment: value.comment, at: value.at };
}

function matterAtAsking(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value) || !filled(value.id)) return null;
  return filled(value.title) ? value.title : value.id;
}

export function parseOperatorQuestion(value: unknown): OperatorQuestion | null {
  if (!isRecord(value)) return null;
  const { id, agent_id, room_id, room_name, revision, asked_at, state } = value;
  if (!filled(id) || !filled(agent_id) || !filled(room_id) || !textOrNull(room_name)) return null;
  if (!count(revision) || !text(asked_at) || !text(state) || !QUESTION_STATES.includes(state)) {
    return null;
  }
  const { final_at, withdraw_reason, delivery } = value;
  if (!textOrNull(final_at) || !textOrNull(withdraw_reason)) return null;
  if (delivery !== null && !isDelivery(delivery)) return null;
  const content = parseContent(value.content);
  if (content === null) return null;
  const answer = parseAnswer(value.answer, content);
  const rows = value.exchanges ?? [];
  if (answer === undefined || !Array.isArray(rows)) return null;
  const exchanges = rows.flatMap((row) => parseExchange(row) ?? []);
  if (exchanges.length !== rows.length) return null;
  return {
    id,
    agentId: agent_id,
    roomId: room_id,
    roomName: room_name,
    revision,
    askedAt: asked_at,
    matter: matterAtAsking(value.matter),
    content,
    state: state as OperatorQuestion["state"],
    finalAt: final_at,
    withdrawReason: withdraw_reason,
    answer,
    delivery,
    exchanges,
  };
}

export function parseStatusLine(value: unknown): StatusLine | null {
  if (!isRecord(value) || typeof value.seq !== "number" || !text(value.updated_at)) return null;
  const base = { seq: value.seq, updatedAt: value.updated_at };
  if (value.cleared === true) return { ...base, head: null, truncated: false };
  if (!text(value.head)) return null;
  return { ...base, head: value.head, truncated: value.truncated === true };
}

export function parseStatusEntry(value: unknown): StatusEntry | null {
  if (!isRecord(value) || !count(value.seq) || !filled(value.updated_at)) return null;
  if (!textOrNull(value.text)) return null;
  return { seq: value.seq, updatedAt: value.updated_at, text: value.text };
}

export function parseStatusLimit({ retention: number, min, max }: Json): StatusLimit | null {
  return count(number) && count(min) && count(max) ? { number, min, max } : null;
}

export function parseBuild(value: unknown): AgentBuild | null {
  if (!isRecord(value) || !filled(value.build_version) || !filled(value.build_revision))
    return null;
  const { build_version: version, build_revision: revision, build_branch: branch } = value;
  return { version, revision, branch: filled(branch) ? branch : null };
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
  const rows = list(requests).filter(isRecord);
  const recovery = rows.find(({ kind }) => kind === "permission_recovery");
  const engine = recovery?.engine;
  return {
    markers: list(markers).flatMap((row) => parseMarker(row) ?? []),
    requests: rows.flatMap(({ kind }) =>
      text(kind) && REQUEST_KINDS.includes(kind) ? (kind as OperatorRequest) : [],
    ),
    ...(recovery &&
      (engine === "codex" || engine === "grok") && {
        recovery: {
          engine,
          ...("switch_axes" in recovery && { switchAxes: recovery.switch_axes }),
          gate: recovery.gate,
        },
      }),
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

/** The engines that kaoiro brings. Any other one has to say itself what it can do. */
export const BUNDLED = new Set(["claude-code", "codex", "antigravity", "grok", "muse"]);
/** Those of them whose models a host can read. */
const READABLE = new Set(["claude-code", "codex"]);

export function parseHost(value: unknown): Host | null {
  if (!isRecord(value) || !filled(value.host_id)) return null;
  const rows = list(value.engines).filter(isRecord);
  const ids = new Set(list(value.capabilities).filter(filled));
  return {
    id: value.host_id,
    personas: list(value.personas).flatMap((row) => parsePersona(row) ?? []),
    directories: [...new Set(list(value.cwd_allowlist).filter(filled))],
    engines: [...ids].flatMap((id) => parseEngine(id, rows) ?? []),
  };
}

function parseEngine(id: string, all: readonly Json[]): LaunchEngine | null {
  const rows = all.filter((row) => row.id === id);
  const row = rows[0];
  const bundled = BUNDLED.has(id);
  const operations = isRecord(row?.operations) ? row.operations : {};
  const startable = rows.length === 1 && operations.version === 1 && operations.spawn === true;
  if (!bundled && !startable) return null;
  const axes = bundled && isRecord(row?.launch_permission_axes) ? row.launch_permission_axes : {};
  const axis = (value: unknown) => (typeof value === "boolean" ? value : null);
  return {
    id,
    models: list(row?.models).flatMap((model) => parseLaunchModel(model) ?? []),
    sandbox: axis(axes.sandbox),
    approval: axis(axes.approval),
    readable: bundled ? READABLE.has(id) : operations.refresh_engine_catalog === true,
    ...(!bundled && operations.enumerate_sessions === true && operations.resume === true
      ? { continuesSessions: true }
      : {}),
  };
}

function parseLaunchModel(value: unknown): LaunchModel | null {
  if (!isRecord(value) || !filled(value.value)) return null;
  return {
    value: value.value,
    name: filled(value.display_name) ? value.display_name : value.value,
    efforts: [...new Set(list(value.effort_levels).filter(filled))],
  };
}

export function parseReport(value: Json): HostReport | null {
  if (typeof value.ok !== "boolean") return null;
  return { ok: value.ok, reason: filled(value.reason) ? value.reason : null, at: Date.now() };
}

export function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

export const revisionOf = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;

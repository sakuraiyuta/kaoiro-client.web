/** What can be chosen when an agent is started. See docs/specs/starting-agents.md. */
import type { Messages } from "../i18n/en";
import type { Outcome } from "../protocol/connection";
import { isRecord } from "../protocol/parse";
import type { Envelope, Host, Hosts, Json, LaunchEngine, Rooms } from "../protocol/types";
import { LOBBY } from "./desks";

export const CLAUDE = "claude-code";
export const MODES = [
  "default",
  "plan",
  "acceptEdits",
  "auto",
  "dontAsk",
  "bypassPermissions",
] as const;
export const SANDBOXES = ["read-only", "workspace-write", "danger-full-access"] as const;
export const APPROVALS = ["untrusted", "on-request", "never"] as const;

/** Null means that it has to be chosen; an empty text is the default of the engine. */
export interface Draft {
  host: string | null;
  persona: string | null;
  name: string;
  directory: string | null;
  engine: string | null;
  model: string | null;
  effort: string | null;
  mode: string | null;
  sandbox: string | null;
  /** Null only in a copy, where nothing is chosen for the person. */
  network: boolean | null;
  approval: string | null;
  prompt: string;
  room: string | null;
}

export type Choice = Exclude<keyof Draft, "name" | "network" | "prompt">;

const only = (values: readonly string[]) => (values.length === 1 ? values[0]! : null);

/** The first values below a host: what the person sees before choosing. */
export function hostValues(host: Host | undefined, lastDirectory: string | null): Partial<Draft> {
  const directories = host?.directories ?? [];
  const engine = only(host?.engines.map(({ id }) => id) ?? []);
  return {
    host: host?.id ?? null,
    persona: null,
    directory: directories.find((path) => path === lastDirectory) ?? only(directories),
    ...engineValues(host?.engines.find(({ id }) => id === engine)),
  };
}

export function engineValues(engine: LaunchEngine | undefined) {
  return {
    engine: engine?.id ?? null,
    model: "",
    effort: "",
    mode: engine?.id === CLAUDE ? "default" : null,
    sandbox: engine?.sandbox === true ? "workspace-write" : null,
    network: false,
    approval: engine?.approval === true ? "on-request" : null,
  };
}

export function firstDraft(
  hosts: Hosts | null,
  room: string,
  last: (host: string) => string | null,
) {
  const id = hosts?.incomplete === false ? only([...hosts.hosts.keys()]) : null;
  const host = id === null ? undefined : hosts?.hosts.get(id);
  const draft: Draft = {
    ...engineValues(undefined),
    host: null,
    persona: null,
    directory: null,
    name: "",
    prompt: "",
    room,
    ...(host === undefined ? {} : hostValues(host, last(host.id))),
  };
  return draft;
}

/** No permission. Nothing of it can be sent before the person chose it. */
export const OPEN = { mode: null, sandbox: null, network: null, approval: null } as const;

/** The first values below a host in a copy. Nothing is chosen that the other agent did not have. */
const OPEN_HOST = { persona: null, directory: null, ...engineValues(undefined), ...OPEN };

/** The draft after a choice. What depends on it starts again, in a copy without a permission. */
export function chosen(
  draft: Draft,
  field: Choice,
  value: string,
  hosts: Hosts | null,
  isCopy: boolean,
): Partial<Draft> {
  const host = hosts?.hosts.get(field === "host" ? value : (draft.host ?? ""));
  const open = isCopy ? OPEN : {};
  let below: Partial<Draft> = {};
  if (field === "host") below = isCopy ? OPEN_HOST : hostValues(host, directories.read(value));
  if (field === "engine") {
    below = { ...engineValues(host?.engines.find(({ id }) => id === value)), ...open };
  }
  // The kept effort is the persona's. A copy asks for none and keeps what it read.
  if (field === "persona" && !isCopy) below = { effort: "" };
  if (field === "model") below = { effort: "" };
  if (field === "sandbox") below = { network: isCopy ? null : false };
  return { ...below, [field]: value };
}

/** What each field offers now. A field that does not exist for this engine offers nothing. */
export function optionsOf(
  draft: Draft,
  hosts: Hosts | null,
  rooms: readonly string[],
): Record<Choice, readonly string[]> {
  const host = draft.host === null ? undefined : hosts?.hosts.get(draft.host);
  const engine = host?.engines.find(({ id }) => id === draft.engine);
  const model = engine?.models.find(({ value }) => value === draft.model);
  return {
    host: [...(hosts?.hosts.keys() ?? [])],
    persona: host?.personas.map(({ id }) => id) ?? [],
    directory: host?.directories ?? [],
    engine: host?.engines.map(({ id }) => id) ?? [],
    model: ["", ...(engine?.models.map(({ value }) => value) ?? [])],
    effort: ["", ...(model?.efforts ?? [])],
    mode: engine?.id === CLAUDE ? MODES : [],
    sandbox: engine?.sandbox === true ? SANDBOXES : [],
    approval: engine?.approval === true ? APPROVALS : [],
    room: rooms,
  };
}

const ORDER = ["host", "persona", "directory", "engine", "model", "effort"] as const;
const PERMISSIONS = ["mode", "sandbox", "approval"] as const;
const CHOICES: readonly Choice[] = [...ORDER, ...PERMISSIONS, "room"];

/** Fields whose value is not offered (any more), and those that have to be chosen. */
export function missing(draft: Draft, options: Record<Choice, readonly string[]>) {
  const gone = CHOICES.filter((field) => {
    const value = draft[field];
    return value !== null && !options[field].includes(value);
  });
  const open = CHOICES.filter((field) => {
    const exists = !(PERMISSIONS as readonly string[]).includes(field) || options[field].length > 0;
    return exists && draft[field] === null;
  });
  // The other two levels say themselves whether the network is used.
  const network = draft.sandbox === "workspace-write" && draft.network === null;
  return { gone, open, network };
}

/**
 * Of the choices that are not offered, those that a list says are gone. A list that has not
 * arrived, or was cut before the host or the desk, does not tell.
 */
export function withdrawn(
  draft: Draft,
  gone: readonly Choice[],
  hosts: Hosts | null,
  rooms: Rooms | null,
): readonly Choice[] {
  const listed = hosts?.hosts.has(draft.host ?? "") === true;
  const hostsTell = listed || hosts?.incomplete === false;
  return gone.filter((field) => (field === "room" ? rooms?.incomplete === false : hostsTell));
}

/**
 * The effort that the server keeps for each persona, by the reply to `launch_defaults`.
 * Whatever is not that means that nothing is kept.
 */
export function keptEfforts(outcome: Outcome): ReadonlyMap<string, string> {
  const defaults = outcome.kind === "done" ? outcome.reply.defaults : null;
  const rows = isRecord(defaults) ? Object.entries(defaults) : [];
  return new Map(rows.filter((row): row is [string, string] => typeof row[1] === "string"));
}

/** The request. Only for a draft in which nothing is missing. */
export function requestOf(draft: Draft, sessionId: string | null = null): Json {
  const name = draft.name.trim();
  const prompt = draft.prompt.trim();
  const { host, persona, directory, engine, model, effort, mode, sandbox, approval, room } = draft;
  return {
    host_id: host,
    persona,
    cwd: directory,
    engine,
    ...(name === "" ? {} : { name }),
    ...(model ? { model } : {}),
    ...(effort && !(sessionId !== null && engine === "muse") ? { effort } : {}),
    ...(mode === null ? {} : { permission_mode: mode }),
    ...(sandbox === null ? {} : { sandbox }),
    // For the other two levels the network follows from the level.
    ...(sandbox === "workspace-write" ? { network_access: draft.network } : {}),
    ...(approval === null ? {} : { approval }),
    ...(sessionId !== null
      ? { resume_session_id: sessionId }
      : prompt === ""
        ? {}
        : { initial_prompt: prompt }),
    ...(room === LOBBY ? {} : { room_id: room }),
  };
}

/** Values that kaoiro documents for hosts on which the sandbox is chosen. */
const FIXED_APPROVAL: Record<string, string> = { codex: "never", grok: "on-request" };

export type Axis =
  { kind: "chosen" } | { kind: "fixed"; value: string | null } | { kind: "unknown" };

/** The two axes of every engine but Claude Code. */
export function axesOf(engine: LaunchEngine): { sandbox: Axis; approval: Axis } {
  const axis = (chosen: boolean | null, value: string | null): Axis => {
    if (chosen === null) return { kind: "unknown" };
    return chosen ? { kind: "chosen" } : { kind: "fixed", value };
  };
  const known = Object.hasOwn(FIXED_APPROVAL, engine.id) ? FIXED_APPROVAL[engine.id]! : null;
  return {
    sandbox: axis(engine.sandbox, null),
    approval: axis(engine.approval, engine.sandbox === true ? known : null),
  };
}

/** Refusals that the server gives only before it writes anything. */
const BEFORE_WRITING = new Set([
  "not_connected",
  "forbidden",
  "missing_host_id",
  "invalid_host_id",
  "unknown_host",
  "invalid_persona",
  "unknown_persona",
  "invalid_name",
  "invalid_cwd",
  "cwd_not_allowed",
  "invalid_engine",
  "engine_not_supported",
  "unsupported_permission_switch",
  "invalid_approval",
  "invalid value: sandbox",
  "invalid value: network_access",
  "invalid value: approval",
  "invalid_payload",
  "payload_too_large",
  "already_running",
]);

export const leavesNothing = (reason: string) => BEFORE_WRITING.has(reason);

export { hostOf } from "../protocol/sessions";

/** Why an agent cannot be restored, restarted or switched now. */
export const waitWords = (wait: "restore" | "restart" | "switch", t: Messages["launch"]): string =>
  wait === "restart" ? t.restart.wait : wait === "switch" ? t.switchWait : t.restoreWait;

export type Permission =
  | { mode: string }
  | {
      sandbox: string | null;
      approval: string | null;
      /** Null if the agent does not say. */
      network: boolean | null;
      /** The engine keeps to it by itself; nothing around it does. */
      advisory: boolean;
    };

/** What an agent reports now about its permission, or null if it reports nothing. */
export function permissionOf(agent: Envelope): Permission | null {
  const { permission_mode: mode, permission, effective } = agent.ext;
  const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);
  if (text(mode) !== null) return { mode: mode as string };
  // With "mode" the two axes only restate a mode, and no sandbox keeps to them.
  if (!isRecord(permission) || permission.enforcement === "mode") return null;
  const sandbox = text(permission.sandbox);
  const approval = text(permission.approval);
  if (sandbox === null && approval === null) return null;
  const network = isRecord(effective) ? effective.network_access : null;
  return {
    sandbox,
    approval,
    network: typeof network === "boolean" ? network : null,
    advisory: permission.enforcement === "advisory",
  };
}

const KEY = "kaoiro-client-ng.directories";

/** The directory chosen last for each host, in this browser. */
export const directories = {
  read(host: string): string | null {
    const held = stored();
    const path = Object.hasOwn(held, host) ? held[host] : null;
    return typeof path === "string" ? path : null;
  },
  keep(host: string, path: string): void {
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...stored(), [host]: path }));
    } catch {
      // It is chosen again next time.
    }
  },
  /** For all hosts: the paths are of those machines. */
  forget(): void {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Nothing more can be done where the browser refuses its storage.
    }
  },
};

function stored(): Json {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return isRecord(value) ? value : {};
  } catch {
    return {};
  }
}

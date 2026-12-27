/** What a new agent is asked for when a team is copied. See docs/specs/copying-a-team.md. */
import { isRecord } from "../protocol/parse";
import type { Envelope, Hosts, Json, LobbyState } from "../protocol/types";
import { isPresent, LOBBY, modelOf, nameOf, personaOf } from "./desks";
import { axesOf, CLAUDE, hostOf, OPEN, optionsOf, type Choice, type Draft } from "./launch";

type Taken = Partial<Record<Choice, string | null>>;

/** What the client knows about an agent when the dialog opens. */
export interface Source {
  draft: Draft;
  /** Known, but not offered by the host now. */
  lost: Taken;
  /** The model and the effort that it has without having been started with them. */
  notCopied: { model: string | null; effort: string | null };
  /** Values of the agent for which the host takes no choice. */
  notAsked: { sandbox: string | null; approval: string | null };
  /** Where the permission is from. Null if it is not known. */
  permission: "asked" | "reported" | "failed" | "unknown" | null;
}

const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);
const record = (value: unknown): Json => (isRecord(value) ? value : {});
const flag = (value: unknown) => (typeof value === "boolean" ? value : null);

interface Known extends Pick<Draft, "mode" | "sandbox" | "network" | "approval"> {
  permission: Source["permission"];
}

function permissionOf(agent: Envelope, engine: string | null): Known {
  const { permission_mode, permission_control: control, permission, effective } = agent.ext;
  if (engine === CLAUDE) {
    const mode = text(permission_mode);
    return { ...OPEN, mode, permission: mode === null ? null : "reported" };
  }
  if (isRecord(control)) {
    // What was asked for last is not what a new agent should have if it did not work out.
    if (control.status === "failed" || control.status === "unknown") {
      return { ...OPEN, permission: control.status };
    }
    return { ...axes(record(control.requested), "asked") };
  }
  const reported = record(permission);
  if (reported.enforcement === "mode") return { ...OPEN, permission: null };
  const { network_access } = record(effective);
  return axes({ ...reported, network_access }, "reported");
}

function axes(from: Json, permission: "asked" | "reported"): Known {
  const sandbox = text(from.sandbox);
  const approval = text(from.approval);
  const network = sandbox === "workspace-write" ? flag(from.network_access) : null;
  const none = sandbox === null && approval === null;
  return { mode: null, sandbox, approval, network, permission: none ? null : permission };
}

/** A value of the agent if it was chosen at its start; else what it has instead. */
function launched(agent: Envelope, field: "model" | "effort") {
  const effective = record(agent.ext.effective);
  const value = text(effective[field]);
  if (value !== null && effective[`${field}_source`] === "launch") return { value, other: null };
  const now = field === "model" ? modelOf(agent) : text(agent.ext.effort);
  return { value: "", other: value ?? now };
}

export function sourceOf(lobby: LobbyState, agentId: string, hosts: Hosts): Source {
  const agent = lobby.agents.get(agentId);
  const present = agent !== undefined && isPresent(agent) ? agent : null;
  const persona = personaOf(lobby, agentId);
  const name = nameOf(lobby, agentId);
  const engine = present === null ? null : text(present.ext.engine);
  const known = present === null ? { ...OPEN, permission: null } : permissionOf(present, engine);
  const none = { value: "", other: null };
  const model = present === null ? none : launched(present, "model");
  const effort = present === null ? none : launched(present, "effort");
  const { permission, ...asked } = known;
  const draft: Draft = {
    host: hostOf(agentId),
    persona: persona?.id ?? null,
    name: name === persona?.name || name === agentId ? "" : name,
    directory: null,
    engine,
    model: model.value,
    effort: effort.value,
    prompt: "",
    room: LOBBY,
    ...asked,
  };

  const lost: Taken = {};
  const notAsked = { sandbox: null as string | null, approval: null as string | null };
  const host = hosts.hosts.get(draft.host!);
  const offered = host?.engines.find(({ id }) => id === engine);
  const of = offered === undefined ? null : axesOf(offered);
  for (const axis of ["sandbox", "approval"] as const) {
    if (offered?.id === CLAUDE || of?.[axis].kind === "chosen") continue;
    notAsked[axis] = draft[axis];
    draft[axis] = null;
  }
  if (draft.sandbox !== "workspace-write") draft.network = null;
  // From the top, since what is offered below depends on it.
  for (const field of ["host", "persona", "engine", "model", "effort", ...AXES] as const) {
    const value = draft[field];
    if (value === null || optionsOf(draft, hosts, [])[field].includes(value)) continue;
    if (field === "effort") {
      // It belongs to its model, and the engine has one of its own.
      effort.other = value;
      draft.effort = "";
    } else {
      lost[field] = value;
      draft[field] = null;
    }
  }
  const notCopied = { model: model.other, effort: effort.other };
  return { draft, lost, notCopied, notAsked, permission };
}

const AXES = ["mode", "sandbox", "approval"] as const;

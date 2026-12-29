/** What an agent says about its permission, and the request for another one. */
import { isRecord } from "../protocol/parse";
import type { Envelope, Json, PermissionRecovery } from "../protocol/types";
import { MODES, SANDBOXES } from "./launch";

/** From the narrowest to the widest, as the limits of the host count them. */
const APPROVALS = ["untrusted", "on-request", "local", "never"] as const;

export type Field = "mode" | "sandbox" | "network" | "approval";

/** A value of a field, and why it cannot be chosen. */
export interface Offer {
  value: string;
  no: "limit" | "grok" | null;
}

/** What an agent takes while it runs. A field that is not there cannot be changed here. */
export interface Abilities {
  /** Whether it has a mode, and not the axes. */
  isMode: boolean;
  fields: Partial<Record<Field, readonly Offer[]>>;
}

export type Wanted = Record<Field, string | null>;
export const NOTHING: Wanted = { mode: null, sandbox: null, network: null, approval: null };

const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);

function upTo(values: readonly string[], max: unknown): readonly Offer[] | undefined {
  const limit = values.indexOf(max as string);
  if (limit < 0) return undefined;
  return values.map((value, at) => ({ value, no: at > limit ? "limit" : null }));
}

/** The limit of the approval counts only with a list of values that contains it. */
function approvals(axis: Json): readonly Offer[] | undefined {
  const offers = upTo(APPROVALS, axis.max);
  if (!("values" in axis)) return offers;
  const { values, max } = axis;
  if (!Array.isArray(values) || !values.includes(max)) return undefined;
  const isKnown = values.every((value) => (APPROVALS as readonly unknown[]).includes(value));
  if (!isKnown || new Set(values).size < values.length) return undefined;
  return offers?.filter(({ value }) => values.includes(value));
}

/** Grok does not take the middle level without the network. */
function networks(max: unknown, isGrok: boolean): readonly Offer[] | undefined {
  if (typeof max !== "boolean") return undefined;
  return [
    { value: "on", no: max ? null : "limit" },
    { value: "off", no: isGrok ? "grok" : null },
  ];
}

/** Null if the newest state of the agent does not name its abilities. */
export function abilitiesOf({ ext }: Envelope, recovery?: PermissionRecovery): Abilities | null {
  const fromRow = usesRecoveryMetadata(ext, recovery);
  const capabilities = fromRow
    ? {
        supports_permission_switch: true,
        ...("switchAxes" in recovery && { permission_switch_axes: recovery.switchAxes }),
      }
    : ext.session_capabilities;
  const { permission, permission_control: control } = ext;
  if (!isRecord(capabilities)) return null;
  const constraints = isRecord(control) ? control.constraints : null;
  const isMode =
    capabilities.supports_permission_mode_switch === true &&
    [permission, constraints].every(
      (one) => !isRecord(one) || one.enforcement === undefined || one.enforcement === "mode",
    );
  if (isMode) return { isMode, fields: { mode: MODES.map((value) => ({ value, no: null })) } };
  if (capabilities.supports_permission_switch !== true) return { isMode, fields: {} };
  const isGrok = (fromRow ? recovery.engine : ext.engine) === "grok";
  if (!("permission_switch_axes" in capabilities)) {
    const sandbox = upTo(SANDBOXES, SANDBOXES.at(-1));
    return { isMode, fields: { sandbox, network: networks(true, isGrok) } };
  }
  const axes = isRecord(capabilities.permission_switch_axes)
    ? capabilities.permission_switch_axes
    : {};
  const axis = (name: string): Json => (isRecord(axes[name]) ? axes[name] : {});
  return {
    isMode,
    fields: {
      sandbox: upTo(SANDBOXES, axis("sandbox").max),
      network: networks(axis("network_access").max, isGrok),
      approval: approvals(axis("approval")),
    },
  };
}

/** The fields that are shown. The other two levels say themselves whether the network is used. */
export function shownFields({ fields }: Abilities, wanted: Wanted): readonly Field[] {
  const all = ["mode", "sandbox", "network", "approval"] as const;
  return all.filter(
    (field) =>
      fields[field] !== undefined &&
      (field !== "network" || (fields.sandbox !== undefined && wanted.sandbox === MIDDLE)),
  );
}

/** The level at which the network is a question of its own. */
export const MIDDLE = "workspace-write";

/** What the person chose, or null while something of it is missing or not offered. */
export function requestFor(abilities: Abilities, wanted: Wanted): Json | null {
  const shown = shownFields(abilities, wanted);
  const isChosen = (field: Field) =>
    abilities.fields[field]?.some(({ value, no }) => value === wanted[field] && no === null);
  if (shown.length === 0 || !shown.every(isChosen)) return null;
  const { mode, sandbox, network, approval } = wanted;
  return {
    ...(shown.includes("mode") ? { mode } : {}),
    ...(shown.includes("sandbox") ? { sandbox } : {}),
    ...(shown.includes("network") ? { network_access: network === "on" } : {}),
    ...(shown.includes("approval") ? { approval } : {}),
  };
}

/** The axes as an agent reports them. Null is what it does not say. */
export interface Axes {
  sandbox: string | null;
  approval: string | null;
  network: boolean | null;
  /** The engine keeps to it by itself; no sandbox does. */
  advisory: boolean;
}

export interface Setting {
  requested: Axes;
  status: string;
  reason: string | null;
}

const flag = (value: unknown) => (typeof value === "boolean" ? value : null);

/** The setting that was reported last and what is in force. Null if nothing is said of it. */
export function reportOf({ ext }: Envelope): { setting: Setting; inForce: Axes | null } | null {
  const { permission_control: control } = ext;
  if (!isRecord(control)) return null;
  const { requested, constraints, effective, status, reason } = control;
  const wanted = isRecord(requested) ? requested : {};
  const sandbox = text(wanted.sandbox);
  const found = isRecord(effective) && isRecord(effective.permission) ? effective.permission : null;
  return {
    setting: {
      requested: {
        sandbox,
        approval: text(wanted.approval),
        // At the other two levels the stored value means nothing.
        network: sandbox === MIDDLE ? flag(wanted.network_access) : null,
        advisory: isRecord(constraints) && constraints.enforcement === "advisory",
      },
      status: text(status) ?? "",
      reason: text(reason),
    },
    inForce:
      found === null
        ? null
        : {
            sandbox: text(found.sandbox),
            approval: text(found.approval),
            network: flag((effective as Json).network_access),
            advisory: found.enforcement === "advisory",
          },
  };
}

/** The row supplies limits only for a report that omitted both kinds of metadata. */
function usesRecoveryMetadata(
  ext: Json,
  recovery: PermissionRecovery | undefined,
): recovery is PermissionRecovery {
  return recovery !== undefined && !("engine" in ext) && !("session_capabilities" in ext);
}

export const revisionOf = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;

const failureReasons = ["observation_unavailable", "policy_mismatch", "approval_policy_mismatch"];

/** An operator can reapply only the requested values of a current Codex block. */
export function reapplyOf(
  ext: Json,
  row: PermissionRecovery | undefined,
  abilities: Abilities | null,
) {
  if (row?.engine !== "codex" || abilities === null || abilities.isMode) return null;
  if (ext.engine !== "codex" && !usesRecoveryMetadata(ext, row)) return null;
  const control = ext.permission_control;
  if (!isRecord(control) || "rolled_back_to" in control) return null;
  const { status, requested, reason } = control;
  const revision = revisionOf(control.revision);
  const blocked =
    status === "unknown"
      ? text(reason) !== null
      : status === "failed" && failureReasons.includes(text(reason) ?? "");
  if (!blocked || revision === null || !isRecord(requested)) return null;
  const { sandbox, network, approval } = abilities.fields;
  if (approval && !sandbox && !network) {
    const value = APPROVALS.find((value) => value === requested.approval);
    return value === undefined ? null : { patch: { approval: value }, revision };
  }
  const value = SANDBOXES.find((value) => value === requested.sandbox);
  if (value === undefined || typeof requested.network_access !== "boolean") return null;
  return { patch: { sandbox: value, network_access: requested.network_access }, revision };
}

export function grokRecoveryGate(ext: Json, row: PermissionRecovery | undefined) {
  if (row?.engine !== "grok") return null;
  const fromRow = usesRecoveryMetadata(ext, row);
  const gate = fromRow ? row.gate : ext.permission_gate;
  if (!isRecord(gate) || revisionOf(gate.revision) === null) return null;
  if (!fromRow && (gate.status !== "blocked" || text(gate.since) === null)) return null;
  return { reason: text(gate.reason), overLimit: gate.step === "next_over_ceiling" };
}

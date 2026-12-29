/** What an agent says about its model, effort and session. Missing means "cannot". */
import { isRecord, list } from "../protocol/parse";
import type { Envelope, Json } from "../protocol/types";

export interface ModelChoice {
  value: string;
  name: string;
}

export type ResetMode = "new" | "clear";

export interface SwitchError {
  setting: "model" | "effort";
  requested: string;
  reason: string;
  rolledBackTo: string | null;
}

const text = (value: unknown): string | null => (typeof value === "string" ? value : null);
const record = (value: unknown): Json => (isRecord(value) ? value : {});
const capabilities = (agent: Envelope) => record(agent.ext.session_capabilities);

/** The models the agent offers; of two rows with one value the first counts. */
function catalog(agent: Envelope): Json[] {
  const rows = new Map<string, Json>();
  for (const row of list(agent.ext.models)) {
    if (!isRecord(row) || !text(row.display_name)) continue;
    const value = text(row.value);
    if (value !== null && !rows.has(value)) rows.set(value, row);
  }
  return [...rows.values()];
}

export function modelChoices(agent: Envelope): readonly ModelChoice[] {
  if (capabilities(agent).supports_model_switch !== true) return [];
  return catalog(agent).map((row) => ({
    value: row.value as string,
    name: row.display_name as string,
  }));
}

export const reportedModel = (agent: Envelope) =>
  text(agent.ext.pending_model) ?? text(agent.ext.model);

export const reportedEffort = (agent: Envelope) =>
  text(agent.ext.pending_effort) ?? currentEffort(agent);

export function matchesModel(agent: Envelope, choice: string, model = reportedModel(agent)) {
  return (
    model === choice ||
    catalog(agent).some(
      (row) => row.value === choice && row.resolved_model === model && model !== null,
    )
  );
}

export function effortChoices(agent: Envelope, model?: string): readonly string[] {
  return effortCatalog(agent, model) ?? [];
}

/** Null until the agent gives the levels available for this model. */
export function effortCatalog(
  agent: Envelope,
  model = reportedModel(agent) ?? "default",
): readonly string[] | null {
  if (capabilities(agent).supports_effort_switch !== true) return null;
  const rows = catalog(agent);
  // A lone "default" is what an agent says before it knows its models.
  if (rows.length === 1 && rows[0]!.value === "default") return null;
  const exact = rows.find((row) => row.value === model);
  const matches = exact ? [exact] : rows.filter((row) => row.resolved_model === model);
  if (!matches.length || matches.some((row) => !Array.isArray(row.effort_levels))) return null;
  // Several names can stand for one model; only what all of them offer counts.
  const levels = matches.map((row) => list(row.effort_levels).filter((level) => !!text(level)));
  const [first = [], ...rest] = levels;
  const shared = first.filter((level) => rest.every((other) => other.includes(level)));
  return [...new Set(shared)] as string[];
}

export function currentEffort(agent: Envelope): string | null {
  return text(record(agent.ext.effective).effort) ?? text(agent.ext.effort);
}

export function resetModes(agent: Envelope): readonly ResetMode[] {
  const caps = capabilities(agent);
  if (caps.supports_session_reset !== true) return [];
  return (["new", "clear"] as const).filter((mode) =>
    list(caps.session_reset_modes).includes(mode),
  );
}

export function switchError(agent: Envelope): SwitchError | null {
  const error = record(agent.ext.switch_error);
  const { kind, requested, reason } = error;
  if ((kind !== "model" && kind !== "effort") || !text(requested) || !text(reason)) return null;
  return {
    setting: kind,
    requested: requested as string,
    reason: reason as string,
    rolledBackTo: text(error.rolled_back_to),
  };
}

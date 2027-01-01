import { isRecord, revisionOf } from "./parse";
import type { LobbyState } from "./types";

const EARLY = ["fold", "steer", "hook", "none"] as const;
const YIELD = ["tool_boundary", "none"] as const;

export function deliveryPolicy(value: unknown) {
  if (!isRecord(value)) return null;
  const { policy, confirmed, pending, wrapper_support: support, mechanisms } = value;
  const revision = revisionOf(value.revision) || null;
  const applied = revisionOf(value.applied_revision) || null;
  if (
    (policy !== "on" && policy !== "off" && policy !== "unknown") ||
    (policy !== "unknown" && revision === null) ||
    (value.applied_revision !== undefined && applied === null) ||
    typeof confirmed !== "boolean" ||
    typeof pending !== "boolean" ||
    typeof support !== "boolean"
  )
    return null;
  const modes = isRecord(mechanisms) ? mechanisms : {};
  const fromOperator = EARLY.find((mode) => mode === modes.operator_early);
  const fromAgent = EARLY.find((mode) => mode === modes.inter_agent_early);
  const stop = YIELD.find((mode) => mode === modes.inter_agent_yield);
  const abilities = fromOperator && fromAgent && stop ? { fromOperator, fromAgent, stop } : null;
  return {
    policy: policy as "on" | "off" | "unknown",
    revision: policy === "unknown" ? null : revision,
    support,
    abilities,
    applied:
      confirmed && !pending && revision !== null && policy !== "unknown" && revision === applied,
  };
}

export function withDeliveryPolicy(state: LobbyState, id: string, view: DeliveryView | null) {
  const before = state.deliveryPolicies.get(id);
  if (view?.revision != null && before?.revision != null && view.revision < before.revision)
    return state;
  return { ...state, deliveryPolicies: new Map(state.deliveryPolicies).set(id, view) };
}

export type DeliveryView = NonNullable<ReturnType<typeof deliveryPolicy>>;

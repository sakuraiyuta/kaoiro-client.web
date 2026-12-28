/** How `ext.rate_limits` is read. See docs/specs/usage-limits.md. */
import { isRecord } from "../protocol/parse";
import type { Json } from "../protocol/types";

export type UsageState = "over" | "used" | "nearly" | "normal";

export interface UsageWindow {
  key: string;
  state: UsageState;
  /** Percent, rounded, 0 to 100, or null if not known. */
  share: number | null;
  /** In milliseconds, or null if not known. */
  reset: number | null;
}

/** The weekly windows of one model that have their own place in the order. */
const MODEL_WEEKS = ["seven_day_opus", "seven_day_sonnet"];
const SCOPED = /^seven_day_[a-z][a-z0-9]{0,21}$/;

/** The windows of an agent in the order of the spec, as they are at `now`. */
export function usageOf(rateLimits: unknown, now: number): UsageWindow[] {
  const raw = isRecord(rateLimits) ? rateLimits : {};
  const scoped = Object.keys(raw)
    .filter((key) => SCOPED.test(key) && !MODEL_WEEKS.includes(key))
    .sort();
  const keys = ["five_hour", "seven_day", ...scoped, ...MODEL_WEEKS, "overage"];
  return keys.flatMap((key) => {
    const value = raw[key];
    if (isRecord(value)) return [windowOf(key, value, now)];
    // The week is always there, so that its absence reads as pending.
    return key === "seven_day" ? [windowOf(key, {}, now)] : [];
  });
}

/** The window of the mark of a seat, or null. */
export function markOf(windows: readonly UsageWindow[]): UsageWindow | null {
  let mark: UsageWindow | null = null;
  for (const window of windows) {
    if (MODEL_WEEKS.includes(window.key) || window.key === "overage") continue;
    if (window.state !== "used" && window.state !== "nearly") continue;
    if (mark === null || rank(window) > rank(mark)) mark = window;
  }
  return mark;
}

/** How full the bar of a line is, or null for a line without a bar. */
export function barOf({ key, state, share, reset }: UsageWindow): number | null {
  if (state === "over") return 0;
  const silent = state === "normal" && share === null && reset === null;
  return silent && key === "seven_day" ? null : (share ?? 0);
}

// Used up first, then the larger share, then a share that is not known.
const rank = ({ state, share }: UsageWindow) => (state === "used" ? 101 : (share ?? -1));

function windowOf(key: string, value: Json, now: number): UsageWindow {
  const share = shareOf(value.utilization);
  const reset = resetOf(value.resets_at);
  let state: UsageState = "normal";
  if (reset !== null && reset < now) state = "over";
  else if (value.status === "rejected") state = "used";
  else if ((share !== null && share >= 80) || value.status === "allowed_warning") {
    state = "nearly";
  }
  return { key, state, share, reset };
}

function shareOf(used: unknown): number | null {
  if (typeof used !== "number" || !Number.isFinite(used)) return null;
  // Up to 1 it is a fraction.
  const percent = used <= 1 ? used * 100 : used;
  return Math.min(100, Math.max(0, Math.round(percent)));
}

function resetOf(at: unknown): number | null {
  if (typeof at !== "number" || !Number.isFinite(at)) return null;
  const ms = at < 1e12 ? at * 1000 : at;
  return Number.isNaN(new Date(ms).getTime()) ? null : ms;
}

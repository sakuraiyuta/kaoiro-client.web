import { i18n } from "../i18n/index.svelte";
import type { Envelope } from "../protocol/types";
import { now } from "./clock.svelte";
import { isPresent } from "./desks";
import { limitLevel, type Level } from "./levels";
import { markOf, usageOf, type UsageWindow } from "./usage";

export function windowName(key: string): string {
  const t = i18n.t.limits;
  if (key === "five_hour") return t.fiveHour;
  if (key === "seven_day") return t.week;
  if (key === "overage") return t.extra;
  const model = key.slice("seven_day_".length);
  return t.weekOf(model.charAt(0).toUpperCase() + model.slice(1));
}

/** The words of a line of the page, after the name and the bar. */
export function lineWords({ key, state, share, reset }: UsageWindow): string {
  const t = i18n.t.limits;
  if (state === "over") return t.over;
  const known = [
    ...(share === null ? [] : [t.share(share)]),
    ...(reset === null ? [] : [t.resets(i18n.dayTime(reset))]),
  ];
  if (state !== "normal") return [t[state], ...known].join(" · ");
  if (known.length > 0) return known.join(" · ");
  return key === "seven_day" ? t.noData : t.notKnown;
}

/** The mark of an agent for its seat and, on a phone, the head of its page. */
export function seatMark(
  agent: Envelope | undefined,
  operator: boolean,
): { words: string; level: Level } | null {
  if (!operator || agent === undefined || !isPresent(agent)) return null;
  const mark = markOf(usageOf(agent.ext.rate_limits, now()));
  if (mark === null) return null;
  const t = i18n.t.limits;
  let what = mark.share === null ? t.markNearly : t.share(mark.share);
  if (mark.state === "used") what = t.markUsed;
  return { words: t.mark(windowName(mark.key), what), level: limitLevel(mark.state) };
}

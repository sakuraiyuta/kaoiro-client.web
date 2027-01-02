import { now } from "../ui/clock.svelte";
import { en, type Messages } from "./en";
import { ja } from "./ja";

export type Locale = "en" | "ja";
const KEY = "kaoiro-client-ng.locale";
const TABLES: Record<Locale, Messages> = { en, ja };

function initial(): Locale {
  const stored = safeGet();
  if (stored === "en" || stored === "ja") return stored;
  return navigator.language.toLowerCase().startsWith("ja") ? "ja" : "en";
}

function safeGet(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

let current = $state<Locale>(initial());

export const i18n = {
  get locale(): Locale {
    return current;
  },
  set locale(value: Locale) {
    current = value;
    try {
      localStorage.setItem(KEY, value);
    } catch {
      // The choice lasts for this page.
    }
  },
  /** The messages in the chosen language. */
  get t(): Messages {
    return TABLES[current];
  },
  time(at: number | string, timeZone?: string): string {
    return format(at, { hour: "2-digit", minute: "2-digit", timeZone });
  },
  /** A time with its month and day, also today. */
  dayTime(at: number): string {
    return format(at, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  },
  /** The time, with the day unless it is today. */
  moment(at: number | string): string {
    return isToday(at) ? i18n.time(at) : `${i18n.day(at)} ${i18n.time(at)}`;
  },
  /** As `moment`, with few letters for the day, for a line that must not wrap. */
  shortMoment(at: string): string {
    return isToday(at) ? i18n.time(at) : i18n.dayTime(Date.parse(at));
  },
  day(at: number | string): string {
    return format(at, { month: "long", day: "numeric", weekday: "short" });
  },
  year(at: number | string, timeZone: string): string {
    return format(at, { year: "numeric", timeZone });
  },
  /** The day in few letters, with its year if that is not `year`. */
  shortDay(at: string, timeZone: string, year: string): string {
    return format(at, {
      timeZone,
      year: i18n.year(at, timeZone) === year ? undefined : "numeric",
      // In English 1/2 could be two different days.
      month: current === "en" ? "short" : "numeric",
      day: "numeric",
    });
  },
  /** The zone of this device. Chrome counts one without a region as UTC, but refuses its name. */
  deviceZone(): string {
    const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
    return timeZone === "Etc/Unknown" ? "UTC" : timeZone;
  },
  /** The name of a time zone that holds in summer and in winter. */
  zone(timeZone: string): string {
    const options = { timeZone, timeZoneName: "longGeneric" } as const;
    const parts = new Intl.DateTimeFormat(current, options).formatToParts();
    return parts.find(({ type }) => type === "timeZoneName")!.value;
  },
  /** A date that can be years ago. */
  date(at: number | string): string {
    return format(at, { year: "numeric", month: "short", day: "numeric" });
  },
  /** The reason with which the agent's computer refused files, in words. */
  refusedFiles(code: string): string {
    const { attach, unknownReason } = TABLES[current];
    return Object.hasOwn(attach.agent, code) ? attach.agent[code]! : unknownReason(code);
  },
  /** The reason of a refusal in words. */
  reason(code: string): string {
    const { reasons, unknownReason } = TABLES[current];
    return Object.hasOwn(reasons, code) ? reasons[code]! : unknownReason(code);
  },
};

/** Asked of the one clock, so that what a page left open shows follows the day. */
function isToday(at: number | string): boolean {
  return new Date(at).toDateString() === new Date(now()).toDateString();
}

function format(at: number | string, options: Intl.DateTimeFormatOptions): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(current, options).format(date);
}

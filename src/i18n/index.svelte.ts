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
  time(at: number | string): string {
    return format(at, { hour: "2-digit", minute: "2-digit" });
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
    const today = new Date(at).toDateString() === new Date().toDateString();
    return today ? i18n.time(at) : `${i18n.day(at)} ${i18n.time(at)}`;
  },
  day(at: number | string): string {
    return format(at, { month: "long", day: "numeric", weekday: "short" });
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

function format(at: number | string, options: Intl.DateTimeFormatOptions): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(current, options).format(date);
}

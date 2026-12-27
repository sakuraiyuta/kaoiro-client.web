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
  time(at: number): string {
    return new Intl.DateTimeFormat(current, { hour: "2-digit", minute: "2-digit" }).format(at);
  },
};

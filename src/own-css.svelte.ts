/** What the page does with a person's own CSS. See docs/specs/own-css.md. */
import { KEY, marked, sheetOf } from "./own-css";

const LIMIT = 100_000;

/** What became of a press: a word of the dialog, or the length of a text that is too long. */
export type Outcome = "applied" | "removed" | "notKept" | "cannotApply" | number;

export class OwnCss {
  /** From the address that the page was loaded with, until a press succeeds. */
  off = $state(marked(location.search));
  /** A text was kept when the page was loaded; only until a press succeeds is it asked for. */
  readonly kept: boolean;
  /** What is written on this page and not applied. */
  draft: string | null = null;
  readonly #storage;

  constructor(storage: Storage | null) {
    this.#storage = storage;
    this.kept = this.read() !== "";
  }

  read(): string {
    try {
      return this.#storage?.getItem(KEY) ?? "";
    } catch {
      return "";
    }
  }

  apply(css: string): Outcome {
    if (css.length > LIMIT) return css.length;
    let sheet;
    try {
      sheet = sheetOf(css);
    } catch {
      return "cannotApply";
    }
    if (!this.#keep(css)) return "notKept";
    this.draft = null;
    this.#show(css === "" ? [] : [sheet]);
    return css === "" ? "removed" : "applied";
  }

  /** The field keeps its text, which is from now on written and not applied. */
  useDefault(field: string): Outcome {
    if (!this.#keep("")) return "notKept";
    this.draft = field;
    this.#show([]);
    return "removed";
  }

  #keep(css: string): boolean {
    if (this.#storage === null) return false;
    try {
      if (css === "") this.#storage.removeItem(KEY);
      else this.#storage.setItem(KEY, css);
      return true;
    } catch {
      return false;
    }
  }

  /** The page shows what was chosen, so a mark in the address of this moment goes out. */
  #show(sheets: CSSStyleSheet[]): void {
    document.adoptedStyleSheets = sheets;
    this.off = false;
    // "Back" can lead to an entry that still has the mark, after an earlier success.
    if (!marked(location.search)) return;
    const url = new URL(location.href);
    // Pair by pair, so that the rest of the query keeps its form. The "?" that is put before a
    // pair, and before the rest, is the separator: one that a name begins with stays.
    const rest = url.search
      .slice(1)
      .split("&")
      .filter((pair) => !new URLSearchParams(`?${pair}`).has("own-css"))
      .join("&");
    url.search = rest && `?${rest}`;
    history.replaceState(history.state, "", url);
  }
}

/** A person's own CSS for this browser. See docs/specs/own-css.md. */
export const KEY = "kaoiro-client-ng.css";

/** The address asks for the page without it. */
export const marked = (search: string) => new URLSearchParams(search).get("own-css") === "off";

/** A sheet of the text. Throws in a browser without constructed style sheets. */
export function sheetOf(css: string): CSSStyleSheet {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  return sheet;
}

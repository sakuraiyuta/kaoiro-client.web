/** A classic script in the head: the own look is there before the client is read. */
import { KEY, marked, sheetOf } from "./own-css";

try {
  const css = marked(location.search) ? null : localStorage.getItem(KEY);
  if (css) document.adoptedStyleSheets = [sheetOf(css)];
} catch {
  // The client opens with its own look.
}

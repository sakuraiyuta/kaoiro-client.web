import DOMPurify from "dompurify";
import { Marked, type Token } from "marked";

/** Longer texts and deeper nesting are shown as plain text: parsing them can stall the page. */
const MAX_LENGTH = 100_000;
const MAX_DEPTH = 32;

const marked = new Marked({ async: false, breaks: true, gfm: true });
// HTML in the text is shown as it was written and never read as markup. An image is
// named by its alternative text.
marked.use({
  renderer: {
    html: ({ text }) => escape(text),
    image: ({ text }) => escape(text),
  },
});

const ALLOWED_TAGS =
  "a blockquote br code del em h1 h2 h3 h4 h5 h6 hr li ol p pre strong table tbody td th thead tr ul".split(
    " ",
  );

/**
 * Markdown of an agent as safe HTML, or null if it has to be shown as plain text.
 * The text is untrusted: only the tags above survive, and only links have an attribute.
 */
export function renderMarkdown(text: string): string | null {
  if (text.length > MAX_LENGTH) return null;
  try {
    const tokens = marked.lexer(text);
    if (depth(tokens) > MAX_DEPTH) return null;
    const fragment = DOMPurify.sanitize(marked.parser(tokens), {
      ALLOWED_TAGS,
      ALLOWED_ATTR: ["href", "start"],
      ALLOW_DATA_ATTR: false,
      ALLOW_ARIA_ATTR: false,
      RETURN_DOM_FRAGMENT: true,
    });
    if (fragment === null) return null;
    for (const link of fragment.querySelectorAll("a")) secure(link);
    const holder = document.createElement("div");
    holder.append(fragment);
    return holder.innerHTML;
  } catch {
    return null;
  }
}

function escape(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function secure(link: HTMLAnchorElement): void {
  const href = link.getAttribute("href") ?? "";
  // Only a complete address. A relative one would lead into this client, and "https:x"
  // is relative on a page that is served over https.
  if (!/^(https?:\/\/[^/]|mailto:[^@?#\s]+@[^@?#\s]+(\?|$))/i.test(href) || !URL.canParse(href)) {
    link.replaceWith(...link.childNodes);
    return;
  }
  link.target = "_blank";
  link.rel = "noopener noreferrer";
}

function depth(tokens: readonly Token[]): number {
  let deepest = 0;
  for (const token of tokens) {
    const inner = "tokens" in token && Array.isArray(token.tokens) ? depth(token.tokens) : 0;
    const items = token.type === "list" ? depth(token.items as Token[]) : 0;
    const own = token.type === "list" || token.type === "blockquote" ? 1 : 0;
    deepest = Math.max(deepest, own + Math.max(inner, items));
  }
  return deepest;
}

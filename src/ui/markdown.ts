import DOMPurify from "dompurify";
import { Marked, type Token } from "marked";
import { SERVER } from "../config";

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

/** Only a complete address: a relative one would lead into this client. */
const WEB = /^https?:\/\/[^/]/i;
/** A mail link by its shape alone; whether the address exists is not judged. */
const MAIL = /^mailto:([a-z0-9.!$&'*+\-/=^_`{|}~]+@[a-z0-9.-]+)$/i;

/**
 * Markdown of an agent as safe HTML, or null if it has to be shown as plain text.
 * The text is untrusted: only the tags above survive, only links have an attribute,
 * and what stands after a link to say where it leads is made here.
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

/** The text of one paragraph without it, for inside a heading; null for any other. */
export function inlineMarkdown(text: string): string | null {
  const holder = document.createElement("template");
  holder.innerHTML = renderMarkdown(text) ?? "";
  const { childElementCount, firstElementChild: first } = holder.content;
  return childElementCount === 1 && first?.localName === "p" ? first.innerHTML : null;
}

function escape(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** See "Links in agent text" in docs/specs/connection.md. */
function secure(link: HTMLAnchorElement): void {
  const target = destination(link.getAttribute("href") ?? "");
  // A link without a visible character cannot be seen, so it is none.
  if (target === null || link.textContent.trim() === "") {
    link.replaceWith(...link.childNodes);
    return;
  }
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  // The destination may go unsaid only where the text is one plain piece that says it.
  const [first, ...more] = link.childNodes;
  const plain = first?.nodeType === Node.TEXT_NODE && more.length === 0 ? first.textContent : null;
  if (plain !== null && /^[!-~]+$/.test(plain) && target.isSaidBy(plain)) return;
  const where = document.createElement("span");
  where.className = "where";
  where.dir = "ltr";
  where.textContent = `(${target.where})`;
  link.after(" ", where);
}

interface Destination {
  where: string;
  isSaidBy: (text: string) => boolean;
}

/** A web address that can be shown as its own link. */
export function externalWebAddress(href: string): boolean {
  return /^[!-~]+$/.test(href) && WEB.test(href) && destination(href) !== null;
}

/** Where an address leads, or null if it gets no link. */
function destination(href: string): Destination | null {
  const address = MAIL.exec(href)?.[1];
  if (address !== undefined) return { where: address, isSaidBy: (text) => text === address };
  if (!WEB.test(href) || !URL.canParse(href)) return null;
  const url = new URL(href);
  // The page that approves a login is on the server. Scheme and port do not count.
  const own = [SERVER, location.origin].map((origin) => hostOf(new URL(origin)));
  if (own.includes(hostOf(url))) return null;
  const start = `${url.protocol}//${url.host}`;
  const isSaidBy = (text: string) =>
    text.startsWith(start) && /^([/?#]|$)/.test(text.slice(start.length));
  return { where: url.host, isSaidBy };
}

function hostOf(url: URL): string {
  return url.hostname.replace(/\.$/, "");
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

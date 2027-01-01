import type { StatusLine } from "../protocol/types";
import { renderMarkdown } from "./markdown";

const TOKEN = /^(IDLE|WORKING|COORDINATING|WAITING|BLOCKED|DONE)(?=$|: )/;

/** The first line of a status line in its parts. Each text is safe HTML for inside a paragraph. */
export interface Parts {
  /** The first part as written, and its token. */
  state: string;
  token: string;
  /** What follows the colon. */
  detail: string | null;
  target: string;
  work: string | null;
  next: string | null;
  /** What follows the first line, as written. */
  rest: string;
}

/** See docs/specs/team-work.md. Null for a line that does not have the form. */
export function partsOf(text: string, cut: boolean): Parts | null {
  const end = text.indexOf("\n");
  if (end < 0 && cut) return null;
  const line = end < 0 ? text : text.slice(0, end);
  const rest = end < 0 ? "" : text.slice(end + 1);
  const written = formOf(line);
  if (written === null) return null;
  const [state, , work, next] = written;
  const token = TOKEN.exec(state)![1]!;

  // What stands behind a cut is not known, so only the first line is read as a whole.
  const whole = read(cut ? line : text);
  const after = read(cut ? "" : rest);
  const paragraphs = written.map(paragraph);
  if (whole === null || after === null || !paragraphs.every((one) => one !== null)) return null;

  const [first, second, third, fourth] = paragraphs as [Read, Read, Read, Read];
  const detail = state === token ? "" : words(first, `${token}: `, cut);
  const about = words(second, "", cut);
  const asked = words(third, "work: ", cut);
  const then = words(fourth, "next: ", cut);
  if (detail === null || about === null || asked === null || then === null) return null;
  if (!same(whole, [first, second, third, fourth], after)) return null;

  return {
    state,
    token,
    detail: detail === "" ? null : detail,
    target: about,
    work: work === "work: none" ? null : asked,
    next: next === "next: none" ? null : then,
    rest,
  };
}

const written = (head: string) => head.replace(/^\s*\n/, "").trimEnd();

/**
 * The first three lines of the source, for a brief view of a line that is not read in parts. What
 * is behind them never reaches the page. See docs/specs/dashboard-gaps.md.
 */
export const firstThree = (head: string) => written(head).split("\n").slice(0, 3).join("\n");

/** Whether the brief view of a line leaves something out. */
export function leavesOut({ head, truncated }: StatusLine): boolean {
  if (head === null) return false;
  const parts = partsOf(head, truncated);
  return truncated || (parts ? parts.rest.trim() !== "" : firstThree(head) !== written(head));
}

/** The four parts of a first line that has the form, before any of them is read. */
export function formOf(line: string): [string, string, string, string] | null {
  const written = line.split(" | ").map((part) => part.trim());
  if (written.length !== 4) return null;
  const [state, target, work, next] = written as [string, string, string, string];
  if (!TOKEN.test(state) || target === "") return null;
  if (!work.startsWith("work: ") || !next.startsWith("next: ")) return null;
  return [state, target, work, next];
}

type Read = DocumentFragment;

/** What the reader returns, as nodes that do nothing. Pieces of text side by side are one. */
function read(text: string): Read | null {
  const html = renderMarkdown(text);
  if (html === null) return null;
  const holder = document.createElement("template");
  holder.innerHTML = html;
  holder.content.normalize();
  return holder.content;
}

/** A part has to be read as one paragraph. */
function paragraph(text: string): Read | null {
  const nodes = read(text);
  const one = nodes?.childElementCount === 1 && nodes.firstElementChild?.localName === "p";
  return one ? nodes : null;
}

/** The words of a part without what stands in front, which is cut off after the reading. */
function words(part: Read, before: string, cut: boolean): string | null {
  const copy = part.firstElementChild!.cloneNode(true) as Element;
  if (before !== "") {
    const first = copy.firstChild;
    if (first?.nodeType !== Node.TEXT_NODE || !(first as Text).data.startsWith(before)) return null;
    (first as Text).data = (first as Text).data.slice(before.length);
  }
  if (cut) unlink(copy);
  return copy.innerHTML;
}

/** Behind a cut can stand another address for the same words, so none of them is a link. */
function unlink(element: Element): void {
  // The reader puts a space and the host after a link.
  for (const where of element.querySelectorAll(".where")) {
    where.previousSibling?.remove();
    where.remove();
  }
  for (const link of element.querySelectorAll("a")) link.replaceWith(...link.childNodes);
}

/**
 * Whether the parts, put together again as one paragraph, and the rest after it give what
 * the whole gives: the same elements, texts and addresses in the same order. It changes
 * the parts, so their words are taken before.
 */
function same(whole: Read, [first, ...others]: [Read, ...Read[]], after: Read): boolean {
  const line = first.firstElementChild!;
  for (const other of others) line.append(" | ", ...other.firstElementChild!.childNodes);
  first.append(...after.childNodes);
  first.normalize();
  return whole.isEqualNode(first);
}

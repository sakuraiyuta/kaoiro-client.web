import { isRecord } from "./parse";
import type { Json } from "./types";

export const PANEL_V1 = "https://github.com/sakuraiyuta/kaoiro/catalogs/panels/v1";

type Cell = string | { mark: "plus" | "minus" | "equal"; text: string };
type Step = { state: "done" | "active" | "planned"; text: string; note?: string };
type Block =
  | { component: "Text"; text: string }
  | { component: "Steps"; items: Step[] }
  | { component: "Table"; columns: string[]; rows: Cell[][] };

export interface Panel {
  agentId: string;
  reportedAt: string;
  revision: number;
  /** A null text calls for the safety notice. No unchecked surface is kept. */
  body:
    | { catalogId: typeof PANEL_V1; title: string; blocks: Block[] }
    | { catalogId: null; text: string | null };
}

/** Absent until a baseline, null if the whole list is unreadable. */
export type Panels = ReadonlyMap<string, Panel> | null | undefined;

const unsafe = /[\x00-\x09\x0b-\x1f\x7f-\x9f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/;
const line = (s: unknown): s is string =>
  typeof s === "string" && !unsafe.test(s) && !s.includes("\n");

function exact(value: unknown, ...keys: string[]): value is Json {
  return (
    isRecord(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

function list(value: unknown, min: number, max: number): value is unknown[] {
  return Array.isArray(value) && value.length >= min && value.length <= max;
}

function cell(value: unknown): value is Cell {
  if (line(value)) return true;
  if (!exact(value, "mark", "text") || !line(value.text)) return false;
  return value.mark === "plus" || value.mark === "minus" || value.mark === "equal";
}

function step(value: unknown): value is Step {
  if (
    !exact(value, "state", "text") &&
    !(exact(value, "state", "text", "note") && line(value.note))
  )
    return false;
  return (
    line(value.text) &&
    (value.state === "done" || value.state === "active" || value.state === "planned")
  );
}

function block(value: unknown, id: string): value is Block {
  if (!isRecord(value) || value.id !== id) return false;
  switch (value.component) {
    case "Text":
      return exact(value, "id", "component", "text") && line(value.text);
    case "Steps":
      return (
        exact(value, "id", "component", "items") &&
        list(value.items, 1, 12) &&
        value.items.every(step)
      );
    case "Table": {
      const { columns, rows } = value;
      return (
        exact(value, "id", "component", "columns", "rows") &&
        list(columns, 2, 6) &&
        columns.every(line) &&
        list(rows, 1, 10) &&
        rows.every((row) => list(row, columns.length, columns.length) && row.every(cell))
      );
    }
    default:
      return false;
  }
}

/** The only legal references are b1 through bN, in that order. */
function blocks(surface: unknown): Block[] | null {
  if (!exact(surface, "version", "createSurface") || surface.version !== "1.0") return null;
  const made = surface.createSurface;
  if (
    !exact(made, "surfaceId", "catalogId", "components") ||
    made.surfaceId !== "panel" ||
    made.catalogId !== PANEL_V1 ||
    !list(made.components, 2, 5)
  )
    return null;
  const [root, ...rest] = made.components;
  if (
    !exact(root, "id", "component", "children") ||
    root.id !== "root" ||
    root.component !== "Column" ||
    !list(root.children, rest.length, rest.length)
  )
    return null;
  const result: Block[] = [];
  for (const [i, part] of rest.entries()) {
    const id = `b${i + 1}`;
    if (root.children[i] !== id || !block(part, id)) return null;
    if (part.component !== "Text" && result.some((b) => b.component === part.component))
      return null;
    result.push(part);
  }
  return result;
}

export function parsePanel(value: unknown): Panel | null {
  if (!isRecord(value) || !Object.hasOwn(value, "surface")) return null;
  const { agent_id: agentId, reported_at: reportedAt, revision, title, text } = value;
  if (
    typeof agentId !== "string" ||
    typeof reportedAt !== "string" ||
    typeof revision !== "number" ||
    !Number.isSafeInteger(revision) ||
    typeof title !== "string" ||
    typeof text !== "string"
  )
    return null;
  const parts = blocks(value.surface);
  return {
    agentId,
    reportedAt,
    revision,
    body:
      parts && line(title)
        ? { catalogId: PANEL_V1, title, blocks: parts }
        : { catalogId: null, text: unsafe.test(text) ? null : text },
  };
}

export function parsePanels(value: unknown): Panels {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return null;
  const panels = new Map<string, Panel>();
  for (const raw of value) {
    const row = parsePanel(raw);
    if (row === null || panels.has(row.agentId)) return null;
    panels.set(row.agentId, row);
  }
  return panels;
}

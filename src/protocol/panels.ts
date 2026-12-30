import { isRecord } from "./parse";
import type { Json } from "./types";

export const PANEL_V1 = "https://github.com/sakuraiyuta/kaoiro/catalogs/panels/v1";
export const PANEL_V2 = "https://github.com/sakuraiyuta/kaoiro/catalogs/panels/v2";

type Cell = string | { mark: "plus" | "minus" | "equal"; text: string };
type Step = { state: "done" | "active" | "planned"; text: string; note?: string };
export type WorkCell =
  | { state: "done" | "active"; at: string; source: "server" | "author" }
  | { state: "stopped" | "skipped"; reason: string }
  | null;
/** Only in v2, see docs/specs/assignments.md. A cell that is null has not started. */
export interface Assignments {
  component: "Assignments";
  stages: { key: string; name: string }[];
  rows: { key: string; title: string; agent_id: string | null; cells: WorkCell[] }[];
}
type Block =
  | Assignments
  | { component: "Text"; text: string }
  | { component: "Steps"; items: Step[] }
  | { component: "Table"; columns: string[]; rows: Cell[][] };

export interface Panel {
  agentId: string;
  reportedAt: string;
  revision: number;
  /** A null text calls for the safety notice. No unchecked surface is kept. */
  body:
    | { catalogId: typeof PANEL_V1 | typeof PANEL_V2; title: string; blocks: Block[] }
    | { catalogId: null; text: string | null };
}

/** Absent until a baseline, null if the whole list is unreadable. */
export type Panels = ReadonlyMap<string, Panel> | null | undefined;

const unsafe = /[\x00-\x09\x0b-\x1f\x7f-\x9f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/;
const line = (s: unknown): s is string =>
  typeof s === "string" && !unsafe.test(s) && !s.includes("\n");
/** Whether a value may be drawn. The limit, in bytes, counts only in v2, by `bounded`. */
type Free = (value: unknown, max: number) => value is string;
const utf8 = new TextEncoder();
const bounded: Free = (s, max): s is string => line(s) && s !== "" && utf8.encode(s).length <= max;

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

function cell(value: unknown, free: Free): value is Cell {
  if (free(value, 256)) return true;
  if (!exact(value, "mark", "text") || !free(value.text, 256)) return false;
  return value.mark === "plus" || value.mark === "minus" || value.mark === "equal";
}

function step(value: unknown, free: Free): value is Step {
  if (
    !exact(value, "state", "text") &&
    !(exact(value, "state", "text", "note") && free(value.note, 256))
  )
    return false;
  return (
    free(value.text, 256) &&
    (value.state === "done" || value.state === "active" || value.state === "planned")
  );
}

const matches = (value: unknown, pattern: RegExp): value is string =>
  typeof value === "string" && pattern.test(value);

/** A UTC time that exists. The parser takes 30 February as 2 March. */
function instant(value: unknown): boolean {
  if (!matches(value, /^(?!0000)\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString() === value.replace("Z", ".000Z");
}

function workCell(value: unknown): boolean {
  if (value === null) return true;
  if (exact(value, "state", "reason"))
    return (value.state === "stopped" || value.state === "skipped") && bounded(value.reason, 96);
  return (
    exact(value, "state", "at", "source") &&
    (value.state === "done" || value.state === "active") &&
    (value.source === "server" || value.source === "author") &&
    instant(value.at)
  );
}

const KEY = /^[\w-]{1,32}$/;
const distinct = (items: unknown[], field: string) =>
  new Set(items.map((item) => (item as Json)[field])).size === items.length;

function assignments(value: Json): boolean {
  const { stages, rows } = value;
  return (
    exact(value, "id", "component", "stages", "rows") &&
    list(stages, 1, 6) &&
    stages.every((s) => exact(s, "key", "name") && matches(s.key, KEY) && bounded(s.name, 48)) &&
    distinct(stages, "key") &&
    distinct(stages, "name") &&
    list(rows, 1, 20) &&
    rows.every(
      (row) =>
        exact(row, "key", "title", "agent_id", "cells") &&
        matches(row.key, KEY) &&
        bounded(row.title, 96) &&
        (row.agent_id === null || matches(row.agent_id, /^[\w.-]{1,256}$/)) &&
        list(row.cells, stages.length, stages.length) &&
        row.cells.every(workCell),
    ) &&
    distinct(rows, "key")
  );
}

function block(value: unknown, id: string, v2: boolean): value is Block {
  if (!isRecord(value) || value.id !== id) return false;
  const free = v2 ? bounded : line;
  switch (value.component) {
    case "Assignments":
      return v2 && assignments(value);
    case "Text":
      return exact(value, "id", "component", "text") && free(value.text, 384);
    case "Steps":
      return (
        exact(value, "id", "component", "items") &&
        list(value.items, 1, 12) &&
        value.items.every((item) => step(item, free))
      );
    case "Table": {
      const { columns, rows } = value;
      return (
        exact(value, "id", "component", "columns", "rows") &&
        list(columns, 2, 6) &&
        columns.every((column) => free(column, 96)) &&
        list(rows, 1, 10) &&
        rows.every(
          (row) => list(row, columns.length, columns.length) && row.every((c) => cell(c, free)),
        )
      );
    }
    default:
      return false;
  }
}

/** The only legal references are b1 through bN, in that order. */
function drawable(surface: unknown, title: string): Panel["body"] | null {
  if (!exact(surface, "version", "createSurface") || surface.version !== "1.0") return null;
  const made = surface.createSurface;
  if (
    !exact(made, "surfaceId", "catalogId", "components") ||
    made.surfaceId !== "panel" ||
    (made.catalogId !== PANEL_V1 && made.catalogId !== PANEL_V2) ||
    !list(made.components, 2, 5)
  )
    return null;
  const { catalogId } = made;
  const v2 = catalogId === PANEL_V2;
  const [root, ...rest] = made.components;
  if (
    !exact(root, "id", "component", "children") ||
    root.id !== "root" ||
    root.component !== "Column" ||
    !list(root.children, rest.length, rest.length)
  )
    return null;
  const blocks: Block[] = [];
  for (const [i, part] of rest.entries()) {
    const id = `b${i + 1}`;
    if (root.children[i] !== id || !block(part, id, v2)) return null;
    if (part.component !== "Text" && blocks.some((b) => b.component === part.component))
      return null;
    blocks.push(part);
  }
  if (v2 && !blocks.some((b) => b.component === "Assignments")) return null;
  return (v2 ? bounded : line)(title, 96) ? { catalogId, title, blocks } : null;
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
  return {
    agentId,
    reportedAt,
    revision,
    body: drawable(value.surface, title) ?? {
      catalogId: null,
      text: text === "" || unsafe.test(text) ? null : text,
    },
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

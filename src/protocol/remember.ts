import { isRecord } from "./parse";
import type { Json } from "./types";

type Rule =
  | {
      tool: "Bash" | "Read" | "WebFetch";
      match: "exact" | "prefix" | "directory" | "domain";
      value: string;
    }
  | { tool: "WebSearch"; match: "any" };

export interface RememberOffer {
  id: string;
  allows: Rule[];
}

function isRule(item: unknown): item is Rule {
  if (!isRecord(item)) return false;
  const { tool, match, value } = item;
  const keys = Object.keys(item);
  if (tool === "WebSearch") {
    return match === "any" && keys.every((key) => key === "tool" || key === "match");
  }
  if (
    keys.some((key) => !["tool", "match", "value"].includes(key)) ||
    typeof value !== "string" ||
    !value.trim() ||
    [...value].length > 500 ||
    /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value)
  ) {
    return false;
  }
  if (tool === "Bash") return (match === "exact" || match === "prefix") && !value.includes("*");
  if (tool === "Read") {
    return (
      match === "directory" && value.startsWith("/") && value !== "/" && !/[\\*?{}[\]]/.test(value)
    );
  }
  return tool === "WebFetch" && match === "domain" && /^[A-Za-z0-9.-]+$/.test(value);
}

export function rememberOf({ remember, truncated, input }: Json): RememberOffer | undefined {
  if ((truncated !== undefined && truncated !== false) || !isRecord(input) || !isRecord(remember)) {
    return;
  }
  const { id, scope, allows } = remember;
  if (
    Object.keys(remember).some((key) => !["id", "scope", "allows"].includes(key)) ||
    scope !== "session" ||
    typeof id !== "string" ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) ||
    !Array.isArray(allows) ||
    allows.length < 1 ||
    allows.length > 5 ||
    !allows.every(isRule) ||
    new TextEncoder().encode(JSON.stringify(remember)).length > 2048
  ) {
    return;
  }
  return {
    id,
    allows: allows.map((item) =>
      item.match === "any"
        ? { tool: item.tool, match: item.match }
        : { tool: item.tool, match: item.match, value: item.value },
    ),
  };
}

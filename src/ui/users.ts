import { isRecord } from "../protocol/parse";
import { trimmed } from "./limits";

// The server's list of users; see docs/specs/users.md.
export type Role = "viewer" | "operator" | "admin";
export type User = { id: string; name: string; role: Role };
export type Listing = { rows: readonly User[]; partial: boolean };
export type NameProblem = "blank" | "control" | "long";

const ID = /^[A-Za-z0-9._-]{1,256}$/;
const ROLES: readonly string[] = ["viewer", "operator", "admin"];
const CONTROL = /[\x00-\x1f\x7f]/;

function userOf(row: unknown): User | null {
  if (!isRecord(row) || row.kind !== "user" || typeof row.display_name !== "string") return null;
  const { id, display_name: name, role } = row;
  if (typeof id !== "string" || !ID.test(id) || typeof role !== "string") return null;
  return ROLES.includes(role) ? { id, name, role: role as Role } : null;
}

/** The rows that can be read. A row that cannot be read leaves out every copy of its id. */
export function listingOf(value: unknown): Listing | null {
  if (!Array.isArray(value)) return null;
  const counts = new Map<string, number>();
  for (const row of value) {
    const id = isRecord(row) ? row.id : undefined;
    if (typeof id === "string") counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const rows = value
    .map(userOf)
    .filter((user): user is User => user !== null && counts.get(user.id) === 1);
  return { rows, partial: rows.length < value.length };
}

/** A new name: trimmed, 1 to 64 characters as the server counts them, and no control characters. */
export function nameProblem(typed: string): NameProblem | null {
  const name = trimmed(typed);
  if (name === "") return "blank";
  if (CONTROL.test(name)) return "control";
  return [...new Intl.Segmenter().segment(name)].length > 64 ? "long" : null;
}

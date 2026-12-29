import { isRecord } from "../protocol/parse";
import type { Json } from "../protocol/types";
import { refusesToken } from "./api";

export interface PushSettings {
  language: "en" | "ja";
  turn_ends: boolean;
  excluded: string[];
}

type Refusal = "unauthorized" | "forbidden" | "invalid" | "limit" | "refresh_required";
type Failure = { kind: Refusal | "too_large" | "uncertain" };

const policy = { credentials: "omit", cache: "no-store", redirect: "error" } as const;

async function manage(
  server: string,
  token: string,
  method: "GET" | "PUT" | "DELETE",
  body?: string,
): Promise<Failure | { kind: "ok"; data: Json }> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (body) headers["Content-Type"] = "application/json";
  try {
    const init = { ...policy, method, headers, body, signal: AbortSignal.timeout(10_000) };
    const response = await fetch(server + "/api/push", init);
    if (refusesToken(response) && /^Bearer /i.test(response.headers.get("www-authenticate") ?? ""))
      return { kind: "unauthorized" };
    const { status } = response;
    if (status === 403) return { kind: "forbidden" };
    if (status === 413) return { kind: "too_large" };
    if (status === 400 || status === 415) return { kind: "invalid" };
    if (method === "DELETE" && status === 204) return { kind: "ok", data: {} };
    const data: unknown = await response.json().catch(() => null);
    if (isRecord(data)) {
      if (method === "PUT" && status === 409) {
        const { error } = data;
        if (error === "refresh_required" || error === "limit") return { kind: error };
      }
      if (status === 200 && method !== "DELETE") return { kind: "ok", data };
    }
  } catch {
    // A write can have succeeded even without a reply.
  }
  return { kind: "uncertain" };
}

export async function pushKey(server: string, token: string) {
  const result = await manage(server, token, "GET");
  if (result.kind === "unauthorized" || result.kind === "forbidden")
    return { kind: result.kind } as const;
  const key = result.kind === "ok" ? result.data.public_key : null;
  if (typeof key === "string" && /^[\w-]{87}=?$/.test(key)) {
    const bytes = atob(key.replaceAll("-", "+").replaceAll("_", "/"));
    if (bytes.charCodeAt(0) === 4) {
      return { kind: "key", key: Uint8Array.from(bytes, (c) => c.charCodeAt(0)) } as const;
    }
  }
  return { kind: "unavailable" } as const;
}

const size = (value: string) => new TextEncoder().encode(value).length;

export function pushBody(endpoint: string, { language, turn_ends, excluded }: PushSettings) {
  const body = JSON.stringify({ endpoint, language, turn_ends, excluded });
  if (excluded.includes("")) return { kind: "invalid" } as const;
  if (excluded.length > 256 || excluded.some((id) => size(id) > 128) || size(body) > 16384)
    return { kind: "too_large" } as const;
  return body;
}

export async function putPush(
  server: string,
  login: { token: string; receivedAt: number },
  key: Uint8Array,
  subscription: Pick<PushSubscription, "endpoint" | "options">,
  settings: PushSettings,
) {
  const current = subscription.options.applicationServerKey;
  const bytes = current && new Uint8Array(current);
  if (bytes?.length !== key.length || key.some((v, i) => bytes[i] !== v))
    return { kind: "mismatch" } as const;
  const body = pushBody(subscription.endpoint, settings);
  if (typeof body !== "string") return body;
  const age = Date.now() - login.receivedAt;
  if (!(age >= 0 && age < 60_000)) return { kind: "refresh_required" } as const;
  const result = await manage(server, login.token, "PUT", body);
  if (result.kind !== "ok") return result;
  const { expires_at, wait_token } = result.data;
  if (
    typeof expires_at !== "number" ||
    !Number.isSafeInteger(expires_at) ||
    !Number.isFinite(new Date(expires_at * 1000).getTime()) ||
    expires_at <= Date.now() / 1000 ||
    typeof wait_token !== "string" ||
    !/^[!-~]+$/.test(wait_token)
  )
    return { kind: "uncertain" } as const;
  return { kind: "registered", expiresAt: expires_at * 1000, waitToken: wait_token } as const;
}

export function deletePush(server: string, token: string, device: string) {
  return manage(server, token, "DELETE", JSON.stringify({ device }));
}

/** Only this call belongs in the worker. Only explicit wait: null means ended. */
export async function lookupWait(server: string, waitToken: string) {
  try {
    const response = await fetch(server + "/api/push/wait", {
      ...policy,
      headers: { Authorization: `PushWait ${waitToken}` },
      signal: AbortSignal.timeout(2000),
    });
    if (response.status !== 200) return null;
    const data: unknown = await response.json();
    if (!isRecord(data)) return null;
    const { language, wait } = data;
    if (language !== "en" && language !== "ja") return null;
    if (wait === null) return { language, wait } as const;
    if (!isRecord(wait)) return { language } as const;
    const { name, kind } = wait;
    if (
      typeof name !== "string" ||
      !name ||
      (kind !== "waiting_input" && kind !== "waiting_permission" && kind !== "waiting_question")
    )
      return { language } as const;
    return { language, wait: { name, kind } } as const;
  } catch {
    return null;
  }
}

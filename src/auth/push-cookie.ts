import { isRecord } from "../protocol/parse";
import { digestOf } from "./enrollment";
import { pushBody, type PushSettings } from "./push";

export { pushBody };
export type { PushSettings };

const policy = { credentials: "same-origin", cache: "no-store", redirect: "error" } as const;

async function request(
  method: "GET" | "PUT" | "DELETE",
  path: string,
  device?: string,
  body?: string,
  timeout = 10_000,
) {
  const headers: Record<string, string> = {};
  if (device) headers["X-Push-Device"] = device;
  if (body) headers["Content-Type"] = "application/json";
  try {
    const response = await fetch(path, {
      ...policy,
      method,
      headers,
      body,
      signal: AbortSignal.timeout(timeout),
    });
    if (response.status === 401) return { kind: "unauthorized" } as const;
    if (response.status === 403) return { kind: "forbidden" } as const;
    if (response.status === 413) return { kind: "too_large" } as const;
    if (response.status === 400 || response.status === 415) return { kind: "invalid" } as const;
    if (method !== "GET" && response.status === 204) return { kind: "ok" } as const;
    const data: unknown = await response.json().catch(() => null);
    if (isRecord(data)) {
      if (response.status === 409 && (data.error === "limit" || data.error === "refresh_required"))
        return { kind: data.error } as const;
      if (method === "GET" && response.status === 200) return { kind: "ok", data } as const;
    }
  } catch {
    // A write can have succeeded even without a reply.
  }
  return { kind: "uncertain" } as const;
}

export async function pushStatus(server: string, device?: string) {
  const result = await request("GET", server + "/api/push", device);
  if (result.kind !== "ok" || !result.data)
    return result.kind === "ok" ? ({ kind: "uncertain" } as const) : result;
  const { public_key, expires_at } = result.data;
  if (
    typeof public_key !== "string" ||
    (expires_at !== null &&
      (!Number.isSafeInteger(expires_at) ||
        !Number.isFinite(new Date((expires_at as number) * 1000).getTime())))
  )
    return { kind: "uncertain" } as const;
  return {
    kind: "status",
    publicKey: public_key,
    expiresAt: expires_at === null ? null : (expires_at as number) * 1000,
  } as const;
}

export async function pushKey(server: string, _token: string) {
  const result = await pushStatus(server);
  if (result.kind === "unauthorized" || result.kind === "forbidden") return result;
  const key = result.kind === "status" ? result.publicKey : null;
  if (typeof key === "string" && /^[\w-]{87}=?$/.test(key)) {
    const bytes = atob(key.replaceAll("-", "+").replaceAll("_", "/"));
    if (bytes.charCodeAt(0) === 4)
      return { kind: "key", key: Uint8Array.from(bytes, (c) => c.charCodeAt(0)) } as const;
  }
  return { kind: "unavailable" } as const;
}

export async function putPush(
  server: string,
  _login: { token: string; receivedAt: number },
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
  const result = await request("PUT", server + "/api/push", undefined, body);
  if (result.kind !== "ok") return result;
  const digest = await digestOf(subscription.endpoint);
  const status = await pushStatus(server, digest);
  if (status.kind !== "status") return status;
  if (status.expiresAt === null || status.expiresAt <= Date.now())
    return { kind: "uncertain" } as const;
  return { kind: "registered", expiresAt: status.expiresAt, waitToken: digest } as const;
}

export function deletePush(server: string, _token: string, device: string) {
  return request("DELETE", server + "/api/push", undefined, JSON.stringify({ device }));
}

export async function lookupWait(server: string, digest: string) {
  const result = await request("GET", server + "/api/push/wait", digest, undefined, 2_000);
  if (result.kind !== "ok" || !result.data) return null;
  const { language, wait } = result.data;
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
}

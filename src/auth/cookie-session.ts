import type { TicketResult } from "../protocol/connection";
import { isRecord } from "../protocol/parse";

const PROVIDERS = ["google", "github", "nextcloud"] as const;
export type CookieProvider = (typeof PROVIDERS)[number];

export interface CookieMethods {
  token: boolean;
  providers: CookieProvider[];
  standalone: boolean;
}

export type OAuthFailure = "providerError" | "notAllowed" | "invalidState" | "oauthFailed";

export function takeLoginError(): OAuthFailure | undefined {
  const url = new URL(location.href);
  const error = url.searchParams.get("auth_error");
  if (error !== null || url.searchParams.has("token") || url.searchParams.has("launch_ticket")) {
    for (const key of ["auth_error", "token", "launch_ticket"]) url.searchParams.delete(key);
    history.replaceState(history.state, "", url);
  }
  switch (error) {
    case null:
      return undefined;
    case "provider_error":
      return "providerError";
    case "not_allowed":
      return "notAllowed";
    case "invalid_state":
      return "invalidState";
    default:
      return "oauthFailed";
  }
}

export class CookieSession {
  constructor(private readonly origin: string) {}

  async read(path: string, init: RequestInit = {}) {
    const timeout = AbortSignal.timeout(10_000);
    const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    try {
      return await fetch(this.origin + path, {
        ...init,
        signal,
        credentials: "same-origin",
        redirect: "error",
        cache: "no-store",
      });
    } catch {
      return null;
    }
  }

  async ticket(signal: AbortSignal): Promise<TicketResult> {
    const response = await this.read("/session/ticket", { signal });
    if (response?.status === 401) return { kind: "unauthorized" };
    if (response?.status !== 200) return { kind: "failed" };
    const body: unknown = await response.json().catch(() => null);
    if (!isRecord(body) || typeof body.ticket !== "string" || body.ticket === "") {
      return { kind: "failed" };
    }
    const { ticket, user } = body;
    if (user === undefined) return { kind: "ticket", ticket };
    return typeof user === "string" && user !== ""
      ? { kind: "ticket", ticket, user }
      : { kind: "failed" };
  }

  async methods(signal: AbortSignal): Promise<CookieMethods | null> {
    const response = await this.read("/session/auth-methods", { signal });
    if (response?.status !== 200) return null;
    const body: unknown = await response.json().catch(() => null);
    if (!isRecord(body) || typeof body.token !== "boolean" || !Array.isArray(body.oauth)) {
      return null;
    }
    const providers = [
      ...new Set(
        body.oauth.filter((value): value is CookieProvider =>
          PROVIDERS.some((provider) => provider === value),
        ),
      ),
    ];
    return { token: body.token, providers, standalone: body.standalone === true };
  }

  logIn(token: string, signal: AbortSignal) {
    return this.read("/session/new", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
      signal,
    });
  }

  refresh(signal: AbortSignal) {
    return this.read("/session/refresh", { signal });
  }

  logOut(signal: AbortSignal) {
    return this.read("/session", { method: "DELETE", signal, keepalive: true });
  }

  async serverVersion(signal: AbortSignal): Promise<string | undefined> {
    const response = await this.read("/api/health", { signal });
    if (response?.status !== 200) return undefined;
    const body: unknown = await response.json().catch(() => null);
    if (!isRecord(body) || typeof body.build_version !== "string") return undefined;
    const version = body.build_version;
    // The server validates both legacy and current CalVer forms.
    const calver = /^\d{4}\.\d{1,2}(?:\.\d{2})?\.\d{1,6}$/;
    return version === "untagged" || calver.test(version) ? version : undefined;
  }
}

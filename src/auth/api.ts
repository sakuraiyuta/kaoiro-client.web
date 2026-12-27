import type { TicketResult } from "../protocol/connection";
import { isRecord } from "../protocol/parse";
import type { Json } from "../protocol/types";

const CLIENT_ID = "kaoiro-client-ng";
const DEVICE_GRANT = "urn:ietf:params:oauth:grant-type:device_code";
const TIMEOUT_MS = 10_000;

export interface DeviceCode {
  deviceCode: string;
  userCode: string;
  /** The approval page with the code filled in. */
  link: string;
  expiresInMs: number;
  intervalMs: number;
}

export interface Grant {
  token: string;
  expiresInMs: number;
}

export interface Login extends Grant {
  role: string;
  /** `provider:uid` */
  user: string;
}

export type DeviceCodeResult =
  { kind: "code"; code: DeviceCode } | { kind: "unavailable" } | { kind: "failed" };

export type PollResult =
  | { kind: "login"; login: Login }
  | { kind: "pending" | "slow_down" | "denied" | "expired" | "invalid" | "failed" };

export type RefreshResult = { kind: "grant"; grant: Grant } | { kind: "unauthorized" | "failed" };

interface Response_ {
  status: number;
  body: Json;
  invalidToken: boolean;
}

/** The HTTP calls of the login. No failure carries a token or a response body. */
export class AuthApi {
  #server: string;
  #fetch: typeof fetch;

  constructor(server: string, fetchFn: typeof fetch = (...args) => fetch(...args)) {
    this.#server = server;
    this.#fetch = fetchFn;
  }

  async requestCode(signal: AbortSignal): Promise<DeviceCodeResult> {
    const response = await this.#post("/oauth/device", { client_id: CLIENT_ID }, signal);
    if (response === null) return { kind: "failed" };
    if (response.status === 503) return { kind: "unavailable" };
    const { device_code, user_code, verification_uri_complete, expires_in, interval } =
      response.body;
    if (
      response.status !== 200 ||
      typeof device_code !== "string" ||
      typeof user_code !== "string" ||
      typeof verification_uri_complete !== "string" ||
      typeof expires_in !== "number"
    ) {
      return { kind: "failed" };
    }
    // The page asks the person to follow this link, so it has to lead to the server.
    if (!URL.canParse(verification_uri_complete)) return { kind: "failed" };
    if (new URL(verification_uri_complete).origin !== this.#server) return { kind: "failed" };
    return {
      kind: "code",
      code: {
        deviceCode: device_code,
        userCode: user_code,
        link: verification_uri_complete,
        expiresInMs: expires_in * 1_000,
        intervalMs: (typeof interval === "number" ? interval : 5) * 1_000,
      },
    };
  }

  async poll(deviceCode: string, signal: AbortSignal): Promise<PollResult> {
    const response = await this.#post(
      "/oauth/token",
      { grant_type: DEVICE_GRANT, device_code: deviceCode, client_id: CLIENT_ID },
      signal,
    );
    if (response === null) return { kind: "failed" };
    if (response.status === 200) {
      const grant = parseGrant(response.body);
      const { role, identity } = response.body;
      if (grant === null || typeof role !== "string" || !isRecord(identity)) {
        return { kind: "invalid" };
      }
      return {
        kind: "login",
        login: { ...grant, role, user: `${identity.provider}:${identity.uid}` },
      };
    }
    switch (response.body.error) {
      case "authorization_pending":
        return { kind: "pending" };
      case "slow_down":
        return { kind: "slow_down" };
      case "access_denied":
        return { kind: "denied" };
      case "expired_token":
        return { kind: "expired" };
      case "invalid_grant":
        return { kind: "invalid" };
      default:
        return { kind: "failed" };
    }
  }

  async refresh(token: string, signal: AbortSignal): Promise<RefreshResult> {
    const response = await this.#get("/session/refresh", token, signal);
    if (response?.invalidToken) return { kind: "unauthorized" };
    const grant = response?.status === 200 ? parseGrant(response.body) : null;
    return grant === null ? { kind: "failed" } : { kind: "grant", grant };
  }

  async ticket(token: string, signal: AbortSignal): Promise<TicketResult> {
    const response = await this.#get("/session/ticket", token, signal);
    if (response?.invalidToken) return { kind: "unauthorized" };
    const ticket = response?.status === 200 ? response.body.ticket : undefined;
    return typeof ticket === "string" ? { kind: "ticket", ticket } : { kind: "failed" };
  }

  /** A `GET` with the token whose body the caller reads. Null if no answer arrived. */
  async get(path: string, token: string, init: RequestInit): Promise<Response | null> {
    const headers = { Authorization: `Bearer ${token}` };
    return this.#fetch(this.#server + path, { ...init, headers }).catch(() => null);
  }

  #post(path: string, form: Record<string, string>, signal: AbortSignal) {
    // A plain form needs no preflight, which the server does not answer here.
    return this.#call(path, { method: "POST", body: new URLSearchParams(form), signal });
  }

  #get(path: string, token: string, signal: AbortSignal) {
    return this.#call(path, { headers: { Authorization: `Bearer ${token}` }, signal });
  }

  /** Null when no usable response arrived. */
  async #call(
    path: string,
    init: RequestInit & { signal: AbortSignal },
  ): Promise<Response_ | null> {
    const signal = AbortSignal.any([init.signal, AbortSignal.timeout(TIMEOUT_MS)]);
    try {
      const response = await this.#fetch(this.#server + path, { ...init, signal });
      const body: unknown = await response.json().catch(() => null);
      return {
        status: response.status,
        body: isRecord(body) ? body : {},
        invalidToken: refusesToken(response),
      };
    } catch {
      return null;
    }
  }
}

/** Whether the server says that it does not accept the token. */
export function refusesToken(response: Response): boolean {
  const challenge = response.headers.get("www-authenticate") ?? "";
  return response.status === 401 && challenge.includes('error="invalid_token"');
}

function parseGrant(body: Json): Grant | null {
  const { access_token, expires_in } = body;
  if (typeof access_token !== "string" || access_token === "") return null;
  if (typeof expires_in !== "number" || expires_in <= 0) return null;
  return { token: access_token, expiresInMs: expires_in * 1_000 };
}

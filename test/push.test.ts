import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { deletePush, lookupWait, pushKey, putPush } from "../src/auth/push";

const server = "https://kaoiro.test";
const endpoint = "https://relay.test/" + crypto.randomUUID();
const token = crypto.randomUUID();
const waitToken = crypto.randomUUID();
const device = "a".repeat(64);
const key = new Uint8Array(65).fill(255);
key[0] = 4;
const public_key = btoa(String.fromCharCode(...key))
  .replaceAll("/", "_")
  .replace(/=$/, "");
const settings = { language: "ja" as const, turn_ends: false, excluded: ["one"] };
const expires_at = Math.floor(Date.now() / 1000) + 3600;
const grant = { expires_at, wait_token: waitToken };
const request = vi.fn<typeof fetch>();

beforeEach(() => {
  request.mockReset();
  vi.stubGlobal("fetch", request);
});
afterEach(() => vi.unstubAllGlobals());

function reply(status: number, data: unknown, challenge?: string) {
  const headers = challenge ? { "WWW-Authenticate": challenge } : undefined;
  request.mockResolvedValueOnce(
    new Response(status === 204 ? null : JSON.stringify(data), { status, headers }),
  );
}

function put(
  receivedAt = Date.now(),
  excluded = settings.excluded,
  applicationServerKey: ArrayBuffer | null = key.buffer,
) {
  const options = { applicationServerKey, userVisibleOnly: true };
  return putPush(
    server,
    { token, receivedAt },
    key,
    { endpoint, options },
    { ...settings, excluded },
  );
}

it("keeps cookies, redirects and caches out of all four requests", async () => {
  reply(200, { public_key });
  reply(200, grant);
  reply(200, { language: "ja", wait: null });
  reply(204, null);
  expect(await pushKey(server, token)).toEqual({ kind: "key", key });
  expect(await put()).toEqual({ kind: "registered", expiresAt: expires_at * 1000, waitToken });
  expect(await lookupWait(server, waitToken)).toEqual({ language: "ja", wait: null });
  expect((await deletePush(server, token, device)).kind).toBe("ok");
  expect(request).toHaveBeenCalledTimes(4);
  for (const [i, [url, init]] of request.mock.calls.entries()) {
    expect(url).toBe(server + (i === 2 ? "/api/push/wait" : "/api/push"));
    expect(init).toMatchObject({ credentials: "omit", cache: "no-store", redirect: "error" });
    expect(init?.method ?? "GET").toBe(["GET", "PUT", "GET", "DELETE"][i]);
    const body = [undefined, { endpoint, ...settings }, undefined, { device }][i];
    expect(init?.body && JSON.parse(String(init.body))).toEqual(body);
    expect(init?.headers).toEqual({
      Authorization: i === 2 ? `PushWait ${waitToken}` : `Bearer ${token}`,
      ...(body && { "Content-Type": "application/json" }),
    });
  }
});

it("never treats a GET as renewal, even if it contains a grant", async () => {
  reply(200, { public_key, ...grant });
  expect(await pushKey(server, token)).toEqual({ kind: "key", key });
  for (const public_key of [null, {}, "?", "BA", "A".repeat(87)]) {
    reply(200, { public_key, ...grant });
    expect(await pushKey(server, token)).toEqual({ kind: "unavailable" });
  }
});

it("reports a failed key read as unavailable except for login and privilege refusals", async () => {
  reply(401, {}, 'Bearer error="invalid_token"');
  expect(await pushKey(server, token)).toEqual({ kind: "unauthorized" });
  reply(403, { error: "forbidden" });
  expect(await pushKey(server, token)).toEqual({ kind: "forbidden" });
  for (const [status, data] of [
    [503, { error: "unavailable" }],
    [409, { error: "refresh_required" }],
    [400, { error: "invalid" }],
    [401, { error: "unauthorized" }],
    [413, { error: "too_large" }],
    [415, { error: "unsupported_media_type" }],
    [201, { public_key }],
  ] as const) {
    reply(status, data);
    expect(await pushKey(server, token)).toEqual({ kind: "unavailable" });
  }
  reply(200, { state: "disabled" });
  expect(await pushKey(server, token)).toEqual({ kind: "unavailable" });
  request.mockResolvedValueOnce(new Response("{"));
  expect(await pushKey(server, token)).toEqual({ kind: "unavailable" });
});

it("requires refresh before sending an old token", async () => {
  const now = Date.now();
  vi.spyOn(Date, "now").mockReturnValue(now);
  for (const age of [60_000, 60_001, -1, NaN])
    expect(await put(now - age)).toEqual({ kind: "refresh_required" });
  expect(request).not.toHaveBeenCalled();
  reply(409, { error: "refresh_required" });
  expect(await put(now - 59_999)).toEqual({ kind: "refresh_required" });
  expect(request).toHaveBeenCalledTimes(1);
});

it("rejects another subscription key before PUT", async () => {
  const longer = new Uint8Array([...key, 1]);
  for (const other of [longer.buffer, null, key.slice(1).buffer, key.slice().fill(0, 64).buffer])
    expect(await put(Date.now(), [], other)).toEqual({ kind: "mismatch" });
  expect(request).not.toHaveBeenCalled();
});

it("counts exclusions, IDs and the whole JSON in UTF-8", async () => {
  const id = "あ".repeat(42) + "ab";
  const group = Array.from({ length: 256 }, (_, i) => String(i));
  const ids = Array.from({ length: 128 }, (_, i) => String(i).padEnd(124, "x"));
  const length = new TextEncoder().encode(
    JSON.stringify({ endpoint, ...settings, excluded: [...ids, ""] }),
  ).length;
  const full = [...ids, "あ" + "x".repeat(16384 - length - 3)];
  expect(await put(Date.now(), [""])).toEqual({ kind: "invalid" });
  for (const excluded of [[id + "x"], [...group, "too many"], [...ids, full.at(-1) + "a"]])
    expect(await put(Date.now(), excluded)).toEqual({ kind: "too_large" });
  expect(request).not.toHaveBeenCalled();
  for (const excluded of [[id], group, full]) {
    reply(200, grant);
    expect((await put(Date.now(), excluded)).kind).toBe("registered");
  }
});

it("distinguishes refusals from possible writes without returning server text", async () => {
  for (const [status, error, kind, challenge] of [
    [400, "invalid", "invalid"],
    [413, "too_large", "too_large"],
    [415, "unsupported_media_type", "invalid"],
    [401, "unauthorized", "unauthorized", 'Bearer realm="kaoiro", error="invalid_token"'],
    [401, "unauthorized", "uncertain"],
    [401, "unauthorized", "uncertain", 'Basic error="invalid_token"'],
    [403, "forbidden", "forbidden"],
    [409, "limit", "limit"],
    [409, "other", "uncertain"],
    [503, "unavailable", "uncertain"],
    [204, "", "uncertain"],
  ] as const) {
    reply(status, { error, endpoint }, challenge);
    expect(await put()).toEqual({ kind });
  }
  reply(200, grant);
  expect((await deletePush(server, token, device)).kind).toBe("uncertain");
  request.mockRejectedValue(new TypeError(endpoint));
  expect(await pushKey(server, token)).toEqual({ kind: "unavailable" });
  expect(await put()).toEqual({ kind: "uncertain" });
  expect(await deletePush(server, token, device)).toEqual({ kind: "uncertain" });
  expect(await lookupWait(server, waitToken)).toBeNull();
});

it("requires a usable expiry and lookup key in the PUT response", async () => {
  for (const data of [
    null,
    [],
    {},
    { expires_at },
    { wait_token: waitToken },
    ...[0, expires_at + 0.1, String(expires_at), Number.MAX_SAFE_INTEGER].map((expires_at) => ({
      ...grant,
      expires_at,
    })),
    ...["", "a\nb", 1].map((wait_token) => ({ ...grant, wait_token })),
  ]) {
    reply(200, data);
    expect(await put()).toEqual({ kind: "uncertain" });
  }
  request.mockResolvedValueOnce(new Response("{"));
  expect(await put()).toEqual({ kind: "uncertain" });
});

it("uses PushWait alone and accepts only the three named waits", async () => {
  for (const kind of ["waiting_question", "waiting_input", "waiting_permission"]) {
    const wait = { name: "<text>", kind };
    reply(200, { language: "en", wait });
    expect(await lookupWait(server, waitToken)).toEqual({ language: "en", wait });
    expect(request.mock.lastCall?.[1]?.headers).toEqual({ Authorization: `PushWait ${waitToken}` });
  }
});

it("uses generic text for refusals, bad data or a stalled body", async () => {
  const wait = { kind: "waiting_permission", name: "A" };
  for (const status of [401, 403, 503, 201]) {
    reply(status, { language: "ja", wait }, 'Bearer error="invalid_token"');
    expect(await lookupWait(server, waitToken)).toBeNull();
  }
  for (const data of [null, [], { language: "fr", wait }]) {
    reply(200, data);
    expect(await lookupWait(server, waitToken)).toBeNull();
  }
  for (const bad of [undefined, {}, false, { ...wait, name: "" }, { ...wait, kind: "unknown" }]) {
    reply(200, { language: "ja", wait: bad });
    expect(await lookupWait(server, waitToken)).toEqual({ language: "ja" });
  }
  await stall(() => lookupWait(server, waitToken), 2000, null);
});

it("limits all management calls to ten seconds including the body", async () => {
  await stall(() => pushKey(server, token), 10_000, { kind: "unavailable" });
  await stall(() => put(), 10_000, { kind: "uncertain" });
  await stall(() => deletePush(server, token, device), 10_000, { kind: "uncertain" });
});

async function stall(call: () => Promise<unknown>, ms: number, expected: unknown) {
  const timer = new AbortController();
  const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timer.signal);
  request.mockImplementationOnce(
    async (_, init) =>
      new Response(
        new ReadableStream({
          start(controller) {
            init?.signal?.addEventListener("abort", () => controller.error(new Error("late")));
          },
        }),
      ),
  );
  const result = call();
  await Promise.resolve();
  expect(timeout).toHaveBeenCalledWith(ms);
  expect(request.mock.lastCall?.[1]?.signal).toBe(timer.signal);
  timeout.mockRestore();
  timer.abort();
  expect(await result).toEqual(expected);
}

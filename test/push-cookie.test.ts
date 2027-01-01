import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { deletePush, lookupWait, pushKey, pushStatus, putPush } from "../src/auth/push-cookie";
import { digestOf } from "../src/auth/enrollment";

const server = "https://kaoiro.test";
const endpoint = "https://relay.test/endpoint";
const key = new Uint8Array(65).fill(255);
key[0] = 4;
const public_key = btoa(String.fromCharCode(...key))
  .replaceAll("/", "_")
  .replace(/=$/, "");
const expires_at = Math.floor(Date.now() / 1000) + 3600;
const settings = { language: "ja" as const, turn_ends: false, excluded: [] };
const fetcher = vi.fn<typeof fetch>();

beforeEach(() => {
  fetcher.mockReset();
  vi.stubGlobal("fetch", fetcher);
});
afterEach(() => vi.unstubAllGlobals());

function reply(status: number, body: unknown) {
  fetcher.mockResolvedValueOnce(
    new Response(status === 204 ? null : JSON.stringify(body), { status }),
  );
}

it("uses the cookie and device digest for status, registration and lookup", async () => {
  const digest = await digestOf(endpoint);
  reply(200, { public_key, expires_at: null });
  reply(204, null);
  reply(200, { public_key, expires_at });
  reply(200, { language: "ja", wait: null });
  reply(204, null);
  expect(await pushKey(server, "")).toEqual({ kind: "key", key });
  expect(
    await putPush(
      server,
      { token: "", receivedAt: 0 },
      key,
      { endpoint, options: { applicationServerKey: key.buffer, userVisibleOnly: true } },
      settings,
    ),
  ).toEqual({ kind: "registered", expiresAt: expires_at * 1000, waitToken: digest });
  expect(await lookupWait(server, digest)).toEqual({ language: "ja", wait: null });
  expect((await deletePush(server, "", digest)).kind).toBe("ok");
  expect(fetcher).toHaveBeenCalledTimes(5);
  for (const [i, [url, init]] of fetcher.mock.calls.entries()) {
    expect(url).toBe(server + (i === 3 ? "/api/push/wait" : "/api/push"));
    expect(init).toMatchObject({
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
    });
    expect(init?.method).toBe(["GET", "PUT", "GET", "GET", "DELETE"][i]);
    expect(init?.headers).toEqual(
      i === 1 || i === 4
        ? { "Content-Type": "application/json" }
        : i === 2 || i === 3
          ? { "X-Push-Device": digest }
          : {},
    );
  }
});

it("distinguishes null expiry from refusal, disabled and failed reads", async () => {
  reply(200, { public_key, expires_at: null });
  expect(await pushStatus(server, "a".repeat(64))).toEqual({
    kind: "status",
    publicKey: public_key,
    expiresAt: null,
  });
  reply(401, {});
  expect((await pushStatus(server)).kind).toBe("unauthorized");
  reply(503, {});
  expect((await pushStatus(server)).kind).toBe("uncertain");
  reply(200, { state: "disabled" });
  expect((await pushStatus(server)).kind).toBe("uncertain");
  fetcher.mockRejectedValueOnce(new Error("offline"));
  expect((await pushStatus(server)).kind).toBe("uncertain");
});

it("limits a cookie lookup to two seconds", async () => {
  const timeout = vi.spyOn(AbortSignal, "timeout");
  reply(200, { language: "en", wait: null });
  await lookupWait(server, "a".repeat(64));
  expect(timeout).toHaveBeenCalledWith(2000);
});

it("does not call a PUT successful when its status read has no expiry", async () => {
  reply(204, null);
  reply(200, { public_key, expires_at: null });
  expect(
    (
      await putPush(
        server,
        { token: "", receivedAt: 0 },
        key,
        { endpoint, options: { applicationServerKey: key.buffer, userVisibleOnly: true } },
        settings,
      )
    ).kind,
  ).toBe("uncertain");
});

it("requires a 204 PUT before reading status", async () => {
  reply(200, { public_key, expires_at });
  expect(
    (
      await putPush(
        server,
        { token: "", receivedAt: 0 },
        key,
        { endpoint, options: { applicationServerKey: key.buffer, userVisibleOnly: true } },
        settings,
      )
    ).kind,
  ).toBe("uncertain");
  expect(fetcher).toHaveBeenCalledOnce();
});

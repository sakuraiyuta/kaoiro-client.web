import { afterEach, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { CookiePush } from "../src/auth/cookie-push";
import { Notifier } from "../src/notifier.svelte";
import { Push } from "../src/push.svelte";
import { i18n } from "../src/i18n/index.svelte";
import { browser, noBrowser } from "./browser";

vi.mock("../src/auth/push", async (original) => {
  const device = await original<typeof import("../src/auth/push")>();
  const cookie =
    await vi.importActual<typeof import("../src/auth/push-cookie")>("../src/auth/push-cookie");
  return { ...cookie, pushBody: device.pushBody };
});

afterEach(() => {
  noBrowser();
  vi.unstubAllGlobals();
});

it("registers through Push with cookie PUT and the status read", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const its = browser();
  const key = new Uint8Array(65);
  key[0] = 4;
  const public_key = Buffer.from(key).toString("base64url");
  const endpoint = "https://relay.test/example";
  const sub = { endpoint, options: { applicationServerKey: key.buffer } };
  its.found = Object.assign(its.registration, {
    scope: location.origin + "/web/",
    pushManager: { getSubscription: async () => sub },
  });
  const fetcher = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
    if (init?.method === "PUT") return new Response(null, { status: 204 });
    return Response.json({ public_key, expires_at: Math.floor(Date.now() / 1000) + 3600 });
  });
  vi.stubGlobal("fetch", fetcher);
  const cookie = new CookiePush(vi.fn(), vi.fn());
  cookie.begin("A");
  cookie.afterOn = vi.fn(async () => {});
  const notifier = new Notifier(null, "/web/");
  const answer = vi
    .spyOn(notifier, "ask")
    .mockImplementation(async (m) =>
      m.type === "save" ? { kind: "saved" } : { kind: "state", generation: "g", matches: true },
    );
  const push = new Push(cookie, notifier);
  push.joined(true);
  await push.prepare();
  await push.on();
  expect(fetcher.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "GET", "PUT", "GET"]);
  expect(push.failure).toBeUndefined();
  expect(answer).toHaveBeenCalledWith(expect.objectContaining({ type: "save" }));
  const calls = fetcher.mock.calls.map(([, init]) => init!);
  expect(calls.some((init) => init.method === "PUT" && init.credentials === "same-origin")).toBe(
    true,
  );
  expect(
    calls.some(
      (init) =>
        init.method === "GET" &&
        typeof (init.headers as Record<string, string>)["X-Push-Device"] === "string",
    ),
  ).toBe(true);
  expect(calls.every((init) => !("Authorization" in (init.headers as object)))).toBe(true);
  answer.mockImplementation(async (m) =>
    m.type === "save"
      ? { kind: "saved" }
      : {
          kind: "state",
          generation: "g",
          matches: true,
          choices: { language: "en", turn_ends: true, excluded: [] },
        },
  );
  fetcher.mockClear();
  i18n.locale = "ja";
  await push.update();
  const update = fetcher.mock.calls.find(([, init]) => init?.method === "PUT");
  expect(update).toBeDefined();
  expect(JSON.parse(String(update![1]!.body))).toMatchObject({ language: "ja" });
  i18n.locale = "en";
});

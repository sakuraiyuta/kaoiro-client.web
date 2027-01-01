// @vitest-environment node
import { expect, it, vi } from "vitest";
import { notificationScript } from "../vite.config";

it("uses only bundle windows for focus and opens the bundle on click", async () => {
  const code = await notificationScript(null);
  const handlers = new Map<string, (event: any) => void>();
  const shown = vi.fn(async () => {});
  const open = vi.fn(async () => {});
  const database = {
    open: vi.fn(() => {
      throw Error("unexpected database access");
    }),
  };
  let windows = [{ url: "https://example.test/index.html", focused: true }];
  const worker = {
    addEventListener: (name: string, fn: (event: any) => void) => handlers.set(name, fn),
    skipWaiting: async () => {},
    clients: {
      matchAll: async () => windows,
      get: async () => undefined,
      openWindow: open,
    },
    registration: { getNotifications: async () => [], showNotification: shown },
  };
  new Function("self", "location", "indexedDB", code)(
    worker,
    { origin: "https://example.test" },
    database,
  );
  const fire = async (name: string, fields: object) => {
    let pending: Promise<unknown> | undefined;
    handlers.get(name)!({ ...fields, waitUntil: (p: Promise<unknown>) => (pending = p) });
    await pending;
  };
  await fire("message", {
    source: { id: "page" },
    data: { type: "show", tag: "a", title: "t", body: "b" },
  });
  expect(shown).toHaveBeenCalledOnce();
  windows = [{ url: "https://example.test/web/index.html", focused: true }];
  await fire("message", {
    source: { id: "page" },
    data: { type: "show", tag: "b", title: "t", body: "b" },
  });
  expect(shown).toHaveBeenCalledOnce();
  await fire("notificationclick", { notification: { data: {}, close: () => {} } });
  expect(open).toHaveBeenCalledWith("/web/");
  expect(handlers.has("push")).toBe(true);
  const reply = vi.fn();
  await fire("message", {
    source: { id: "page" },
    data: { type: "state", server: "https://example.test", user: "owner" },
    ports: [{ postMessage: reply }],
  });
  expect(database.open).toHaveBeenCalledOnce();
  expect(reply).toHaveBeenCalledWith({ kind: "failed" });
  expect(code).not.toContain("Authorization");
  expect(code).toContain("X-Push-Device");
});

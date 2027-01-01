import { afterEach, expect, it, vi } from "vitest";
import { CookiePush } from "../src/auth/cookie-push";

const key = "B" + "a".repeat(86);
const digest = "a".repeat(64);

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "serviceWorker");
  localStorage.clear();
});

it("defers shared automatic registration on failure and clears it only for explicit null", async () => {
  const end = vi.fn();
  const push = new CookiePush(end, vi.fn());
  push.begin();
  const fetcher = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetcher);
  fetcher.mockRejectedValueOnce(Error("offline"));
  expect(await push.beforeAutomatic(digest)).toBe("defer");
  fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ state: "disabled" })));
  expect(await push.beforeAutomatic(digest)).toBe("defer");
  fetcher.mockResolvedValueOnce(new Response("{}", { status: 503 }));
  expect(await push.beforeAutomatic(digest)).toBe("defer");
  fetcher.mockResolvedValueOnce(Response.json({ public_key: key, expires_at: null }));
  expect(await push.beforeAutomatic(digest)).toBe("clear");
  fetcher.mockResolvedValueOnce(Response.json({ public_key: key, expires_at: 1234567890 }));
  expect(await push.beforeAutomatic(digest)).toBe("proceed");
  push.begin("known");
  expect(await push.beforeAutomatic(digest)).toBe("proceed");
  expect(fetcher).toHaveBeenCalledTimes(5);
  expect(end).not.toHaveBeenCalled();
});

it("only ends the login or role that received the status refusal", async () => {
  const end = vi.fn();
  const role = vi.fn();
  const push = new CookiePush(end, role);
  push.begin();
  let finish!: (response: Response) => void;
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>((resolve) => (finish = resolve))),
  );
  const late = push.status(digest);
  push.begin("next");
  finish(new Response("{}", { status: 401 }));
  await late;
  expect(end).not.toHaveBeenCalled();
  const current = push.status(digest);
  finish(new Response("{}", { status: 403 }));
  await current;
  expect(role).toHaveBeenCalledOnce();
  const unauthorized = push.status(digest);
  finish(new Response("{}", { status: 401 }));
  await unauthorized;
  expect(end).toHaveBeenCalledOnce();
});

it("removes dashboard consent and unsubscribes even if the delete fails", async () => {
  const push = new CookiePush(vi.fn(), vi.fn());
  push.begin("known");
  const unsubscribe = vi.fn(async () => true);
  const subscription = { endpoint: "https://relay.test/dashboard", unsubscribe };
  const getSubscription = vi.fn(async () => subscription);
  const registration = {
    scope: location.origin + "/notification-worker/",
    pushManager: { getSubscription },
  };
  const getRegistration = vi.fn(async () => registration);
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration },
  });
  const fetcher = vi.fn(async () => {
    throw Error("offline");
  });
  vi.stubGlobal("fetch", fetcher);
  localStorage.setItem("kaoiro:push-consent:v1", "on");
  await expect(push.afterOn()).rejects.toThrow("Dashboard removal failed");
  expect(localStorage.getItem("kaoiro:push-consent:v1")).toBeNull();
  expect(getRegistration).toHaveBeenCalledWith("/notification-worker/");
  expect(fetcher).toHaveBeenCalledOnce();
  expect(unsubscribe).toHaveBeenCalledOnce();
});

it("does not unsubscribe a worker from a different scope", async () => {
  const push = new CookiePush(vi.fn(), vi.fn());
  push.begin();
  const getSubscription = vi.fn();
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: {
      getRegistration: async () => ({
        scope: location.origin + "/",
        pushManager: { getSubscription },
      }),
    },
  });
  await push.afterOn();
  expect(getSubscription).not.toHaveBeenCalled();
});

it("clears dashboard consent even when there is no subscription", async () => {
  const push = new CookiePush(vi.fn(), vi.fn());
  push.begin();
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: {
      getRegistration: async () => ({
        scope: location.origin + "/notification-worker/",
        pushManager: { getSubscription: async () => null },
      }),
    },
  });
  localStorage.setItem("kaoiro:push-consent:v1", "on");
  await push.afterOn();
  expect(localStorage.getItem("kaoiro:push-consent:v1")).toBeNull();
});

it("does not let a dashboard DELETE's late 401 end a newer login", async () => {
  const end = vi.fn();
  const push = new CookiePush(end, vi.fn());
  push.begin("first");
  const unsubscribe = vi.fn(async () => true);
  const worker = {
    scope: location.origin + "/notification-worker/",
    pushManager: {
      getSubscription: async () => ({ endpoint: "https://relay.test/a", unsubscribe }),
    },
  };
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration: async () => worker },
  });
  let finish!: (response: Response) => void;
  const fetcher = vi.fn(() => new Promise<Response>((resolve) => (finish = resolve)));
  vi.stubGlobal("fetch", fetcher);
  const removal = push.afterOn();
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
  push.begin("second");
  finish(new Response("{}", { status: 401 }));
  await expect(removal).rejects.toThrow("Dashboard removal failed");
  expect(end).not.toHaveBeenCalled();
  expect(unsubscribe).toHaveBeenCalledOnce();
});

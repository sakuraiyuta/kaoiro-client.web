import { vi } from "vitest";

/** What a page asked the service worker for. */
export type Asked = { type: string; [name: string]: unknown };

/** Stands for the notifications and the service worker of a browser, which jsdom lacks. */
export function browser(permission: NotificationPermission = "granted") {
  const asked: Asked[] = [];
  const active = { state: "activated", postMessage: (message: Asked) => asked.push(message) };
  const registration = { active, installing: null, waiting: null } as object;
  const its = {
    asked,
    registration,
    Notification: { permission, requestPermission: vi.fn(async () => its.Notification.permission) },
    register: vi.fn(async (_: string): Promise<object> => registration),
    /** What an earlier visit left. */
    found: undefined as object | undefined,
    /** Gives this page the focus, or takes it away. */
    focus(has: boolean): void {
      vi.mocked(document.hasFocus).mockReturnValue(has);
      window.dispatchEvent(new Event(has ? "focus" : "blur"));
    },
  };
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
  vi.stubGlobal("Notification", its.Notification);
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { register: its.register, getRegistration: async () => its.found },
  });
  return its;
}

export function noBrowser(): void {
  vi.unstubAllGlobals();
  delete (navigator as { serviceWorker?: unknown }).serviceWorker;
}

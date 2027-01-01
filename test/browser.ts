import { vi } from "vitest";

/** What a page asked the service worker for. */
export type Asked = { type: string; [name: string]: unknown };

/** Stands for the notifications and the service worker of a browser, which jsdom lacks. */
export function browser(permission: NotificationPermission = "granted") {
  const asked: Asked[] = [];
  const ports: MessagePort[][] = [];
  const active = {
    state: "activated",
    postMessage(message: Asked, more: MessagePort[] = []): void {
      asked.push(message);
      if (message.type === "show" || message.type === "completion") ports.push(more);
    },
  };
  const registration = { active, installing: null, waiting: null } as object;
  const its = {
    asked,
    /** What came with each request to show one. */
    ports,
    registration,
    Notification: { permission, requestPermission: vi.fn(async () => its.Notification.permission) },
    register: vi.fn(async (_: string): Promise<object> => registration),
    /** The browser tells it when the person changes the permission in its settings. */
    status: new EventTarget(),
    change(permission: NotificationPermission): void {
      its.Notification.permission = permission;
      its.status.dispatchEvent(new Event("change"));
    },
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
  const stand = (name: string, value: object) =>
    Object.defineProperty(navigator, name, { configurable: true, value });
  stand("serviceWorker", { register: its.register, getRegistration: async () => its.found });
  stand("permissions", { query: vi.fn(async () => its.status) });
  return its;
}

export function noBrowser(): void {
  vi.unstubAllGlobals();
  for (const name of ["serviceWorker", "permissions"]) Reflect.deleteProperty(navigator, name);
}

import { accepts, answer } from "./auth/enrollment";
type Notice = Pick<Notification, "tag" | "title" | "body">;

declare const self: ServiceWorkerGlobalScope;
const registration = self.registration;
let last: Promise<unknown> = Promise.resolve();

function queue<T>(act: () => Promise<T>) {
  const job = last.then(act, act);
  last = job;
  return job;
}

async function show({ tag, title, body }: Notice, page: string) {
  const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  if (pages.some(({ focused }) => focused)) return;
  for (const one of await registration.getNotifications()) {
    if (one.tag !== tag) one.close();
  }
  await registration.showNotification(title, { tag, body, data: { page } });
}

async function close(all: boolean, page: string) {
  for (const one of await registration.getNotifications()) {
    if (all || one.data?.page === page) one.close();
  }
}

async function click(notification: Notification) {
  notification.close();
  const page = notification.data?.page;
  const found = page === undefined ? undefined : await self.clients.get(page);
  await (found === undefined ? self.clients.openWindow("/") : (found as WindowClient).focus());
}

self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("message", (event) => {
  const { data, source } = event;
  if (!source || !("id" in source)) return;
  const port = event.ports?.[0];
  if (port && accepts(data))
    event.waitUntil(
      queue(() => answer(data)).then(
        (r) => port.postMessage(r),
        () => port.postMessage({ kind: "failed" }),
      ),
    );
  if (
    data?.type === "show" &&
    [data.tag, data.title, data.body].every((v) => typeof v === "string")
  )
    event.waitUntil(queue(() => show(data, source.id)));
  if (data?.type === "close" && typeof data.all === "boolean")
    event.waitUntil(queue(() => close(data.all, source.id)));
});
self.addEventListener("notificationclick", (event) => {
  event.waitUntil(queue(() => click(event.notification)));
});

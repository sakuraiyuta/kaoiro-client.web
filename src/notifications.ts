import { SERVER } from "./config";
import { waitNotice } from "./i18n/wait";
import { lookupWait } from "./auth/push";
import { accepts, answer, liveKey, sharedTag } from "./auth/enrollment";

type Words = ReturnType<typeof waitNotice>;

declare const self: ServiceWorkerGlobalScope;
const registration = self.registration;
let last: Promise<unknown> = Promise.resolve();

function queue<T>(act: () => Promise<T>) {
  const job = last.then(act, act);
  last = job;
  return job;
}

async function show({ tag, title, body }: Words & { tag: string }, page: string) {
  const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  if (pages.some(({ focused }) => focused)) return;
  const visible = await registration.getNotifications();
  for (const one of visible) {
    if (one.tag !== tag) one.close();
  }
  if (tag === sharedTag) return display({ title, body }, visible, page);
  await registration.showNotification(title, { tag, body, data: { page } });
}

function display(words: Words, visible: Notification[], page?: string, ended = false) {
  const { title, body } = words;
  const at = Date.now();
  const silent =
    ended ||
    visible.some(
      (n) => n.tag === sharedTag && n.title === title && n.body === body && at - n.data?.at < 3000,
    );
  const options = { tag: sharedTag, body, silent, renotify: !silent, data: { page, at } };
  return registration.showNotification(title, options);
}

async function push() {
  const first = await queue(liveKey).catch(() => null);
  const result = first && (await lookupWait(SERVER, first.waitToken));
  return queue(async () => {
    const visible = await registration.getNotifications().catch(() => []);
    const last = first && (await liveKey().catch(() => null));
    const same =
      first &&
      last &&
      first.generation === last.generation &&
      first.waitToken === last.waitToken &&
      first.digest === last.digest &&
      first.expiresAt === last.expiresAt;
    const wait = same ? result?.wait : undefined;
    const preferred = navigator.languages.find((l) => /^(en|ja)\b/i.test(l));
    const language = result?.language ?? preferred?.slice(0, 2).toLowerCase() ?? "en";
    return display(waitNotice(language, wait), visible, undefined, wait === null);
  });
}

self.addEventListener("push", (event) => event.waitUntil(push()));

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

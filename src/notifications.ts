import { SERVER } from "./config";
import { notices, records } from "./notification-queues";
import { waitNotice } from "./i18n/wait";
import { lookupWait } from "./auth/push";
import { accepts, answer, liveKey, sharedTag } from "./auth/enrollment";

type Words = ReturnType<typeof waitNotice>;

declare const self: ServiceWorkerGlobalScope;
declare const __BUNDLED__: boolean;
/** When a page was last told that its notification was shown. It plays a sound then. */
const answered = { show: -Infinity, completion: -Infinity };
const registration = self.registration;

/** Whether the browser took it. */
async function show(
  { tag, title, body }: Words & { tag: string },
  page: string,
  completion: boolean,
) {
  const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  if (
    pages.some(
      (page) => page.focused && (!__BUNDLED__ || new URL(page.url).pathname.startsWith("/web/")),
    )
  )
    return false;
  const visible = await registration.getNotifications();
  for (const one of visible) {
    if (one.tag !== tag && (!completion || one.data?.completion)) one.close();
  }
  if (tag === sharedTag) await display({ title, body }, visible, page, false, completion);
  else await registration.showNotification(title, { tag, body, data: { page, completion } });
  return true;
}

function display(
  words: Words,
  visible: Notification[],
  page?: string,
  ended = false,
  completion = false,
) {
  const { title, body } = words;
  const at = Date.now();
  const silent =
    ended ||
    visible.some(
      (n) => n.tag === sharedTag && n.title === title && n.body === body && at - n.data?.at < 3000,
    );
  const options = {
    tag: sharedTag,
    body,
    silent,
    renotify: !silent,
    data: { page, at, completion },
  };
  return registration.showNotification(title, options);
}

function push() {
  const preferred = navigator.languages.find((l) => /^(en|ja)\b/i.test(l));
  let language = preferred?.slice(0, 2).toLowerCase() ?? "en";
  const limit = 3000;
  const deadline = performance.now() + limit;
  let delivery: Promise<void> | undefined;

  // A late check and the timeout share exactly one display.
  function send(wait?: Parameters<typeof waitNotice>[1], expiresAt = Infinity) {
    return (delivery ??= notices(async () => {
      const visible = await registration.getNotifications().catch(() => []);
      if (performance.now() >= deadline || Date.now() >= expiresAt) wait = undefined;
      return display(waitNotice(language, wait), visible, undefined, wait === null);
    }));
  }

  async function prepare() {
    const first = await records(liveKey).catch(() => null);
    if (!first || delivery) return send();
    const result = await lookupWait(SERVER, first.waitToken);
    if (result) language = result.language;
    if (!result || delivery) return send();
    return records(async () => {
      const last = await liveKey().catch(() => null);
      const same =
        last &&
        first.generation === last.generation &&
        first.waitToken === last.waitToken &&
        first.digest === last.digest &&
        first.expiresAt === last.expiresAt;
      const wait = same ? result.wait : undefined;
      return send(wait, first.expiresAt);
    });
  }

  let timer: number;
  const fallback = new Promise<void>((resolve) => {
    timer = setTimeout(() => resolve(send()), limit);
  });
  return Promise.race([prepare(), fallback]).finally(() => clearTimeout(timer));
}

self.addEventListener("push", (event) => event.waitUntil(push()));

async function close(all: boolean, page: string, waiting: boolean) {
  for (const one of await registration.getNotifications()) {
    if (all || (one.data?.page === page && (!waiting || !one.data?.completion))) one.close();
  }
}

async function click(notification: Notification) {
  notification.close();
  const page = notification.data?.page;
  const found = page === undefined ? undefined : await self.clients.get(page);
  await (found === undefined
    ? self.clients.openWindow(__BUNDLED__ ? "/web/" : "/")
    : (found as WindowClient).focus());
}

self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("message", (event) => {
  const { data, source } = event;
  if (!source || !("id" in source)) return;
  const port = event.ports?.[0];
  if (port && accepts(data))
    event.waitUntil(
      records(() => answer(data)).then(
        (r) => port.postMessage(r),
        () => port.postMessage({ kind: "failed" }),
      ),
    );
  if (
    (data?.type === "show" || data?.type === "completion") &&
    [data.tag, data.title, data.body].every((v) => typeof v === "string")
  )
    event.waitUntil(
      notices(async () => {
        const type: "show" | "completion" = data.type;
        if (!(await show(data, source.id, type === "completion")) || !port) return;
        const now = performance.now();
        if (now - answered[type] < 3000) return;
        answered[type] = now;
        port.postMessage(null);
      }),
    );
  if (data?.type === "close" && typeof data.all === "boolean")
    event.waitUntil(notices(() => close(data.all, source.id, data.waiting === true)));
});
self.addEventListener("notificationclick", (event) => {
  event.waitUntil(notices(() => click(event.notification)));
});

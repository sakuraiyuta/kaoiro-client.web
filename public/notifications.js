// The service worker of the client. It shows and closes notifications and answers their
// click, and nothing else. See docs/specs/notifications.md.

let last = Promise.resolve();

/** Begins when what was asked for before is done, whatever became of that. */
function inOrder(event, act) {
  last = last.then(act, act);
  event.waitUntil(last);
}

async function show({ tag, title, body }, page) {
  const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  if (pages.some(({ focused }) => focused)) return;
  for (const one of await self.registration.getNotifications()) {
    if (one.tag !== tag) one.close();
  }
  await self.registration.showNotification(title, { tag, body, data: { page } });
}

async function close({ all }, page) {
  for (const one of await self.registration.getNotifications()) {
    if (all || one.data?.page === page) one.close();
  }
}

/** Leads to the page that asked for the notification, never to another one. */
async function click(notification) {
  notification.close();
  const page = notification.data?.page;
  const found = page === undefined ? undefined : await self.clients.get(page);
  await (found === undefined ? self.clients.openWindow("/") : found.focus());
}

self.addEventListener("install", () => self.skipWaiting());
const acts = new Map([
  ["show", show],
  ["close", close],
]);
self.addEventListener("message", (event) => {
  const act = acts.get(event.data?.type);
  if (act !== undefined) inOrder(event, () => act(event.data, event.source.id));
});
self.addEventListener("notificationclick", (event) => {
  inOrder(event, () => click(event.notification));
});

---
title: Notifications in the server bundle
description: Dashboard-compatible notifications and migration to one bundled worker.
status: proposed
last_updated: 2027-01-01
related_adrs: [7]
related_specs: [notifications, closed-notifications, server-bundle, connection]
---

# Notifications in the server bundle

**Purpose.** Without opening the dashboard, an operator can receive the same
notifications under the same conditions in `/web/`, and logging out stops them.
This design has an explicit limitation on the last part: the current server
cannot guarantee a stop when cleanup is lost or an old request races logout.
The result is not a claim of an unconditional stop; see [Stopping](#stopping).

This is a proposed change, not a description of the first bundle. It supersedes
the bundle exclusions in [page notifications](notifications.md) and
[closed notifications](closed-notifications.md) only for the bundled mode.
The separate-origin trusted-web client keeps those specifications and its
existing bearer-based worker and behavior.

## Sources and browser observation

The dashboard currently registers `/notification-worker/sw.js` with its default
scope `/notification-worker/`, not `/`. It holds a registration directly rather
than requiring its own page to be controlled. The bundled registration is
`/web/notifications.js`, with scope `/web/`. Neither is the separate-origin
client's root registration. The worker does not intercept navigations or API
requests.

On Chrome 157.0.8103.38, a headed normal profile with notification permission
and a real push subscription returned the same subscription on a second
`subscribe` for one registration, but different endpoints for another scope
on the same origin and for another origin. A separate browser run registered a
`/web/` worker from `/index.html`; that dashboard page was not controlled, but
both it and `/web/index.html` were visible to the worker through
`clients.matchAll({includeUncontrolled: true})`. A headless run could register
workers but push subscription returned `AbortError`; it is not evidence about
subscription equality. These are observations of that browser and setup, not a
claim that push delivery or all browsers behave identically.

## Events and user controls

Keep the dashboard's existing event conditions and settings in bundled mode:

- A first observation of an agent already waiting, an entry into
  `waiting_input`, `waiting_permission` or `waiting_question`, and the
  dashboard's input-to-permission/question transition use the same dashboard
  notification rules. Turn-end notification is enabled by default and may be
  disabled globally or for an agent; permission and immediate-question alerts
  remain enabled. A page notification requires a live current login and browser
  permission, as on the dashboard. It is not gated on page focus.
- Live escalation and an action-needed marker also use the dashboard rules,
  titles, language and sound settings. Preserve the dashboard's opt-in/out and
  per-agent choices. Its summary preview setting is on by default; use it only
  for the same page-notification cases as the dashboard, not for closed push.
  Explain that a preview or agent name may be visible on a lock screen.
- Closed push continues to use the existing server's eligibility: work to an
  eligible wait, or input to permission/question; no first-sight alert,
  replay, marker or escalation solely from closed push. Pushes are best effort,
  can merge within the server's approximately 30-second interval and can be
  late or lost. Do not promise notification history or delivery.

Show the dashboard-equivalent settings and a distinct closed-push switch in
`/web/`, with language and agent exclusions. For a browser already permitting
page notifications, page alerts follow the dashboard's settings. For an
undecided permission, a visible user action asks the browser; this differs from
the dashboard's automatic request and supports browsers requiring a gesture.
Closing the tab never grants consent. Closed push requires explicit opt-in.
The dashboard and bundle controls describe that closed push is shared in this
browser profile: changing it in either changes it for both.

## One worker and migration

The recommended design has the updated dashboard and bundled pages both use
the **same** `/web/notifications.js` registration and its one subscription.
The dashboard obtains that registration explicitly; it does not need the
worker to control `/index.html`. The worker serializes subscription, stop and display operations and stores only the choices and state needed for
those operations. Updated pages use that worker for notifications, including
on desktop, rather than independently constructing desktop notifications.
When a valid shared push registration is active, wait notifications use the
worker's existing shared tag and coalescing path, so the page and push do not
create independent visible copies. When push is off, page events from both
clients go through this same worker; identify the same live event when its
existing ID is available and replace matching visible notifications with the
same tag. Retain the dashboard's distinct escalation semantics. OS behavior,
late events, an already dismissed notification, and events without a common ID
mean this is not an exactly-once alert guarantee.

For an existing dashboard opt-in, upgrade both clients in the same release.
Before creating the new subscription:

1. Find the legacy registration by its exact `/notification-worker/` scope,
   read its subscription and saved preferences, and detect old dashboard
   windows using `clients.matchAll({includeUncontrolled: true})` plus a
   versioned page handshake. A non-response is not proof that a page is new.
   If an old or unresponsive dashboard page can still write the old
   registration, ask the person to close or reload it and defer migration.
2. With the current cookie, request server removal of the old endpoint and
   unsubscribe that endpoint in the browser. Close legacy visible
   notifications and confirm the local subscription is gone. Do not create
   the new subscription if either removal cannot be confirmed; show retry and
   the existing stop warning. A success response is not proof that another
   login's record was deleted.
3. Transfer preferences and opt-in only when the current session and prior
   consent can be established. A missing or ambiguous identity, including a
   shared-token login without a stable person identity, requires a fresh opt-in.
   Activate the new worker and subscribe once. If setup fails, show that push
   is off and offer retry. A message already queued by the old push service can
   still arrive during migration; do not claim otherwise.
4. Keep the legacy worker asset available during the transition. Do not remove
   its registration while an old page may use it. An outdated dashboard page
   opened later can still try to register the legacy worker; the new client
   asks for a reload when it detects one. Without cooperation from that old
   page, preventing every later duplicate registration is not guaranteed.

One alternative is retaining separate dashboard and bundle subscriptions and
coordinating their delivery through shared state. This needs cross-worker
coordination and cannot stop an old worker or an already queued push reliably;
it leaves two server subscriptions. The shared registration is smaller and
makes the normal updated path have one producer.

This decision covers one browser profile and storage partition. Different
profiles, browsers, devices, and separately installed Home Screen apps may have
independent subscriptions and can each notify. Do not invent a cross-device
identity to hide that distinction.

## Cookie registration and ownership

The page uses the same-origin cookie session with the existing `/api/push`
contract. It reads the public key, checks the live privileged session, gets or
creates the browser subscription on a user opt-in, and PUTs the subscription,
language, turn-end choice and exclusions. Check the public key against an
existing subscription and stop/re-subscribe on a key change. Treat a failed or
unknown save as unconfirmed, not On. Surface expiry and refresh on a later
open while consent and the same session remain valid. The existing cookie
lease limits a push subscription to at most approximately three days and not
past login expiry; a closed worker does not renew a login. The server remains
authoritative for role and lease. No bearer, cookie value or credential goes
into worker storage, notification data, URLs or logs.

A new login, expiry, lost role or a different account invalidates pending
setup and old notifications. Use a generation for in-flight page and worker
operations, recheck it after asynchronous steps, and serialize a stop with a
subsequent setup. Do not infer that two sessions are the same person from an
empty `user` or a shared credential. A successful old asynchronous request
must not update the new page's state or delete a later login's subscription.
At account change, clear old page state and require a fresh opt-in unless the
server can establish the same login and previous consent. Never show one
account's notification content under another account's session.

### Stopping

On Off or logout, invalidate local work immediately, close displayed
notifications, request server DELETE with the old cookie while it is usable,
and unsubscribe the local endpoint. Logout must remain available if the
network is unavailable. Record an unconfirmed removal and show the existing
warning to clear site data before sharing the device; offer retry when possible.
On `401`, expiry, or a role change, stop local display and subscription and
require authentication; never silently re-enable for a new login.

The present server queues logout cleanup asynchronously and may drop it, while
an in-flight old PUT can arrive after logout and recreate a registration. The
issue 2215 cookie rejection is memory-only and can be lost on process restart
or eviction. A delayed push already accepted by the push service can also
arrive. A worker may have to show a generic notification for a push even if a
lookup fails because the subscription is user-visible. Thus a clean confirmed
local unsubscribe stops ordinary future delivery to this subscription, but the
current design cannot prove that absolutely no notification can arrive after
logout or that server cleanup always completed. Fixing that server guarantee
would need a separately reviewed change; do not imply that a local generation
cancels a request already accepted by the server.

## Opening a conversation

For a push, extend the **cookie-authenticated** `/api/push/wait` response with
the current eligible agent ID; preserve the trusted-web response contract.
The server resolves the ID from the same owner and lease it already checks.
The worker displays no conversation body from push. A page notification carries
the originating agent and, where available, request or marker ID. Do not put
credentials in notification data.

On a press, revalidate the current cookie session and the wait before using the
push destination. Focus an existing same-origin bundled tab only after it
confirms a matching current login and accepts a validated navigation message;
otherwise open `/web/` with a validated local fragment, wait for authentication
and resolve the agent to its current conversation. Never use a server-supplied
arbitrary URL. If authentication, role, agent mapping, current wait or matching
login is absent, open the neutral `/web/` landing or login screen instead.
A stale notification must not open another person's conversation. If the
browser refuses focus or open, leave delivery to its normal notification UI.

## Availability, packaging and updates

On insecure non-loopback HTTP, where secure-context APIs are unavailable, keep
the in-page waiting indications and explain that browser notifications need
HTTPS. Do not prompt or claim push is on. Loopback may be a secure context;
feature-detect rather than checking a URL string alone. Explain blocked or
unavailable permission and offer retry without losing ordinary in-page use.

On iPhone and iPad, require a capable iOS/iPadOS version, HTTPS, a Home Screen
web app, and a user action for permission. [WebKit documents][ios-push] this
support from iOS and iPadOS 16.4. Explain how to add it to the Home
Screen when needed. Test on real devices: installed apps and Safari may have
separate storage and subscriptions. Browser and operating-system power or
permission settings may still suppress delivery.

The trial server has no configured closed-push service: keep its page
notifications where supported but show closed push as unavailable, without
changing trial server configuration. The separate-origin build retains its root
worker, bearer credentials and current UI/semantics. Share presentation and
pure event formatting where practical; keep registration, cookie ownership and
mode-specific event selection separate.

The worker is served as `/web/notifications.js`, scope `/web/`; set explicit
`worker-src 'self'` in the bundled page's CSP and verify the dashboard's CSP
allows this same-origin worker. Serve the worker with revalidation/no-cache,
keep a stable URL, call `registration.update()` on an appropriate page open,
and activate a compatible update without dropping pending stop operations.
Do not cache credentials, API responses or the application through this worker.

Add the worker to the server's static allowlist and packaged client assets in
bundle unit 3, alongside the client and dashboard changes. Unit 2 is already a
frozen review candidate and must not be amended for this proposal. Do not ship
the new settings until the asset, CSP, server API and both clients are present.

## Verification and landing

The following are acceptance work for implementation, not measurements claimed
by this document:

- Exercise real `/web/` and dashboard pages against the server with push on and
  off, both open in either order, one closed, and all closed. Assert one current
  registration and one normal-path wait display for one profile; cover each
  dashboard event and each global/per-agent setting. Check notification content,
  replacement, preview privacy, localization, sound and 360 px controls.
- Test old-dashboard migration, multiple old tabs, nonresponsive tab, failed
  server DELETE, failed unsubscribe, delayed old push, no prior consent, and
  ambiguous shared-token identity. A failed step must not produce a new
  subscription or falsely display On.
- Cover expiry, logout, role loss, account switch, an old delayed PUT and DELETE,
  same-second logins, key rotation, network loss, and server restart/eviction.
  Verify the actual remaining failure rather than asserting absolute stopping.
  Check no credentials or endpoint appear in URLs, notifications or logs.
- Press a live notification with a matching tab, no tab, stale wait, missing
  agent, changed login and denied focus/open. Verify the neutral fallback and
  the cookie-only response extension; trusted-web clients remain compatible.
- As negative controls, independently disable the generation check, legacy
  unsubscribe, shared registration choice and cookie/lease validation; the
  corresponding tests must fail. Also test a valid independent browser profile
  so the suite does not accidentally assume a global single subscription.
- Use real Chrome for same/different scopes and actual push delivery; check
  packaged worker URL, caching headers, CSP and update across versions. Manually
  check Android Chrome and an iPhone/iPad Home Screen install, including denied
  permission, logout, click navigation and insecure HTTP. Record browser/OS
  versions and any untested device. Simulated push and unit tests do not prove
  real background delivery.

Suggested landing units, subject to design review: (1) cookie-only push lookup
and server packaging plus dashboard migration; (2) bundled UI and shared worker,
released together with unit 1. Each is an L change with its own implementation
review; neither alone is a user-facing rollout. Approximate implementation plus
tests: server 100-200 lines, dashboard 120-220, bundled client/worker 450-750,
packaging 40-80. These are planning estimates, not limits. Expected files are
`dashboard/src/lib/notify.ts`, dashboard settings and worker registration,
`server/lib/kaoiro_server_web/controllers/push_controller.ex`, server static
and security-header configuration, and the bundled client's notification UI,
worker and related tests. Confirm exact paths against the implementation base.

[ios-push]: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/

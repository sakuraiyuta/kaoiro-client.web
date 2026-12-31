---
title: Notifications in the server bundle
description: Cookie-specific differences for the two existing notifications.
status: proposed
last_updated: 2027-01-01
related_adrs: [7]
related_specs: [notifications, closed-notifications, server-bundle]
---

# Notifications in the server bundle

**Purpose.** Use the two existing notifications in `/web/` with the same controls,
conditions and wording as the separate-origin client, and stop them at logout.
[Page notifications](notifications.md) and [closed notifications](closed-notifications.md)
are normative except for the differences below. Sound and message previews are out of scope.

## Worker and dashboard

Serve `/web/notifications.js` with scope `/web/`; keep dashboard's independent
`/notification-worker/` registration. Build the existing worker for bundle mode,
use the `/web/` registration for its controls and focus checks, and open `/web/`
on a notification click when the original page is gone. Do not change the dashboard.
On closed-push On, remove `kaoiro:push-consent:v1` from same-origin localStorage,
read the exact dashboard registration, hash its endpoint, DELETE it using the current
cookie, then unsubscribe it. Do this even if no dashboard page is open. If the
subscription is absent, still clear the saved choice. Attempt unsubscribe even if
DELETE fails; do not unregister the worker. On failure or later dashboard
re-enrollment, show the existing duplicate warning:
“If the dashboard also sends notifications, you may get two.” The same warning covers
the two open-page clients. An already-open dashboard keeps in-memory state; removing
its stored choice does not synchronize that state. Old in-flight work can race.
Chrome 157 verified different push subscriptions for the two scopes and verified
that a `/web/` worker may be registered from the dashboard page. These observations
are browser-specific; no new coordination or exactly-once guarantee is added.

## Cookie and ownership

Cookie mode uses same-origin credentials, not bearer or PushWait tokens. The worker
uses `X-Push-Device` with the SHA-256 digest of its own subscription for
`GET /api/push/wait`; it never stores the cookie. GET `/api/push` with that digest
returns the key and current `expires_at`; PUT returns 204, so read status after PUT.
A successful privileged cookie session is the kept login: it has the server's
three-day sliding lifetime and thirty-day absolute limit. No device-login checkbox
or token refresh is involved. Keep the existing push expiry and failure wording.

| Rule | Cookie-mode treatment |
| --- | --- |
| R1 | Check the current cookie session on the same occasions; a 401 ends it, a network error alone does not. |
| R1a-d | Treat an authenticated cookie as kept; use the opaque user if present. A new login resets the old state. Shared-token logins have no user: use an explicit signed-in marker, never the empty login-screen marker, and require fresh consent on a new login. Two shared-token users switching without a detectable login boundary cannot be distinguished. |
| R2 | Keep the transactional generation, pending removal, local unsubscribe and notice cleanup; DELETE with the old cookie while still available. |
| R3 | Keep named/Off/all stop semantics and do not wait for cleanup before logout. Cookie logout is shared by bundled tabs. |
| R4 | Save consent and digest only after PUT and a successful status read for the current generation and subscription; no wait token is saved. |
| R5 | Keep lost-binding detection and the new-press requirement. |
| R6 | Keep the read and generation checks; renew only while the current cookie session is live, not from a closed worker. |
| R7 | Keep ordering and invalidate old attempts on stop, logout or a new login. |
| R8 | Keep fallback unsubscribe, retry and the existing warning: “Could not confirm that notifications stopped. Before sharing this device, clear this site's data in the browser settings.” Never retain a credential for retry. |
| R9 | Finish pending local removal before new work; failed cleanup still shows the existing generic push text. |
| R10 | Keep the generation, digest, expiry and deadline checks, one display and generic fallback. Use cookie plus digest for lookup, with no PushWait token. |

The server may lose logout cleanup, an old PUT may arrive after logout, and an
already-sent push may still arrive. This is the dashboard's present guarantee,
not an unconditional promise that no notification can appear after logout.

## Availability and packaging

Use the existing unavailable-browser wording on insecure HTTP and unsupported
browsers; the in-page waiting count remains. In trial mode with no server push
key, use the existing push-unavailable message. A capable iPhone/iPad needs the
Home Screen app and a user gesture; where unavailable use the same existing text.
Android and iPhone/iPad real-device behavior is unmeasured. Browser support is
not a promise of delivery.

Bundle unit 3 adds the worker asset to the server's static file list and sets
`worker-src 'self'` for `/web/`. Keep the stable worker URL, update and cache
behavior of the existing notification specifications. Change no server API,
dashboard code, separate-origin behavior or frozen unit 2.

## Checks and landing

Test cookie PUT 204 and status expiry, cookie lookup and 401, logout, account
change including absent `user`, R1-R10 generation/cleanup races, and focus/click
under `/web/`. Test dashboard consent removal, existing/absent subscription,
DELETE/unsubscribe failure and the existing duplicate warning. Use negative
controls for cookie-vs-bearer, wrong scope, skipped unsubscribe and late save.
Check unavailable HTTP and trial, CSP and packaged worker URL; retain the
separate-origin tests. Confirm with real Chrome subscription **and delivery**
and dashboard-to-bundle switching; phone tests require operator devices.
These are implementation checks, not measurements claimed by this proposal.

One L implementation unit: shared notification/auth modules and bundled UI/tests,
plus the server static allowlist/CSP in bundle unit 3. Estimated implementation
and tests: client/auth 90-120, worker 50-70, tests 140-180, server 10-20;
290-390 added/deleted lines total. This is a planning estimate, not a limit. A
separate implementation review follows the independent review of this design.

---
title: Notifications in the server bundle
description: Cookie-specific differences for the two existing notifications.
status: accepted
last_updated: 2027-01-01
related_adrs: [7]
related_specs: [notifications, closed-notifications, notification-sound, server-bundle]
---

# Notifications in the server bundle

**Purpose.** Use the two existing notifications in `/web/` with the same controls,
conditions and wording as the separate-origin client, and stop them at logout.
[Page notifications](notifications.md) and [closed notifications](closed-notifications.md)
are normative except for the differences below. The [sound](notification-sound.md) of a
page notification is the same in both builds. Previews are out of scope.
The cookie-login baseline is commit `16a85c7974a7743be7d1b5891dfdc98ea2b92d16`.
Unit A delivers page notifications; unit B delivers closed-tab push.
In the bundle, both notification controls are in Menu at every width.

## Worker and dashboard

Serve `/web/notifications.js` with scope `/web/`; retain dashboard's independent
`/notification-worker/` registration and do not change dashboard code. Build the
existing worker for bundle mode. Its controls and focus checks use `/web/` only;
a focused dashboard window must not suppress a bundled page notice. On click,
focus the originating page if present, otherwise open `/web/`. Keep existing worker
update and cache behavior. Chrome 157 confirmed distinct subscriptions for the two
scopes; actual push delivery and mobile devices remain unmeasured.

Only after a person presses closed-push On and the new registration is saved,
remove `kaoiro:push-consent:v1` from same-origin localStorage, find the exact
`/notification-worker/` registration, DELETE its subscription digest using the
current cookie, then unsubscribe it, including when DELETE fails. Clear the
choice even without a subscription; do not unregister the worker. Do not do this
on automatic re-registration. Failed bundle registration leaves dashboard intact.
The always-visible duplicate warning covers failure, later dashboard enrollment
and two open pages; open dashboard state and in-flight work can race.
The page may unsubscribe after the first failed stop while another login races it.

## Cookie and ownership

Select the push transport once at build time. Bundle code uses same-origin cookie
credentials, never `Authorization` or a stored cookie; the device build keeps its
existing bearer and PushWait transport. A cookie 401 needs no authentication
challenge. A stale DELETE's 401 must not end a newer login. For `GET /api/push/wait`
the worker sends `X-Push-Device`, the SHA-256 endpoint digest; it keeps no cookie.
PUT returns 204; read `GET /api/push` with that digest for `expires_at` and `public_key`.
The privileged cookie session is the kept login; it has a three-day sliding
and thirty-day absolute limit. Keep existing push expiry and failure wording.

The owner is the ticket's opaque `user`, or a nonempty marker outside its
base64url alphabet when `user` is absent. Shared-token people cannot be
distinguished without a login boundary. Login generation changes at logout and
a new login, even for the same owner; reconnecting alone does not change it.
The saved record holds consent, choices, digest and `expiresAt` as well as owner,
generation and pending removal. For R5, R6 and R10, the lookup key means the pair
of digest and expiry, not a PushWait token. Never store credentials in the worker.

| Rule | Cookie-mode treatment |
| --- | --- |
| R1 | On signed-in focus or restore, and before a dialog check or refresh sync, verify the current owner by ticket. A signed-out focus only retries stops; restore does nothing. Startup 401 permits an ownerless check. Failed checks leave enrollment alone. |
| R1a | A different owner or empty record stops and clears consent and choices. Preserve consent for a returning known `user`. |
| R1b | A 401 means no login; check and stop as specified. |
| R1c | Not applicable: cookie mode has no tab-only login. |
| R1d | Same owner with a valid cookie: keep the existing check. |
| R2 | Keep transactional generation, pending removal, local unsubscribe and notice cleanup; DELETE while the old cookie is available. |
| R3 | Keep named/Off/all semantics and never delay logout for cleanup; cookie logout is shared across bundled tabs. |
| R4 | Save consent, choices, digest and expiry after PUT and a successful status read for the current generation and subscription. |
| R5 | Keep lost-binding detection and the new-press requirement. |
| R6 | Keep read and generation checks. After each successful session refresh, read and save the server's actual expiry for the current binding; never renew from a closed worker. |
| R7 | Keep ordering and invalidate old attempts on stop, logout or a new login. |
| R8 | Retry stops on focus, narrowing only `all` to `owner` and never directly unsubscribing on retry. Keep fallback unsubscribe on the first failure and the warning as a fault mark in the bar, including on the login screen. Never retain a credential for retry. |
| R9 | Finish pending removal before new work; failed cleanup still shows generic push text. |
| R10 | Keep generation, digest, expiry and deadline checks, one display and generic fallback; look up with cookie and digest. |

If refresh leaves the expiry unchanged, retain it and read again after the next
periodic refresh. If status has null expiry with saved consent and a known `user`,
try the normal open-registration PUT once for the matching binding, not in a loop.
For a shared-token login with saved registration, read status before any automatic
PUT (open, sign-in, choice or language change). If expiry is null, clear consent
and do not PUT until another press. Logout and 401 also clear consent; ordinary
expiry can require another press. Null means `expires_at: null` in a 200 response.
For shared tokens, on network failure, 503 or disabled, retain consent and defer PUT.
A known `user` who returns after logout retains consent and resumes without a press.

| Event | Stop and cleanup |
| --- | --- |
| Own logout | Dispatch the all-owner stop and close page notices before discarding the cookie, without delaying logout. |
| Another `/web/` tab logs out | On `kaoiro-logout`, stop and close page notices. |
| Current cookie 401 | Stop, close page notices and end the current login. |
| Accepted `user` changes | Stop the old owner, close page notices and recreate `News` for the new user. |
| Privilege is lost | Stop closed push and close page notices. |

Recreate `News` on logout, 401, privilege loss and user change.

## Availability, limitations and packaging

Keep the existing unavailable-browser text on insecure HTTP and unsupported
browsers; the page waiting count remains. In trial mode with no push key use the
existing push-unavailable text. Capable iPhone/iPad requires a Home Screen app
and user gesture; otherwise use the same unavailable text. Android and iPhone/iPad
real-device behavior is unmeasured. Browser support does not promise delivery.
Dashboard refresh can extend a bundled server lease even when `/web/` is closed;
the worker's stored expiry still limits named lookup until this client refreshes.

The server may drop logout cleanup or refresh under load, an old PUT may arrive
late, and an already-sent push may still arrive. Dashboard logout with no `/web/`
tab cannot locally unsubscribe this worker. A late PUT response can overwrite a
later cookie; an old tab's PUT can register under the cookie's current person.
These are limits of the existing server, not an unconditional stop guarantee.

Bundle unit 3 adds the worker to the server static allowlist and sets
`worker-src 'self'` for `/web/`; keep the API, dashboard and separate-origin
behavior. Include `notifications.js` in the archive, packager and release workflow. Update `server-bundle.md`, `notifications.md`,
`closed-notifications.md`, `plans/server-bundle.md` and the deployment guide
with their current contracts when implementation lands.

## Checks and landing

Test ticket pending and network failure, cookie 401 without a challenge, stale
DELETE 401, same-user return, shared-token null expiry with zero PUTs until a
press, role loss and every stop event above. Test refresh and actual expiry,
including unchanged and null; R1-R10 ownership, generation, cleanup and late
saves; cookie PUT 204 and status lookup.
Test On after save, failed bundle registration, missing dashboard subscription,
DELETE/unsubscribe failure, no automatic dashboard removal and the always-visible
warning. Test focus and click under `/web/`, HTTP, trial, CSP and worker packaging.
Keep the bundle build checks for no `Authorization` and no device-only code.
Change the checks for `/api/push`, `serviceWorker` and `notifications.js` to present.
Retain separate-origin tests; use negative controls for cookie vs bearer, wrong
scope, skipped unsubscribe and late save. Confirm real Chrome subscription and
delivery and dashboard-to-bundle switching. Phone tests require operator devices.

The L design has unit A (page notifications) and unit B (closed-tab push).
Targets are 350 and 650 lines; report before writing if either is likely to
exceed its target by at least 20%. Independent reviews precede landing.

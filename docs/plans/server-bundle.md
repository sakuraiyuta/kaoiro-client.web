---
title: Implement the server bundle in three units
status: draft
last_updated: 2027-01-01
---

# Implement the server bundle in three units

One kaoiro-client.web release can serve the
[server-bundle contract](../specs/server-bundle.md) on every supported
kaoiro origin. [Issue 34](https://github.com/sakuraiyuta/kaoiro-client-ng/issues/34)
is L because login, public distribution and visible behaviour change.
Each unit has a separate implementation review and lands in order.
Estimates are added plus deleted lines, including tests and docs.

| Surface | Scope |
|---|---|
| Protocol | No change to the channel or cookie API shapes. A companion change adds a fixed OAuth return selector. |
| Schema | No stored-data schema or migration. The release adds build identity metadata. |
| Permissions and authentication | Cookie login in the server's trust boundary. The server keeps its role and lifetime checks. |
| Release and deployment | Two build targets, a versioned release archive and a pinned consumer in issue 2212. |
| Shared fixture and harness | Expand kaoiro-client.web's build verification. Issue 2212 owns real-image CI. |
| Dependency lock | Use the pinned toolchain and dependencies. No new runtime dependency is planned. |

Cookie updates may overlap across tabs. Browser CSP, non-loopback HTTP,
the installed server and the release service are external prerequisites.
Client parity, notification transfer, default switching, dashboard
removal and deployment are separate work. The inspected baselines are
kaoiro-client.web `db0efec6cfaba61fd2b84cf685cfa253f97d5965` and server
`1027267cb08b417b7ebe5af274205a48263e8781`.

## Unit 1: build targets and plain HTTP

Estimate: 150–250 lines. This unit can land before server routing, login
UI approval or a public release. It delivers a buildable preview entry for
the server bundle. Unit 2 replaces the preview with the cookie UI, and
unit 3 packages it.

### Files and behaviour

- `package.json` adds `build:bundle` as `vite build --mode bundle`.
  Write the bundle to `dist-bundle/` and ignore that directory in Git
  and Prettier. Keep the current device command, origin and `dist/`
  output. Reject a nonempty `KAOIRO_SERVER_ORIGIN` for the bundle.
  Preserve existing validation of the device target and the deterministic
  Vitest device default. Both targets use the current app version.
- `vite.config.ts` selects a single HTML module entry in the build,
  using Vite's pre-transform hook
  (`transformIndexHtml` with `order: "pre"`). Keep `/src/main.ts` for
  device, replace it with `/src/bundle.ts` for mode `bundle`. The template
  in `index.html` is shared. There is no browser branch that imports both
  entries. Bundle mode sets `base: "./"`, emits the own-CSS head
  reference as `./assets/own-css-<hash>.js`, skips CSP meta injection and
  does not install the notifications build plugin. The device build keeps
  its present asset base, CSP, own-CSS head reference and worker script.
  Use [Vite's public base handling](https://vite.dev/guide/build.html#public-base-path)
  for the icon and generated asset references. The manually injected
  head script is explicitly made relative for the bundle.
- `src/config.ts` receives a statically supplied server origin for the
  device entry and an origin-less constant for the bundle. In the latter
  it derives protocol, hostname and port from `location.origin`. Preserve
  the transport's current socket path assembly. The preview entry
  `src/bundle.ts` loads the existing base CSS and this configuration.
  It has no login adapter, worker or network activity. Use it to check
  asset loading at `/web/index.html`. The config test checks HTTP
  and HTTPS origins with non-default ports. Unit 2 checks actual
  connection destinations with the full bundle entry.
- Add a small `src/protocol/uuid.ts` helper with the dashboard's
  [implementation](https://github.com/sakuraiyuta/kaoiro/blob/1027267cb08b417b7ebe5af274205a48263e8781/dashboard/src/lib/uuid.ts)
  as the reference. Use native `crypto.randomUUID()` where available.
  Otherwise use `crypto.getRandomValues` with a 16-byte buffer, set the
  RFC 4122 v4 and variant bits and format the canonical UUID. Replace
  the four page calls in `src/protocol/connection.ts` (sheet request),
  `src/auth/session.ts` (device login ID), `src/models.svelte.ts`
  (model request) and `src/attachments.svelte.ts` (file IDs).
  `src/auth/enrollment.ts` is used by the device notification worker.
  Its separate UUID call stays in that secure-context-only entry.
- Update `docs/guides/development.md` with the two commands and the
  preview limit. The public deployment guide follows units 2 and 3.

### Tests and negative controls

Use `test/build-targets.test.ts` for production builds of both
targets through the real Vite configuration. `pnpm verify` runs the tests
through its existing Vitest step. Check the emitted chunk module
records for the selected entry and the absence of the other entry.
Check the expected icon and style references and the actual own-CSS
script at the generated URL. Resolve relative references against
`/web/index.html`. Assert the device build still emits its policy for the
configured HTTP/WebSocket destination and its worker. Assert the bundle
has no meta CSP, worker, baked server origin, `/oauth/device`, or
`Authorization` in any emitted JavaScript. Assert the device build has
no `/session/new` in emitted JavaScript. Retain positive assertions for
device grant and bearer code in the device output. Unit 2 adds the
positive assertion for the cookie endpoint in the bundle output.
Build the bundle after the device build and verify the contents of
`dist/` stay byte-identical.

In one disposable build mutation, replace static entry selection with a
browser decision that keeps both entries available. The bundle exclusion
test must reject the device endpoints and credentials code even if no
request to them is made. Use the same control in unit 2 to confirm that the
device output also rejects the cookie endpoint once it exists. A separate
negative input supplies a server origin to the bundle build and must fail.

Extend `test/connection.test.ts` with a real `Connection` attempt with
the state-sheet capability and its startup envelopes, with native
`randomUUID` absent and real `getRandomValues` available. Observe both
`live` and a `read_state_sheet` request with a v4 UUID. Restore the native
call at that use site once to ensure the test fails. A small helper
test pins native delegation and the fallback format. One source-tree
test allows direct `crypto.randomUUID` calls only in the helper and
device worker. Add a direct call elsewhere as its negative control.

## Unit 2: cookie login and UI

Estimate: 400–650 lines. Before UI implementation, review a visual
example of the login screen with the operator in both languages on
desktop and phone. The cookie protocol work reuses the normal
`Connection` and the existing server endpoints. The complete browser
check needs compatible server routing from issue 2212.

### Files and behaviour

- `src/bundle.ts` mounts the shared app with a cookie session. Add
  `src/auth/cookie-session.ts` for cookie HTTP, checking and retry,
  expiry, logout signalling and login-generation checks. Put existing
  device composition in `src/main.ts`; keep bearer API, storage and
  push modules reachable only from the device entry. Move the minimum
  needed composition out of `src/app.svelte.ts` so that both entries use
  its existing connection and workspace. An initial ticket attempt
  can run while the cookie UI shows checking. A current 401 moves it
  to signed out. The app can start an attempt after a successful token
  exchange or an explicit retry from signed out.
- In `src/app.svelte.ts` and `src/protocol/connection.ts`, apply the
  cookie session's identity comparison at the current ticket boundary
  before opening the socket. On change, clear the saved projection and
  end the previous workspace before any new join can publish. Keep the
  new attempt active. Once an old attempt is invalidated, its result
  cannot trigger an identity change or apply to a newer login. Same
  identity keeps stale state and drafts. In `src/personas.svelte.ts`
  resolve manifest paths before authorising them for the existing image
  reader. Keep Markdown host blocking in `src/ui/markdown.ts`.
- Add `src/ui/CookieLogin.svelte`; use it from the bundle entry through
  `src/ui/Root.svelte`. Keep the device login component in the device
  entry. In `src/ui/Bar.svelte` and `src/i18n/{en,ja}.ts`, expose the
  menu link, confirmation, build versions and copy in the
  [spec](../specs/server-bundle.md#words-on-the-page). Select device
  notification controls and callbacks only in the device composition.
  Share the existing dashboard-link URL construction across
  `WaitingList.svelte`, `PermissionCard.svelte`,
  `AgentPermission.svelte` and `Notes.svelte` under `src/ui/`.
  Reuse the direct legacy path for the bundle's reciprocal link.
- Update `README.md`, `docs/features.md`, `docs/guides/deployment.md`
  and the notification specs for the new hosting option and the first
  bundle's in-page-only notification behaviour.

### Tests and negative controls

Extend the existing connection, Markdown and notification UI tests.
Add focused cookie session and login UI tests. Cover successful login,
signed-out and failure states, trimmed and cleared token input, allowed
providers and OAuth errors, removal of credential query parameters,
viewer demotion, and the reciprocal link from both UI locations.
Exercise initial backoff and manual retry through the connection entry.
Check the bundle's emitted cookie endpoint and the absence of
device-flow and notification work through the build tests in unit 1.

| Guarantee under test | Removing this protection must fail the test |
|---|---|
| Within one login, an identity change clears the old workspace before the new join; equal identity keeps it while stale. | Drop the comparison of optional `user` values, including the two presence transitions. |
| A ticket with absent `user`, then a 401, then a new login with absent `user` still starts a clean workspace. | Carry forward the old workspace across a 401. |
| Old responses cannot repopulate state or end the new login. | Remove login/attempt comparison in the delayed result path. |
| A signed-out tab returning to view cannot probe the cookie. | Let the visibility or restore handler probe that tab. |
| After the logout notice and before the DELETE response, a ticket would still be valid. No reconnect request may be sent in that interval. | Stop listening to `kaoiro-logout` in bundled kaoiro-client.web. |
| Agent text links to the server render as text, and out-of-scope image paths never receive a credential. | Remove the canonical host block for agent links or use the raw, pre-normalisation image path. |
| Bundled UI and startup leave notification ownership with the dashboard. | Inject a worker registration into bundled startup; enable a hidden-by-mode notification control. |

With the real server in a disposable browser environment, join as
viewer and operator over HTTPS and plain HTTP on a non-loopback host.
Check OAuth callback routing, token login, single-use trial redemption
and replay refusal, a bundle version paired with the actual server
version, and both logout directions with two tabs. Use the real browser
cookie jar to measure an in-flight refresh completing after logout and
an in-flight 401 completing after a new login. Record the outcome on a
fresh request as well as in page state. Both risks concern the existing
server cookie contract. If the cookie comes back after logout or a
new login is displaced, record a separate server issue and resolve it
before making kaoiro-client.web the standard client. This result does not stop
initial bundled integration by itself. Issue 2212 owns the real-image
acceptance test and image pin controls.

## Unit 3: tagged bundle release

Estimate: 150–250 lines. Package the reviewed bundle from units 1 and 2.
Publication is an operator decision.
Mark the server-bundle spec and its index entry accepted when unit 3 lands.

- `.github/workflows/release.yml` runs on the existing `v<version>` tag.
  Check out its commit, require the tag version to equal `package.json`,
  install from the frozen lockfile and run `pnpm verify` in a job with
  `contents: read`. Run the packaging script for the tagged commit.
  Record the checked-out
  commit and version in `build-info.json`. Pass the completed files
  to a separate upload job with `contents: write`. Upload to the draft with
  `gh release create --draft --verify-tag` and the archive and checksum
  paths. The tag must already exist. Document the approval and manual
  publication step using the
  [release command's contract](https://cli.github.com/manual/gh_release_create).
- `scripts/package-bundle.mjs` calls the same Vite bundle target as
  `pnpm build:bundle` through the build API, into its temporary
  staging directory. Generate `THIRD-PARTY-NOTICES.txt` from the
  locked dependencies represented in the build. Use the returned
  chunks' module records to identify
  shipped packages, including Svelte runtime code, and read their license
  and notice files at the installed versions. Make sure any embedded
  helper code emitted by Vite and Rolldown is covered by their notices.
  Collect the notices before creating the tarball. Archive the listed
  root files and assets, plus `LICENSE`, without an enclosing directory. Write the SHA-256 and archive basename to
  the release checksum file. The server uses the versioned archive URL and
  its independently committed pin.
- `test/package-bundle.test.ts` runs packaging in a temporary directory
  with the real bundle and verifies version/revision, member paths,
  notice coverage of shipped dependencies and the archive digest.
  A mismatched tag-version input, missing licence or missing built
  input must fail before upload. As negative controls, bypass the
  version guard and the missing-license check once and observe each
  associated test fail. Use the build's dependency records rather than
  a hand-written list to check coverage, with at least one dependency's
  observed name, version and licence text compared directly.
- Update `docs/guides/deployment.md` with the artifact and publication
  procedure. Before publication, compare the draft's downloaded bytes,
  digest and build metadata to the reviewed commit. No public release
  is part of testing the workflow or this design.

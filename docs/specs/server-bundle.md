---
title: Server bundle and cookie login
description: Co-hosted login, the build boundary and the server integration contract.
status: accepted
last_updated: 2027-01-01
related_adrs: [7, 9]
---

# Server bundle and cookie login

A compatible kaoiro server can serve one prebuilt kaoiro-client.web
release on its own origin. The client uses the server's existing cookie login. The
[separate-origin build](connection.md) keeps its device flow, existing
bookmarks, saved logins, client ID, CSP, and worker at `/notifications.js`
with scope `/`. See [ADR-0009](../adr/0009-server-bundle-and-device-build.md)
and the [implementation plan](../plans/server-bundle.md).
The [distribution procedure](../guides/deployment.md#distribute-the-server-bundle)
describes how to package and publish the bundle.

## Build and connection target

`pnpm build:bundle` selects the cookie entry at build time and takes no
server address. It uses the document origin for HTTP and derives the
matching `ws:` or `wss:` origin for the existing `/client/websocket` transport.
The existing `KAOIRO_SERVER_ORIGIN=… pnpm build` selects the device entry
with its validated, compiled origin and its existing hosting contract.
The two builds exclude the other login path and its network clients.

A navigation URL, fragment, saved value, referrer, or failed request
cannot set a target or switch login paths. The bundle takes a relative
asset base for its icon, module scripts, chunks, styles and hashed own-CSS
head script. HTTP APIs stay at the server root. A server that lacks the
required API produces a connection error. Only the device build emits
its meta CSP; each build emits a notification worker for its own scope.

The existing Markdown sanitiser uses the resolved server hostname and
the page hostname in its [host block](connection.md#links-in-agent-text).
Both are the serving hostname in cookie mode. Preserve canonicalisation,
including the final dot. Built-in links to dashboard-only functions
use the explicit legacy entry `/index.html` on the server. This also
applies to the device build while those functions are available there.

## Opening and signing in

Use same-origin credentials, no `Authorization` header, and reject
redirects on API fetches. On opening the page, the normal connection
attempt calls `GET /session/ticket`. A valid ticket goes straight to the
socket. A 401 enters the signed-out state. A timeout, bad response or 5xx
uses the [connection backoff](connection.md#connection), also during first
entry, and offers an immediate retry. Treat a failed login-method request
as unavailable. Back off and retry the methods request separately
while signed out. Keep the retry control visible while an attempt is in
progress and show the connecting message. Give each connection attempt
its own ticket. The page never puts the ticket in storage.

Fetch `GET /session/auth-methods` for the signed-out view. Offer the token
form if the server advertises it and show the supported providers in the
returned list (`google`, `github`, `nextcloud`). Give each service a full-width
row with its official mark, using the [service colours](look.md#exception-for-login-services).
In standalone mode show the
launcher instruction and no token form. When the server offers no method,
show the no-methods message.

- **Token.** A password input uses `autocomplete="off"`. Trim the value
  before sending. Disable submit for an empty value or a pending request.
  Clear the input on each actual submission, even when the request fails.
  Keep the token in memory only for conversion to the JSON body of
  `POST /session/new`. After 204, start a new ticket attempt. A 401 from
  the form gets the invalid-token message. A 400, 415, 5xx, malformed
  response or timeout gets the request-failed message. If the ticket
  request after a successful exchange gets 401, explain that the login
  could not be saved. Return focus to the token field after a token error.
- **OAuth.** Navigate to `/auth/:provider?client=web` with a known provider
  from the advertised list. On the fixed return page, consume the
  `auth_error` parameter and map only `provider_error`, `not_allowed`,
  and `invalid_state` to named messages. Other values get the generic
  OAuth error. The response returns to the default kaoiro-client.web
  view, without the previous desk fragment. Both clients share one pending OAuth state.
  Another OAuth start, or opening another client page that probes the
  cookie and gets a 401, can invalidate an in-progress flow.
- **Root links and trial.** The server exchanges existing `/?token=…` and
  single-use `/?launch_ticket=…` URLs and redirects before the SPA starts.
  For an invalid or spent trial URL without a valid cookie show the launcher
  instruction. If either credential parameter appears on the canonical
  page, strip it with history replacement at startup. Never redeem,
  forward or log it there. Scrub `auth_error` at the same time and retain
  unrelated query and fragment values. This scrub cannot retract the
  browser's first navigation request.

Use the same channel contract for viewers and operators. With a signed-in
cookie, refresh on entry and every twelve hours while open. The server
enforces a three-day sliding cookie and an absolute thirty-day login.
Validate again on a signed-in page's return from suspension or the
back-forward cache, and use a fresh ticket when reconnecting. A current
ticket or refresh 401 ends the login. A network failure alone does not
end it. A page already signed out probes the cookie only on a new page
load or explicit retry. Focusing or restoring that page alone starts no
probe. A successful token exchange starts a fresh login directly.

## Session changes and logout

The ordinary [state retention rule](connection.md#state) applies to
reconnects within one login. Keep the last view marked stale and
keep drafts when the optional opaque `user` value matches the
previous ticket.
When it differs, including present to absent and absent to present,
end the old workspace and clear its view, drafts, images and outstanding
work before applying the new join. Never display the opaque value. Two
shared-token sessions have no `user` value and the client cannot tell
a switch between them while the login continues. A 401 that ends
the login clears its state, drafts, cached images and remembered launch
directories as on logout. A new login starts empty even if both tickets
omit `user`. A fresh join applies the existing capability loss rules,
and the server enforces every role check.

Use the cookie for persona reads. For a manifest image, accept only
a root-relative candidate. Resolve it against the server origin,
then require that exact origin and a normalised
pathname below `/personas/` before making the request. Pass only the
validated local path to the reader. Release blob URLs with the login.

On confirmed user intent, clear local state and remembered launch
directories, cancel the current login's work, and stop refresh and
reconnect. Follow the dashboard's `BroadcastChannel("kaoiro-logout")`
convention before `DELETE /session` and again after 204. Each bundled tab
listens before the first ticket attempt and tears down its own login on a
message. A tab waiting for its own DELETE keeps that request, and a
tab that could not confirm its own logout keeps the warning.
A late ticket, join, image or 401 from an obsolete attempt cannot
change the page. A tab that missed the signal will detect the ended session
on its next eligible check. After an unconfirmed DELETE, keep the local
logout and say that opening the page again may restore the browser's
login. Offer a button to retry logout. Another browser's valid login can
reconnect if the server's identity-scoped disconnect dropped its socket.

The existing server response clears the cookie and ends its push lease.
A delayed response with `Set-Cookie` can still reach the browser after
the page has discarded its associated result. The
[implementation checks](../plans/server-bundle.md#unit-2-cookie-login-and-ui)
cover both a late refresh after logout and a late 401 after a new login.
The server-side correction is tracked in
[kaoiro issue 2215](https://github.com/sakuraiyuta/kaoiro/issues/2215).

## Words on the page

Show the dashboard link on the login page and in the account menu, using
`/index.html` in both places. The login page stays usable even when the
cookie check or login methods request fails. Cookie-mode pages use a
generic signed-in label and omit the device code and stay-signed-in
controls. Their [menu](phone-layout.md#bar-at-the-top) is that of the other build. Read the server version on opening and after
each live connection. Existing device-mode wording stays in use there.

| When | English | 日本語 |
|---|---|---|
| Login heading | Log in | ログイン |
| Browser title | kaoiro://agents | kaoiro://agents |
| Checking | Checking your login… | ログイン状態を確認しています… |
| Initial connection fails | Unable to reach the server. Trying again shortly. | サーバーに接続できません。まもなく再試行します。 |
| Reconnection or login methods unavailable | Not connected. Trying again shortly. | 切断されています。まもなく再接続します。 |
| Retry in progress | Connecting… | 接続しています… |
| Immediate retry | Try now | 今すぐ再接続 |
| Provider button | Log in with {provider} | {provider} でログイン |
| Token field | Shared token | 共有トークン |
| Token submit | Log in | ログイン |
| Token pending | Logging in… | ログインしています… |
| Token 401 | The server did not accept that token. | サーバーがトークンを受け付けませんでした。 |
| Other token failure | Unable to log in. Enter the token and try again. | ログインできません。トークンを入力し直してください。 |
| Token exchange succeeded, ticket 401 | Unable to save your login. Check your browser's cookie settings or the server settings. | ログインを保存できませんでした。ブラウザーの Cookie の設定か、サーバーの設定を確認してください。 |
| OAuth provider error | Unable to log in with the provider. Try again. | 認証サービスでログインできませんでした。もう一度お試しください。 |
| OAuth not allowed | This account is not allowed to log in. | このアカウントにはログインの許可がありません。 |
| OAuth invalid state | This login attempt ended. Please log in again. | ログイン手続きが終了しました。最初からやり直してください。 |
| Other OAuth error | Unable to finish logging in. Try again. | ログインを完了できませんでした。もう一度お試しください。 |
| Trial | Open kaoiro://agents from the trial launcher to log in. | ログインするには、お試し版のランチャーから kaoiro://agents を開いてください。 |
| No method | This server offers no login method. | このサーバーではログイン方法が設定されていません。 |
| Ended | Your login has ended. Please log in again. | ログインが終了しました。もう一度ログインしてください。 |
| Account label | Logged in | ログイン中 |
| Dashboard link | Open the legacy dashboard | 従来のダッシュボードを開く |
| Logout confirmation | Log out of both clients in this browser? This also asks for notifications with tabs closed to stop. | このブラウザで両方の画面からログアウトしますか。タブを閉じているときの通知も、止めるように依頼します。 |
| Confirmation actions | Log out / Cancel | ログアウト / キャンセル |
| Unconfirmed logout | Could not confirm logout. Your login may still be active in this browser. You may be logged in again if you reopen the page. | ログアウトを確認できませんでした。このブラウザのログインが残っている場合があります。画面を開き直すと、ログインした状態に戻ることがあります。 |
| Logout pending | Logging out… | ログアウトしています… |
| Retry logout | Try logging out again | もう一度ログアウトする |
| Build information | Client version / Server version / Unknown | クライアントのバージョン / サーバーのバージョン / 不明 |

## Coexistence

Use existing `kaoiro-client-ng.*` preferences and per-tab navigation
keys. Cookie-mode pages do not read or write device login records. If both
clients share an origin, their push records share browser storage. Path
separation keeps their files and worker scopes apart, not their storage.

The bundled page offers page and closed-tab notifications through
`/web/notifications.js` and scope `/web/`. The dashboard retains its own
`/notification-worker/` registration; an explicit successful On press in
the bundle attempts to remove the dashboard subscription. A push-stop failure
warning appears in the bar, including on the login page.
[Bundled notifications](bundled-notifications.md) specifies the differences.
Separate-origin kaoiro-client.web notifications stay as deployed.

### When the legacy dashboard is retired

- Update the notification setup hint for insecure addresses and its link.
  The hint then points to HTTPS.
- Provide other ways to act on requests that the waiting list cannot show
  (`WaitingList.svelte`) and to reapply permissions (`AgentPermission.svelte`)
  before removing their legacy links.
- Remove the legacy-dashboard links from the menu and login screen. Update
  the legacy link in the notice for an unconfirmed move (`Notes.svelte`).
- Update the two Push messages about duplicate notifications and about
  legacy-dashboard notifications that may still be on.
- Update **Left to the bundled dashboard** in [Features](../features.md)
  and both **Get started** guides, including separate-origin login
  approval and user and server settings.
- Keep the dashboard subscription cleanup in `cookie-push.ts` for a
  transition period after retirement.

## What a server that ships this client provides

This contract is shared with
[kaoiro issue 2212](https://github.com/sakuraiyuta/kaoiro/issues/2212).

1. Use one architecture-independent `kaoiro-client.web-<version>.tar.gz`
   from `v<version>`. The companion release asset
   `kaoiro-client.web-<version>.tar.gz.sha256` gives its SHA-256. The archive
   contains `index.html`, `manifest.webmanifest`, `icon.svg`, `notifications.js`,
   the five icon files under `icons/`, `assets/`, `build-info.json`, `LICENSE`
   and `THIRD-PARTY-NOTICES.txt` at its root. The packager accepts only these
   public inputs.
   `build-info.json` has `version` without `v` and a 40-character Git
   `revision`. kaoiro-client.web declares its baked version at channel
   join. The main repository pins the versioned asset URL and archive
   digest at image build time and incorporates its notices. The same
   pin supplies the regular and trial images. See the
   [distribution procedure](../guides/deployment.md#distribute-the-server-bundle)
   for preparing and approving the draft release.
2. The canonical entry is `/web/index.html`. `/web` and `/web/` redirect
   there with no query. Serve the bundle bytes as built, with immutable
   caching for hashed `/web/assets/` and revalidation for the entry, manifest,
   icons, tab icon and worker. Serve the manifest as
   `application/manifest+json`. Only those files are served under the bundle
   path. Missing assets return 404. The dashboard retains `/index.html`,
   `/assets/` and `/notification-worker/`. With static delivery disabled,
   neither client is served and `/` is 404.
   The API, channels and `/device` retain their own routes.
3. Apply this CSP at the server before static delivery for the `/web`
   route and the exact `/web/` prefix.

   ```text
   default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; manifest-src 'self'; worker-src 'self'; connect-src <connect>; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
   ```

   [Diagrams](diagrams.md) are drawn in a worker below `/web/assets/`. Without
   `worker-src` a browser goes by `script-src`, which allows it too.

   Substitute the existing configured-origin `connect_src/3` sources
   joined by spaces, including the matching explicit WebSocket origin.
   Keep the other browser headers and dashboard and device-page
   policies. This stage does not add the external build's COOP and
   Permissions-Policy headers. The bundle emits no meta CSP.
4. `RootRedirect` preserves the root cookie exchange, existing session
   protections, one-time launch behaviour and credential stripping,
   and then redirects to the configured client. `KAOIRO_DEFAULT_CLIENT`
   accepts `dashboard` or `web`. Dashboard is the default in the first
   coexistence release, including the shipped trial. Keep the root cookie and ticket API, WebSocket, and plain
   HTTP settings, including the non-Secure cookie for that image.
5. OAuth start accepts the fixed selector `client=web`. An omitted or
   unsupported value selects dashboard even when root opens
   kaoiro-client.web.
   `device=1` takes precedence. The server stores the target with its
   provider-bound state and uses it on success or known failure. A
   callback cannot supply the target. With no stored state, use the
   configured default or the expired-device entry when static UI is
   disabled. Preserve device resume behaviour.
6. Both clients link to the other's entry. Bundled kaoiro-client.web shows its
   build version and `/api/health`'s `build_version` separately in its
   menu. A failed lookup or invalid server version shows Unknown.
   No new health CORS exposure is needed.

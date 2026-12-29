---
title: Notifications with all tabs closed
description: Opting in on one browser, receiving a wait and stopping it.
status: draft
last_updated: 2026-12-29
related_adrs: [7]
related_specs: [notifications, connection, phone-layout, moving-around]
---

# Notifications with all tabs closed

Tell the person on this device when an agent starts waiting for them,
even after the last tab closes.

## Scope

Use [Web Push][contract] on this browser profile and client origin, with
one server and the existing root worker. A push is a hint to look now.
The server sends no content in it. It can combine waits, delay or lose
one, and sends at most about once in 30 seconds per subscription.

| When the server sees | What qualifies |
|---|---|
| Work followed by a wait for permission or an answer | Always |
| Work followed by a wait for input | Turn ended, if enabled for this agent |
| Input wait followed by a permission or answer wait | Always, even with turn ends off |
| Already waiting at first sight, a repeat, replay, disconnect, mark, later question or error alone | No new push |

Work means sending, thinking or using a tool, possibly followed by done
or error before the wait. Only the latest eligible wait still live at
lookup counts. No history, preview, extra sound, action buttons, device
list, remote removal, manifest or delivery guarantee. Quitting the
browser, power saving, OS settings and network loss can prevent alerts.

### Choices for review

| Choice | Proposed value |
|---|---|
| Turn ends at first opt-in | On globally and for every agent |
| NAME in the shared wait notices and the warning below | Include it. If omitted, drop the name and separator and the warning about names |
| Devices to verify and support | Chrome on Android and desktop. Allow other capable browsers, including Firefox and Safari Home Screen apps, without promising them |

## On this browser

Keep the [page switch](notifications.md#the-switch) independent. For an
operator or admin put **Notification settings** beside it in the bar,
inside Menu at 360 px and directly visible at 1440 px. Open one dialog,
focus its title and return to the button or Menu on close. Follow
[moving around](moving-around.md) and [phone layout](phone-layout.md).
Stack and wrap names and IDs. Scroll inside the dialog. Keep changes
across width changes. No controls for viewers.

Show the warnings **before** the separate switch, initially off. A
tab-only or memory-only login sees the disabled switch and the login
reason. Require a saved, unexpired **Stay logged in on this browser**
login, a live privileged join, usable storage, worker, subscription,
notification and cross-tab coordination APIs. Prepare the worker and
public key before enabling the press. Do not prompt on load. Ask for
permission and subscribe from a press. If another gesture is needed,
offer another press. Never change the page switch.

Show Preparing until confirmed, then On and the local date and time
of expiry. Show a failure beside the control and a warning leading
back here in the bar. Distinguish an unconfirmed update from Off.
Keep Stop available to the owner during setup or with consent, even offline,
after permission loss or when an update fails. Do not block logout.

Use a global **Turn ends** checkbox and one per agent by name and full
ID. Keep individual choices while the global box is off. List known
agents and saved exceptions, including absent IDs so they can be
restored. Forget an exception on confirmed deletion. Apply on change.
Restore the last confirmed values on refusal. Mark uncertain changes
and retry the desired settings at reconciliation.
Never silently drop an exclusion. Refuse an oversized change locally.

## Whose notifications

Keep consent and choices for the exact server, provider and uid. Compare
the separate identity fields, never the displayed name or an ambiguous
joined string. Require fresh approval if an old login cannot establish
them. A choice to keep a login must actually have been saved.
Keep the login ID separate. A refresh keeps it. A new approval replaces
it for push only if eligible. Never use a tab's bearer for another login.
On a different identity invalidate the old enrollment even when the new
login cannot enroll. A new approval wins over a restored tab. Resolve
an uncertain owner by stopping and requiring an explicit choice.
Keep consent in page storage. Keep the worker record separate.
On sign-in invalidate a different person's record first, including
any pending opt-in. If this fails, show the removal warning.
Do not enroll a replacement until the old binding is unusable.

| Event | Consent and choices | Browser subscription and lookup key |
|---|---|---|
| First successful opt-in | Save for this person | Keep the matching pair until expiry |
| Close every tab or lose the network | Keep | Keep until expiry. No renewal while closed. Reconcile on return |
| Open, return with the same saved identity, refresh in front, change language or preferences | Keep | Reconcile and renew. If another press is necessary show Off and explain |
| Explicit Stop or a different person signs in, even in a tab-only login | Erase | Stop before switching owners. Require fresh opt-in |
| Logout of the owning login, end of kept logins, expiry, current bearer rejected as invalid | Keep | Stop. Only a valid saved login of the same person can resume |
| Confirmed loss of role or notification permission | Keep | Stop. Recheck eligibility before resuming |
| Lookup 401 | Keep the login and choices | Discard the rejected key, reconcile on next eligible open |
| Unrelated tab logs out or an old reply arrives | No change | No change to the current enrollment |

A tab-only login of the same person cannot manage or renew a kept
login's enrollment. A lost socket alone says nothing about role.
Management 403 or a live viewer join ends eligibility. Lookup 403
invalidates the pair locally. The next page completes cleanup before
privileged reconciliation. The worker cannot send DELETE.
The server checks current access at delivery and lookup. An unremoved
row can work again if the role returns before expiry.

**Stop** means invalidate pending work, save the endpoint digest for
removal, erase the worker record, close the shared notices and
unsubscribe. Without a page, expiry alone makes a key unusable.
Remove expired state at the next opportunity.
Try DELETE with the previous login while usable. End local access
without waiting for the network. Never send DELETE for
the old subscription with the next person's token. Logout still follows
[connection](connection.md#the-life-of-a-login), including its rule for
a current bearer 401 with `invalid_token`. DELETE removes a push row,
never a login. A late PUT or failed DELETE may leave delivery active
for up to three days. A wake without a key gets only generic text.
If local removal cannot be confirmed, warn to clear site data before
sharing the device. If neither key erasure nor unsubscription can be
confirmed, old names may still arrive. Never claim a safe handover.
Already displayed OS notices cannot be recalled.

Serialize ownership changes across tabs and the worker with a shared
[Web Lock][locks]. Give each change of owner or intent a fresh generation.
Pages recheck it and the login after every asynchronous step before
acting. A stale tab cannot issue commands for the replacement owner.
Do not hold the lock over a prompt or network request. Order browser
subscribe and unsubscribe so a late cleanup cannot remove a newer pair.
Commit the cleanup before allowing a new owner to use push. An older
tab cannot regain ownership by focusing, refreshing or replaying a write.
Serialize updates to the same subscription, reading the latest choices
before sending. A refresh for PUT must not trigger another PUT.
Invalidate on Stop even with a PUT outstanding.
On next open clean up an orphan subscription before reuse. Missing,
unreadable or mismatched ownership never authorizes a name.

## Registration

Follow [the device contract][contract] over HTTPS with credentials
omitted, no cache and redirects refused. Use the current device bearer
on all three management methods. Keep endpoints and credentials
out of URLs, logs, messages to pages and diagnostics.

1. GET `/api/push` with the device bearer before every PUT. It returns
   only `public_key`. Compare decoded bytes with the subscription's
   application server key. Unsubscribe on mismatch. If absent,
   subscribe with the advertised key and `userVisibleOnly: true`. A failed
   cross-origin request cannot distinguish missing server keys from
   a network or origin problem.
2. Use a bearer issued or refreshed within 60 seconds. Join any current
   refresh of this login. PUT JSON with `endpoint`, `language` (en or ja),
   `turn_ends` and `excluded` (at most 256 IDs of 1 to 128 UTF-8 bytes,
   entire JSON at most 16 KiB). Refresh and retry once on 409
   `refresh_required`. For 409 `limit` explain how to free a slot.
3. Require 200 with a usable `wait_token` and future Unix seconds
   `expires_at`. Only PUT extends enrollment, at most about three days
   and never past 30 days from approval. In IndexedDB give the worker
   only this key, expiry and subscription binding (fixed server,
   endpoint digest and generation). Never give it the login or renew
   there. Publish On only after storage succeeds. On uncertain results
   including 503 keep a still-valid matching pair, warn and reconcile
   on next open. Without one, do not claim success or save new consent.
   Undo a failed first enrollment including an uncertain write. Keep a
   warning if removal is uncertain.
4. DELETE `/api/push` with JSON `device`, the lowercase hex SHA-256 of
   the UTF-8 endpoint. A 204 can mean no match. On invalid input,
   size or media type report failure without automatic replay.

## Showing a wait

Keep the worker's ordered handling of events. For every empty push,
even with a focused page, match the current subscription to the
unexpired record. GET `/api/push/wait` with `Authorization: PushWait <wait_token>`
and a two-second deadline including the body. Require 200, en or ja,
and either null or a known kind with a nonempty string name.
Under the same lock recheck the binding and
expiry after lookup and through the request to show. If anything
fails or changed, ask for a visible generic notice. Never reuse an old
name. Use the returned language when valid, otherwise the browser's
English or Japanese, falling back to English.

| Result | Title / body in English | Title / body in Japanese |
|---|---|---|
| `waiting_permission` | Action requested - NAME / Waiting for permission | 対応依頼 - NAME / 許可待ち |
| `waiting_question` | Action requested - NAME / Waiting for an answer | 対応依頼 - NAME / 回答待ち |
| `waiting_input` | Turn ended - NAME / Waiting for input | ターン終了 - NAME / 入力待ち |
| Explicit null | kaoiro / The wait appears to have ended | kaoiro / 対応待ちはなくなったようです |
| Unknown | kaoiro / An agent may need your attention | kaoiro / 対応が必要かもしれません |

Use the server's name as text (it may be the agent ID). A push
click closes the notice and opens `/`. Never target another login's
tab or infer a conversation from a name.

- With push active, route the owning login's ordinary new permission
  and immediate question notices through the same worker format and
  tag (name or ID, first 80 code points). Keep the
  [page rules](notifications.md#what-is-new) for switch, first look,
  priority and focus. Check the generation again
  before showing. Drop stale page messages. Keep the sending tab
  as click target for a page notice. No new page source for turn ends.
- Use `kaoiro:wait` for both. Replace the visible notice. Do not
  request another alert for an ended wait or if the same title and body
  are still present less than three seconds later. Different timing, text,
  dismissal, worker upgrades, other devices or the bundled dashboard
  can mean two alerts. There is no shared event ID.
- Other page notices keep their existing tags and rules. Page focus,
  clearing or switching off one path must not clear the other path's
  notices. Track which path last showed the shared tag. Do not enable
  enrollment until the active worker understands both paths. An old
  page cannot supply a generation. Ignore unbound messages for the
  shared tag. Reload old pages to use push. Page-only notifications
  remain a browser-wide choice and can also reveal names.

## Words

Reuse the login, browser refusal, unavailable, preparing, on and off
words. Show the warnings together before enabling.

| English | Japanese |
|---|---|
| Notification settings / Notify even with all tabs closed | 通知設定 / タブをすべて閉じても通知する |
| Agent names can appear on the lock screen. Use a private device. | ロック画面にエージェント名が出ることがあります。自分専用の端末で使ってください。 |
| Notifications stop after about three days unless you reopen this client. | この画面を開かないと、約 3 日で通知が止まります。 |
| If the built-in dashboard also sends notifications, you may get two. | 本体の画面でも通知をオンにすると、二重に届くことがあります。 |
| Notifications also arrive while you are looking at this page. | この画面を見ている間も届きます。 |
| Turn ends / Until TIME / Stop notifications with all tabs closed | ターンの終了 / TIME まで / タブを閉じたときの通知を止める |
| Choose “Stay logged in on this browser” when signing in. | ログイン時に「このブラウザでログインしたままにする」を選んでください。 |
| Cannot save the settings in this browser. | このブラウザに設定を保存できません。 |
| Cannot reach notifications. Check the connection and ask the administrator to check the server key and site access. | 通知を利用できません。通信状況を確認し、サーバーの管理者に鍵とサイトの許可設定の確認を依頼してください。 |
| Press again to enable notifications. / Update not confirmed. | もう一度押すと通知を有効にできます。 / 更新を確認できませんでした。 |
| Registration limit reached. Turn off notifications on another device or ask the administrator. | 登録できる台数の上限です。ほかの端末の通知をオフにするか、管理者に相談してください。 |
| Too many exclusions or too much data. | 除外する人数またはデータ量が上限を超えています。 |
| The server refused the change. / Sign in again to confirm your identity. | サーバーが変更を受け付けませんでした。 / 本人の確認のため、もう一度ログインしてください。 |
| Could not confirm removal. Clear site data before sharing this device. | 解除を確認できません。端末をほかの人に渡す前に、このサイトのデータを消去してください。 |

## Deployment

Keep [the host requirements](../guides/deployment.md#host) for
`/notifications.js`. Build the server origin into the worker. Accept
no destination from a message or push. Do not intercept page requests.
Check the [worker response policy][csp] separately from the page.
The documented header on every response already permits the server.
If missing or different, the gateway operator must serve the worker
with the documented CSP before enabling push. For a worker-only
policy use `default-src 'none'; connect-src https://kaoiro.example.org`
with the actual server origin. No relay hosts on the page.
Configure [server push][server] and the exact trusted client origin separately.

## Checked

Each row names a check to run before release and a change it must catch.
Use disposable identities and endpoints. Unsubscribe and DELETE afterwards.

| Step | Observe | Negative control |
|---|---|---|
| 1. HTTP | Real separate origins, preflights, four operations, fresh and old tokens, all refusals above, lost PUT reply, expiry and 30-day cap. Check headers at the receiving server | Send cookies or Bearer on lookup, skip refresh or treat GET as renewal |
| 2. Ownership | Two tabs, same and different approvals, tab-only return, logout, Stop, expiry, demotion and restoration. Delay subscribe, PUT, lookup and DELETE separately across each change. Let A start a lookup, stop in B, then release A. Expect generic text. Repeat without Stop and expect the live wait. Inspect state after restart and old-tab focus | Accept a stale write or lookup, drop unsubscribe, or let a stale tab renew |
| 3. Worker | Real relay with zero tabs, focused and hidden tabs, all wait rows, offline cleanup, corrupt storage, permission loss, both page/push orders, 2,999 and 3,000 ms, distinct tags, click and mixed worker versions. Check the browser list, alert requests and destinations | Remove the final identity check, close all tags or always alert again |
| 4. Settings | Across the selected devices try both languages, 360 and 1440 px, permission grant, denial and dismissal, no keys, storage failure, two logins, every switch combination, long IDs and byte limits. Check the sent choices and actual locked-screen alerts | Show On before commit, renew a tab-only login or mute permission with turn ends |
| Deployment | Inspect built worker and real headers, try both configured and forbidden destinations | Remove the worker CSP or allow a page-selected origin |

Build in steps 1 to 4 above. Test, commit and independently review each
before starting the next. Keep the controls out of the page until
the complete path including Stop and logout works.

[contract]: https://github.com/sakuraiyuta/kaoiro/blob/e150079fc15832358f4587f71cc4ad464ac41f5f/docs/reference/protocol/device-authorization.md#web-push
[server]: https://github.com/sakuraiyuta/kaoiro/blob/e150079fc15832358f4587f71cc4ad464ac41f5f/docs/reference/configuration/server.md#web-push
[locks]: https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API
[csp]: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy#csp_in_workers

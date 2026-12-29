---
title: Notifications with tabs closed
description: Opting in on one browser, receiving a wait and stopping it.
status: draft
last_updated: 2026-12-29
related_adrs: [7]
related_specs: [notifications, connection, phone-layout, moving-around]
---

# Notifications with tabs closed

Tell people when an agent starts waiting for them, even with all tabs closed.

## Scope

Use [Web Push][contract] for one server per client origin and browser profile.
An empty push asks for the latest eligible wait still live. The server sends
at most about once in 30 seconds per subscription. Waits can merge or be lost.

| Transition | Notify |
|---|---|
| Work to permission or immediate question | Yes |
| Work to waiting for input | Turn ended, if enabled for this agent |
| Waiting for input to permission or immediate question | Yes, even with turn ends off |
| First sight already waiting, repeat, replay, disconnect, mark, later question or error alone | No |

Work means sending, thinking or using a tool, possibly followed by done or error.
No history, preview, extra sound, actions, device list, remote removal or manifest.
The OS, quitting the browser, power saving and network loss can prevent delivery.
Signing in on the bundled dashboard cannot stop this client's notifications.
Neither can a page opened before this feature was installed.

### Choices for review

- Turn ends initially on globally and for each agent.
- Include NAME below. If omitted, drop its separator and warning too.
- Verify and support Chrome on Android and desktop. Allow other capable
  browsers, including Firefox and Safari Home Screen apps, without promising them.

## On this browser

| Control | Behaviour |
|---|---|
| Entry and dialog title | **Notifications with tabs closed** beside the independent [page switch](notifications.md#the-switch) for operators and admins. Inside Menu at 360 px, visible at 1440 px |
| Dialog | Focus title, wrap names and IDs, scroll inside, retain choices on resize. Apply immediately. [Outside click](moving-around.md#closing-by-a-click-outside) closes. Return focus to entry or Menu |
| Switch after the three warnings | Consent, initially off. Require a live privileged join and a valid login actually saved on this browser. Disable with reasons for tab-only or memory-only logins, missing storage or APIs, denied permission or unavailable keys |
| On | Get the worker's identity check and public key before enabling the press. Prompt only on a press and subscribe from it. Allow 30 seconds for subscription alone |
| Off | Stop even during setup, failure or disconnection. Show Checking removal until confirmed or failed, including after logout |
| Status line | Preparation, confirmed local expiry, failure or reason for pause. Also warn in the bar on failure. Reuse browser, permission, preparing and retry messages |

| English | Japanese |
|---|---|
| Notifications with tabs closed | タブを閉じた後の通知 |
| Agent names can appear on the lock screen. Use a private device. | ロック画面にエージェント名が出ることがあります。自分専用の端末で使ってください。 |
| Notifications stop after about three days unless you reopen this client. | この画面を開かないと、約 3 日で通知が止まります。 |
| If the dashboard also sends notifications, you may get two. | ダッシュボードでも通知をオンにすると、二重に届くことがあります。 |
| Turn ends / Until TIME | ターンの終了 / TIME まで |
| Choose “Stay logged in on this browser” when signing in. | ログイン時に「このブラウザでログインしたままにする」を選んでください。 |
| Cannot save settings in this browser. | このブラウザに設定を保存できません。 |
| Check the connection and ask the administrator to check the server key and site access. | 通信状況を確認し、サーバーの管理者に鍵とサイトの許可設定の確認を依頼してください。 |
| Update not confirmed. Will retry next time you open this client. | 更新を確認できませんでした。次に開いたときにやり直します。 |
| Registration limit reached. Turn off notifications on another device or ask the administrator. | 登録できる台数の上限です。ほかの端末の通知をオフにするか、管理者に相談してください。 |
| Too many exclusions or too much data. | 除外する人数またはデータ量が上限を超えています。 |
| The server refused the change. | サーバーが変更を受け付けませんでした。 |
| Checking removal… | 解除を確認中です… |
| Could not confirm removal. Clear site data before sharing this device. | 解除を確認できません。端末をほかの人に渡す前に、このサイトのデータを消去してください。 |

**Turn ends** controls input waits only. Save choices, send all on each PUT
and reject oversized changes locally without dropping exclusions.

**Exceptions.** Offer a checkbox per known agent or excluded ID, even if absent.
Show full ID and any known name. Keep choices while globally off. Forget confirmed deletions.

## Ownership and stopping

Only the root worker accesses one IndexedDB record for server, `user` (provider:uid),
consent, choices, random generation, lookup key, expiry, digest and pending removal.
Never give it a login or let it renew. Queue messages, display and clicks across
tabs with `waitUntil`. Compare and write in one transaction. Pages ask for
their own choices and expiry by message. On opt-in send the consent and owner
with the current generation before calling subscribe. Reject commands
from a superseded generation, including a delayed removal.

| Event | Worker action |
|---|---|
| A signed-in page opens, is restored, gains focus, signs in or prepares to register | Compare server and user. On mismatch stop and erase consent and choices, even for a tab-only visitor. Reply with the current generation only after cleanup |
| Off | Stop and erase consent and choices |
| Kept logout, open without a kept login, expiry, loss of permission, management 403 or live demotion | Stop, keep consent and choices. A lost socket alone does nothing |
| Bearer 401 with `invalid_token` | Follow [login rules](connection.md#the-life-of-a-login). Stop with consent kept only if the saved token still matches the rejected current token |
| Tab-only logout, stale result | No change |
| No tabs or offline | Keep until expiry. No renewal while closed |

Stop starts with one transaction replacing the generation, erasing the key
and expiry and marking removal pending with the stored digest. Only then read
the subscription. Save its digest before removing an unbound subscription.
Close shared notices still listed by the browser. What someone has seen cannot
be undone. Just before unsubscribing check the current digest
against the one to remove. Finish pending removal before the next job, even
after restart. Return the digest to the old owner for DELETE. Never delay logout.
If both page and worker die before saving the stop, names can appear until the
next open or expiry.

Wait five seconds for a worker reply. Never subscribe or PUT without it.
If stop gets no reply, the page tries `unsubscribe()` once, never `unregister()`. Confirmed
absence counts as stopped. Otherwise show the site data warning. Late fallback
can remove a newer subscription. On return discard a stranded key and require
a press if consent is uncertain. A key alone never authorizes a name.

## Registration

Only the same person's eligible kept login can start, by a press or stored
consent. Register on opt-in, open, eligible return, language or choice change
and once per login refresh, even hidden, except a refresh for PUT itself.
Use [the contract][contract] over HTTPS, omit credentials, refuse redirects
and caching, and keep endpoints and credentials out of URLs and logs.

1. Use the current device bearer for management. Before every PUT, GET `/api/push`
   for `public_key` only. Compare decoded bytes with the subscription key.
   On mismatch have the worker remove the subscription first. After its reply
   subscribe if absent with that key and `userVisibleOnly: true`. A cross-origin
   failure can mean network, missing keys or site access.
2. Join any refresh. Use a bearer at most 60 seconds old. Check the login and
   generation before PUT. Send `endpoint`, `language` (en or ja), `turn_ends`
   and `excluded` (256 IDs maximum, each 1–128 UTF-8 bytes, JSON up to 16 KiB).
   Refresh and retry once on 409 `refresh_required`. Explain 409 `limit`.
   Report invalid input, size or media type without automatic replay.
3. On 200 pass `wait_token`, future Unix seconds `expires_at`, digest and
   generation to the worker. Accept only for current consent, owner, generation
   and subscription. Show expiry only after commit. Only PUT extends it, up to
   about three days and never past 30 days from approval. On uncertainty including
   503 keep a valid matching pair, warn and reconcile on next open.
4. Try DELETE once with the previous login while usable and JSON `device`,
   the lowercase hex SHA-256 of the UTF-8 endpoint. A 204 can mean no match.
   Failed DELETE or late PUT can leave a row for three days. A late PUT for the
   same endpoint can overwrite the new owner's row, giving generic notices
   until the next successful PUT.

## Showing a wait

On every push, even in focus, match subscription and unexpired key.
Outside the queue GET `/api/push/wait` with `Authorization: PushWait <wait_token>`
and a two-second deadline through the body. Require 200, en or ja and null or
a known kind with a nonempty name. In the queue recheck generation, expiry and
current subscription immediately before display. Any failure or change means
generic text, including lookup 401 or 403. Neither ends the login or erases
the key. Never reuse a name. Use the returned language when valid, otherwise
browser English or Japanese, then English.

| Result | English title / body | Japanese title / body |
|---|---|---|
| `waiting_permission` | Action requested - NAME / Waiting for permission | 対応依頼 - NAME / 許可待ち |
| `waiting_question` | Action requested - NAME / Waiting for an answer | 対応依頼 - NAME / 回答待ち |
| `waiting_input` | Turn ended - NAME / Waiting for input | ターン終了 - NAME / 入力待ち |
| Explicit null | kaoiro / The wait appears to have ended | kaoiro / 対応待ちはなくなったようです |
| Generic | kaoiro / An agent may need your attention | kaoiro / 対応が必要かもしれません |

Show names as text. Push clicks close and open `/`. With push active, ordinary
page permissions and immediate questions share this format and `kaoiro:wait`
(name or ID, first 80 code points). Keep [page rules](notifications.md#what-is-told),
including closing push on focus. Page notices can reveal names. No page turn ends.
Replace silently for null or identical visible title and body under three seconds
old. Timing, dismissal, text, upgrades, devices and dashboard can cause duplicates.

## Deployment

Build the server origin into `/notifications.js`. Ignore supplied destinations.
Never intercept requests. Check [worker CSP][csp] separately. If the worker
lacks the [required headers](../guides/deployment.md#host), the gateway operator
must apply them. Enable [server push][server] and trust the exact client origin.

## Checked

Test, commit and independently review each step before the next. Land once
after all four. Use disposable devices, unsubscribe and DELETE afterwards.

| Step | Check | Faults to catch |
|---|---|---|
| 1. HTTP | Separate origins, preflights, received headers, four calls, expiry, 30-day cap, lost replies and refusals | Cookies, Bearer on lookup, skipped refresh, GET as renewal |
| 2. Worker and build | Table below, real relay with zero tabs, focus, all waits, clicks during lookup, both page/push orders, 2,999 and 3,000 ms, tags, offline cleanup, broken storage, old worker, built origin and actual headers | Arbitrary destinations, missing CSP, stalled clicks, repeat alerts |
| 3. Pages | Repeat with real logins, demotion, restoration, permission loss and concurrent tabs | Ignoring tab-only visits or hidden refresh, acting on stale 401, recursive PUT, stale writes |
| 4. Settings | Only expose after stop and logout work. Try both languages, both widths and selected devices through lock-screen delivery, denial, dismissal, absent keys, storage failure, byte limits and all switch combinations | False expiry, tab-only renewal, muting permission with turn ends |

| Step 2 scenario | Expected |
|---|---|
| During A's lookup, tab-only B signs in | Generic, no subscription, key or consent. Returning A stays off |
| B registers before A's lookup returns | Generic, then B on the next push. Reject checking record presence alone |
| A stops and registers again during lookup | Generic. Checking the owner alone must fail. Without stopping expect A |
| A's PUT completes after B signs in | B's record or none. Reject the old generation even for the same endpoint |
| Focus or restore B's earlier tab | Same as tab-only sign-in |
| A logs out then returns with a kept login | Resume without pressing |
| A logs out then returns tab-only | Stay stopped |
| Delay normal cleanup | B waits for acknowledgement, then keeps its subscription. Ignore stale removal |
| Stop then close the page immediately | Worker finishes. Kill it before the first subscription read and expect a new generation, no key and cleanup before any new job |
| No worker reply in five seconds | One page unsubscribe. Late removal may interrupt B, never authorize A. Failure warns |
| Show a name, then stall the next body after headers | Generic at two seconds, never the previous name |

[contract]: https://github.com/sakuraiyuta/kaoiro/blob/e150079fc15832358f4587f71cc4ad464ac41f5f/docs/reference/protocol/device-authorization.md#web-push
[server]: https://github.com/sakuraiyuta/kaoiro/blob/e150079fc15832358f4587f71cc4ad464ac41f5f/docs/reference/configuration/server.md#web-push
[csp]: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy#csp_in_workers

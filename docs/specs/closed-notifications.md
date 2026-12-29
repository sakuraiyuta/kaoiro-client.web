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
| Switch after the three warnings | Consent, initially off. Require a live privileged join and a valid login actually saved on this browser. Disable only On with reasons for tab-only or memory-only logins, missing storage or APIs, denied permission or unavailable keys |
| On | Obtain the generation and public key before enabling On. Prompt only on a press. Allow 30 seconds for subscription after permission. Denial or dismissal leaves first opt-in off |
| Off | Always available, even during setup, failure or disconnection |
| Turn ends | Control input waits only. Send all choices on each PUT. Reject oversized changes locally without dropping exclusions |
| Exceptions | Offer a checkbox per known agent or excluded ID, even if absent. Show full ID and any known name. Keep choices while globally off. Forget confirmed deletions |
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
| Press again to turn notifications on. | もう一度押すと通知がオンになります。 |
| Could not confirm removal. Clear site data before sharing this device. | 解除を確認できません。端末をほかの人に渡す前に、このサイトのデータを消去してください。 |

## Ownership and stopping

Only the root worker accesses the single IndexedDB record. It holds the server,
`user` (provider:uid), consent, choices, generation, lookup key, expiry, endpoint
digest and a pending removal flag. Never give it a login or let it renew.
Queue messages, display and clicks across tabs with `waitUntil`. Compare and
write in one transaction. The last checked server and user own the record.

| Rule | Behaviour |
|---|---|
| R1. Check | Check server and user on open, restore, focus, sign-in and On. For On first compare the generation received **before** the press. If different, change nothing, reread state and ask for another press. Take the first match below |
| R1a. Signed in and either owner differs or record is empty | Stop, erase consent and choices and record this person even for a tab-only login. Return the new generation |
| R1b. Nobody signed in | Stop any owner, keeping owner and consent |
| R1c. Same person without a kept login | Stop, keeping owner and consent |
| R1d. Same person with a kept login | Apply R5, then return the current generation |
| R2. Stop | In one transaction replace the generation with `crypto.randomUUID()`, erase the key, expiry and digest and set pending. Commit before reading the subscription, even during setup. Keep owner, consent and choices unless told to change them in that transaction. Then unsubscribe the current subscription, close listed shared notices and clear pending. Reply only then. Give the digest of the removed subscription only to its old owner for DELETE. A stop request **never returns a generation**. Already seen notices cannot be recalled |
| R3. Whom to stop | A named stop applies to that owner regardless of an old or missing generation. Ignore other owners. Off names the requesting person and erases consent and choices. The page logging out of a kept login stops **any** owner because it ends all kept logins. Other tabs ending via storage send named stops. Never delay logout |
| R4. Save | Only a successful PUT for the current generation and current subscription can commit consent, choices, key, expiry and digest together. Until then keep first choices on the page. With saved consent, choices alone may be saved sooner for the current generation |
| R5. Lost binding | At a check, if a key lacks its matching subscription, or on open if a subscription lacks consent, stop, erase consent and choices and explain why it is off. End that attempt. Do the same if continuing requires a press |
| R6. Read state | Without writing, return consent, choices, expiry and generation to the same person, otherwise only “different”. The tab that refreshed the login uses this query to renew once, even hidden, only with a live key matching the subscription. Never start or retry on refresh. Skip refreshes for PUT itself |
| R7. Order | Only checks and state reads give a generation, after cleanup. Wait for the reply before subscribing or sending PUT. Use that attempt's generation throughout. Sending a stop request ends the attempt |
| R8. Failure | On failure or no reply in five seconds, do not register. For a stop or sign-in check, the page tries `unsubscribe()` once, never `unregister()`, and shows the removal warning regardless of the outcome, even on the login screen. Resend that request on next focus. Only its successful retry clears the warning. For open, restore or focus just retry the check on next focus |
| R9. Restart | Complete pending removal before any next job. If it fails again, fail the job and show generic text for a push. Never acknowledge a failed write as successful |
| R10. Push | Hold the whole event with `waitUntil`. Capture the generation in the queue, then look up outside it. In the queue recheck generation, expiry and subscription immediately before display. Expired means generic only |

Send a named stop on login expiry, permission loss, management 403 or live
demotion. On [management 401][login], stop only for `invalid_token` on the
current token still saved for that login. Tab-only logout, stale responses,
going offline or closing all tabs leave the registration alone.

If the worker dies before saving a stop or check, another tab can finish
registering. Names can appear until the next check or expiry, even if both
page and worker die. Closing before retrying an unsaved Off can let the same
person's next open resume. A late check, logout or unsubscribe can interrupt
a newer registration. A late kept logout preserves consent.

## Registration

Require the owner's privileged kept login and a press or saved consent.
With saved consent, register on open or eligible return. Update an existing
registration on language or choice changes and R6 renewal. Never renew while
closed. Use [HTTPS][contract], omit credentials, refuse redirects and caching,
and keep endpoints and credentials out of URLs and logs.

| Management with the device bearer | Action |
|---|---|
| Before every PUT | GET `/api/push` for `public_key` only. Compare decoded bytes with the subscription key. Cross-origin failure can mean network, missing keys or site access |
| Key mismatch | Send a named stop keeping consent and **end this attempt**. Delivery can pause until next open. If turning on, ask for another press |
| No subscription on a fresh attempt | Subscribe with the advertised key and `userVisibleOnly: true` |
| PUT | Join any refresh. Use a bearer at most 60 seconds old. Recheck login and generation. Send `endpoint`, `language` (en or ja), `turn_ends` and `excluded` (256 IDs maximum, each 1–128 UTF-8 bytes, JSON up to 16 KiB) |
| 200 | Send `wait_token`, future Unix seconds `expires_at`, digest, choices and generation to the worker (R4). Show expiry only after commit. Only PUT extends it, up to about three days and never past 30 days from approval |
| Refusal | Refresh and retry once on 409 `refresh_required`. Explain 409 `limit`. Report invalid input, size or media type without automatic replay |
| Uncertainty including 503 | Keep any valid matching pair, warn and reconcile on next open. A failed first registration stays off |
| DELETE after removal | Try once while the previous login is usable. Send JSON `device`, the lowercase hex SHA-256 of the UTF-8 endpoint. A 204 can mean no match |

Failed DELETE or late PUT can leave a row for three days. A late PUT for the
same endpoint can overwrite the new owner's row, giving generic notices until
the next successful PUT.

## Showing a wait

On every push, even in focus, match subscription and unexpired key (R10).
GET `/api/push/wait` with `Authorization: PushWait <wait_token>` within two
seconds including the body. Require 200, en or ja and null or a known kind
with a nonempty name. Any failure or change means generic text, including
lookup 401 or 403. Neither ends the login or erases the key. Never reuse a name.
Use the returned language when valid, then browser English or Japanese, then English.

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

| Steps 2 and 3 | Expected |
|---|---|
| During A's lookup, tab-only B signs in | Generic, no subscription, key or consent. Returning A stays off |
| B registers before A's lookup returns | Generic, then B on the next push. Reject checking record presence alone |
| A stops and registers again during lookup | Generic. Checking the owner alone must fail. Without stopping expect A |
| A's PUT completes after B signs in | B remains the owner. Reject A's generation even for the same endpoint |
| Focus or restore B's earlier tab | Same as tab-only sign-in |
| A logs out then returns with a kept login | Resume without pressing |
| A logs out then returns tab-only | Stay stopped |
| Delay normal cleanup | B waits for acknowledgement, then keeps its subscription. Ignore a late named stop from a different person |
| Stop then close the page immediately | Worker finishes. Kill it before the first subscription read and expect a new generation, no key and cleanup before any new job |
| Off then On in tab 2, log out in tab 1 with an old generation | No key or subscription |
| Open and log out before the check replies | Stop even without a generation |
| A and B hold kept logins, B closes, A logs out | B's key and subscription are gone |
| Lose B's sign-in check before saving, then push | Page unsubscribes once and warns. Without a new subscription no A name |
| A still has an attempt when B's sign-in check is lost | A can finish despite page removal. Keep warning until that check succeeds on focus |
| Off fails or times out, page unsubscribes, open again with a stranded key | Off until pressed. Unrelated success cannot clear the warning |
| Dismiss permission, grant elsewhere, reopen | Off without prompting |
| A subscribes late after B signs in, B reopens | No orphan subscription |
| B enrolled, hidden A refreshes | B stays enrolled. Only the refreshing owner may extend a matching pair |
| A and B check an empty record in turn, then A's earlier On arrives | Different generations. A cannot overwrite B |
| Delay key replacement past a saved Off | No registration or name. Catch returning a generation from stop. Separately, without Off, reopen to use the new key |
| Show a name, then stall the next body after headers | Generic at two seconds, never the previous name |

[login]: connection.md#the-life-of-a-login
[contract]: https://github.com/sakuraiyuta/kaoiro/blob/e150079fc15832358f4587f71cc4ad464ac41f5f/docs/reference/protocol/device-authorization.md#web-push
[server]: https://github.com/sakuraiyuta/kaoiro/blob/e150079fc15832358f4587f71cc4ad464ac41f5f/docs/reference/configuration/server.md#web-push
[csp]: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy#csp_in_workers

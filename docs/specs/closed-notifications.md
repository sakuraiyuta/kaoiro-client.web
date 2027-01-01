---
title: Notifications with tabs closed
description: Opting in on one browser, receiving a wait and stopping it.
status: accepted
last_updated: 2027-01-02
related_adrs: [7]
related_specs: [notifications, connection, phone-layout, moving-around]
---

# Notifications with tabs closed

Tell people when an agent starts waiting for them, even with all tabs closed.

The [server bundle](server-bundle.md#coexistence) also offers Web Push.
Its cookie-specific rules are in [bundled notifications](bundled-notifications.md).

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
No history, preview, extra sound, actions, device list or remote removal.
The OS, quitting the browser, power saving and network loss can prevent delivery.
Neither dashboard sign-in nor a page opened before rollout can stop push here.

All three kinds show the agent name. Turn ends default to on globally and
per agent. Test on Chrome for Android and desktop. Allow
capable browsers like Firefox and Safari Home Screen apps without a guarantee.

## On this browser

Keep the removal warning, offline, login and storage checks first. For an
insecure address show the [address explanation](dashboard-gaps.md#4-the-words-that-say-why).
In a secure context with missing APIs, including only `PushManager` missing,
use the [device-specific message](home-screen.md#on-iphone-and-ipad).

| Control | Behaviour |
|---|---|
| Entry and dialog title | **Notifications with tabs closed** beside the independent [page switch](notifications.md#the-switch) for operators and admins. Inside [Menu](phone-layout.md#bar-at-the-top) at every width |
| Dialog | Focus title, wrap names and IDs, scroll inside, retain choices on resize. Apply immediately. [Outside click](moving-around.md#closing-by-a-click-outside) closes. Return focus to the opener or, if it has disappeared, the entry or Menu |
| Switch after the three warnings | Consent, initially off. Require a live privileged join and a valid login actually saved on this browser. Disable On and choice edits with reasons for tab-only or memory-only logins, missing storage or APIs, denied permission or unavailable keys |
| On | Obtain the generation and public key before enabling On. Prepare automatically when a blocking condition clears. On opening the dialog without a generation, run the open check first. Prompt only on a press. Allow 30 seconds for subscription after permission. Denial or dismissal leaves first opt-in off |
| Off | Like stops, always available, even during setup, failure or disconnection. Show On from the press until the attempt ends. A second press stops it. Then show saved consent. Try again resumes paused consent with its choices or repeats failed preparation |
| Turn ends | Control input waits only. Keep focus during edits and queue further changes while saving. Send all choices on each PUT. Reject oversized changes locally without dropping exclusions. Show the size error for a reverted checkbox only in the dialog |
| Exceptions | Offer a checkbox per known agent or excluded ID, even if absent. Show full ID and any known name. Sort by name, using the ID for missing names and ties. Checked means notify. Keep choices while turn ends are off. Checking an absent ID removes it from the exceptions and the list |
| Status line | Show preparation only on opening, preparing again or switching on. Show expiry and current errors during edits. Show the reason for a pause. Show registration failures in the bar only with saved consent. Clear the prompt to press again when a fresh read confirms an active registration. Always show the removal warning (R8). Reuse browser, permission, preparing and retry messages |

| English | Japanese |
|---|---|
| Notifications with tabs closed | タブを閉じた後の通知 |
| Agent names can appear on the lock screen. Use a private device. | ロック画面にエージェント名が出ることがあります。自分専用の端末で使ってください。 |
| Notifications stop after about three days unless you reopen this client. | この画面を開かないと、約 3 日で通知が止まります。 |
| If the legacy dashboard also sends notifications, you may get two. | 従来のダッシュボードでも通知をオンにすると、二重に届くことがあります。 |
| Notifications of the legacy dashboard may still be on. | 従来のダッシュボードの通知が残っている可能性があります。 |
| Also notify when a turn ends | ターン終了も知らせる |
| Until TIME | TIME まで |
| Choose “Stay logged in on this browser” when signing in. | ログイン時に「このブラウザでログインしたままにする」を選んでください。 |
| Cannot save settings in this browser. | このブラウザに設定を保存できません。 |
| Push unavailable. Check the connection and ask the administrator to check the server key and site access. | 通知を利用できません。通信状況を確認し、サーバーの管理者に鍵とサイトの許可設定の確認を依頼してください。 |
| Cannot update notification settings. Check the connection and try again. | 通知設定を更新できません。通信状況を確認して、やり直してください。 |
| Update not confirmed. Will retry next time you open this client. | 更新を確認できませんでした。次に開いたときにやり直します。 |
| Registration limit reached. Turn off notifications on another device or ask the administrator. | 登録できる台数の上限です。ほかの端末の通知をオフにするか、管理者に相談してください。 |
| Too many exclusions or too much data. | 除外する人数またはデータ量が上限を超えています。 |
| The server refused the change. | サーバーが変更を受け付けませんでした。 |
| Press again to turn notifications on. | もう一度押すと通知がオンになります。 |
| Could not confirm that notifications stopped. Before sharing this device, clear this site's data in the browser settings. | 通知が止まったか確認できません。端末をほかの人に渡す前に、ブラウザの設定でこのサイトのデータを消去してください。 |
| Agents whose finished turns are notified | ターン終了を知らせるエージェント |
| Permission requests and questions arrive whatever you choose here. | 許可の依頼と質問は、この選択に関係なく届きます。 |
| Try again | やり直す |
| Not connected. | 接続が切れています。 |
| Notifications are paused. | 通知は停止中です。 |
| Check notification settings | 通知設定を確認してください |

## Ownership and stopping

Only the root worker accesses the single IndexedDB record. It holds the server,
`user` (provider:uid), consent, choices, generation, lookup key, expiry, endpoint
digest and a pending removal flag. Never give it a login or let it renew.
Use `waitUntil` across tabs. Queue record work separately from display,
close and clicks. Only record work can wait for the other queue. Compare
and write in one transaction. The last checked server and user own the record.

| Rule | Behaviour |
|---|---|
| Before sending | Register `/notifications.js` only when the dialog opens or for page notifications, including a saved page choice. After login restoration, skip checks and stops without warning only if the service worker API or root registration is absent or the browser denies the registration lookup. Include viewers. Never infer absence from a missing subscription |
| First request per page load | Call `registration.update()` once if registered. Only checks wait up to two seconds total for update and activation, then use the active worker even on failure. Send stops immediately to the active worker. If replaced before the reply, resend the same stop once. Count R8 from the last dispatch. An old worker after a failed update can cause a false warning |
| R1. Check | Check server and user on open, restore, focus, sign-in and On. On requires the generation received **before** pressing. If stale, change nothing, reread and ask for another press. The page considers every kept login that has neither ended nor expired. Take the first match below |
| R1a. Signed in and either owner differs or record is empty | Stop, erase consent and choices and record this person even for a tab-only login. Return the new generation |
| R1b. No page login | Stop any owner only if the browser has no valid kept login. Otherwise leave it alone |
| R1c. Same person, no valid kept login of theirs | Stop, keeping owner and consent |
| R1d. Same person with a valid kept login | Apply R5, then return the current generation |
| R2. Stop | In one transaction capture the old owner and digest, replace the generation with `crypto.randomUUID()`, erase key, expiry and digest and mark removal pending. Keep owner, consent and choices unless specified otherwise. Commit before reading the subscription, even during setup. Save the current subscription's digest before unsubscribing. Close listed shared notices and clear pending. Reply only then. Return the stored digest (or the current subscription's digest if none was stored) only to the previous owner for DELETE. A stop request never returns a generation. Seen notices cannot be recalled |
| R3. Whom to stop | A named stop applies to that owner even with an old or missing generation. Ignore other owners. Off names the requesting person and clears consent and choices. The page logging out of a kept login stops **any** owner because it ends all kept logins. Capture the previous login on the page for DELETE before discarding it. Other tabs ending via storage send named stops. Never delay logout, even during worker update |
| R4. Save | Only after PUT succeeds for the current generation and subscription, commit consent, choices, key, expiry and digest together. The generation alone identifies the owner. Keep first choices on the page. With saved consent, a page eligible to register may save choices alone earlier for that generation. If the save reply is lost, reread on next focus |
| R5. Lost binding | At a check, if a key lacks its matching subscription, or on open if a subscription lacks consent, stop, erase consent and choices and explain why it is off. The check returns a new generation for a later press. End this attempt. During On ask for another press. If continuing requires a gesture, the page sends Off and asks for another press |
| R6. Read state | Without writing, return consent, choices, expiry, generation and whether a key matches the subscription to the same person, otherwise only “different”. Only the tab that refreshed the login renews once, even hidden. More strictly than the contract, require a matching key even for renewal. It may have expired. Skip refreshes for PUT itself |
| R7. Order | Only checks and state reads give a generation, after cleanup. Wait for the reply before subscribing or sending PUT. Use that attempt's generation throughout. Sending a stop request ends the attempt |
| R8. Failure | On failure or no reply in five seconds, do not register. For a stop or sign-in check, the page saves the endpoint digest before trying `unsubscribe()` once, never `unregister()`. Try DELETE once with the previous login if usable. Show the removal warning whatever the outcome, even on the login screen. On next focus retry failed stops unchanged (in the bundle narrow only `all` to `owner` and do not directly unsubscribe on retry), then retry a failed sign-in check with the current page login or none. Only success of the corresponding stop or current check clears its warning. If the registration is absent on retry as in Before sending, clear the pending request and warning. Never retain the token for retry or register on retry. For open, restore or focus just retry the check on next focus |
| R9. Restart | Finish pending removal before any next push or request in this section. On replay omit the contract's DELETE because there is no caller. If removal fails again, fail the job and show generic text for a push. Never acknowledge a failed write as successful |
| R10. Push | Keep the event alive through display with `waitUntil`. Capture the generation in the record queue, then look up outside it. Hold the record queue from rechecking generation, key, expiry and subscription through display. On expiry or after three seconds from receipt, queue generic text only. Display once even if a check finishes late |
| Other named stops | Permission loss, management 403 or missing privilege at join or live demotion. No separate expiry timer. The registration expires no later than its bearer. Checks ignore expired kept logins. Tab-only logout, stale responses, a lost socket, going offline and closing all tabs leave registration alone |
| Any [Bearer 401][login] | Include ticket, refresh, persona reads and management. For `invalid_token`, capture person, login ID and token on the page before ending that login. Send a named stop only if the rejected token is still current for that saved, kept login |

If the page closes before dispatch or the worker dies before saving a stop
or check, another tab can finish registering. Names can appear until the
next check or expiry. Closing before retrying an unsaved Off can let the same
person's next open resume. A late check, stop or unsubscribe can interrupt
a newer registration. A late kept logout preserves consent.

## Registration

Require this page's own valid, saved, privileged kept login to register,
renew or change choices. Start on a press or, with consent, on open or new
kept sign-in. Never restart on focus (even a retry) or restore alone.
Update existing registrations on language or choice changes and R6 renewal.
Never renew while closed.
Use HTTPS, `credentials: "omit"`, `cache: "no-store"` and `redirect: "error"` for
all [push calls][contract]. Keep endpoints and credentials out of URLs and logs.

| Management with the device bearer | Action |
|---|---|
| Before every PUT | GET `/api/push` for `public_key` only. Compare base64url-decoded bytes to `subscription.options.applicationServerKey`. For a network failure fetching the key, report an update failure if the registration is still active and push unavailable otherwise |
| Key mismatch | Send a named stop keeping consent and **end this attempt**. To avoid undoing a concurrent stop, defer the contract's resubscription until next open. If turning on, ask for another press. Delivery can pause until then |
| No subscription on a fresh attempt | Subscribe with the advertised key and `userVisibleOnly: true` |
| PUT `/api/push` | Join any refresh. Use a bearer issued or refreshed within 60 seconds. Recheck login and generation. Send JSON (16 KiB maximum) with `endpoint`, `language` (en or ja), boolean `turn_ends` and `excluded` (up to 256 IDs of 1–128 UTF-8 bytes each) |
| 200 | Send `wait_token`, future Unix seconds `expires_at`, digest, choices and generation to the worker (R4). Show expiry only after commit. Only PUT extends it, up to 60 seconds short of token expiry and never past 30 days from approval |
| Refusal | Refresh and retry once on 409 `refresh_required`. Explain 409 `limit`. Report invalid input, size or media type without automatic replay |
| Uncertainty including 503 | Keep any valid matching pair, warn and reconcile on next open. A failed first registration stays off |
| DELETE `/api/push` | Try once with the previous login while usable. Send JSON `device`, the lowercase hex SHA-256 of the UTF-8 endpoint. Only the same owner, origin and digest match, even after signing in again. A 204 can mean no match |
| Missed DELETE or late PUT | A row can remain for three days. A late PUT for the same endpoint can overwrite the new owner's row, giving generic notices until the next successful PUT |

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
including closing push on focus. Page notices can reveal names. A [page turn end](page-notification-choices.md#display-and-cue)
also uses this tag if a matching, unexpired registration covers at least
one of the agents being announced. Page and Push choices are independent.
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
| 4. Settings | Only expose after stop and logout work. Try both languages, both widths and selected devices through lock-screen delivery, denial, dismissal, absent keys, storage failure, byte limits and all switch combinations. Press again during setup to stop | False expiry, tab-only renewal, muting permission with turn ends, key or subscription after cancellation |

| Steps 2 and 3 | Expected |
|---|---|
| No registration, no service worker API or lookup denied, no saved page choice. Sign in and out, including as a viewer | No registration, worker message or removal warning |
| Old worker, first check, then old tab registers again | New worker answers both times. Stall update and send the check after two seconds. Stop immediately and resend once on replacement before reply |
| Ticket, refresh, persona or management returns Bearer 401 for a kept token with `invalid_token` | Remove key and subscription, keep consent. Repeat after saved token changes and expect no stop |
| Focus the login screen or a tab-only page of the same person while another tab has a kept login | Preserve enrollment without allowing either page to renew |
| Worker or page removes a subscription | Capture digest before removal. Check DELETE with prior owner only, including a missing subscription with stored digest. No DELETE on replay |
| Overwrite the same endpoint during lookup | Lookup 401 gives generic text and leaves the login alone |
| Refresh with expired matching key, then with no key | Renew only the first. Never use an expired key for lookup |
| During A's lookup, tab-only B signs in | Generic, no subscription, key or consent. Returning A stays off |
| B registers before A's lookup returns | Generic, then B on the next push. Reject checking record presence alone |
| A stops and registers again during lookup | Generic. Checking the owner alone must fail. Without stopping expect A |
| A's PUT completes after B signs in | B remains the owner. Reject A's generation even for the same endpoint |
| Focus or restore B's earlier tab | Same as tab-only sign-in |
| A logs out then returns with a kept login | Resume without pressing |
| A logs out then returns tab-only | Stay stopped |
| Delay normal cleanup | B waits for acknowledgement, then keeps its subscription. Ignore a late named stop from a different person |
| Dispatch a stop then close the page immediately | Worker finishes. Kill it before the first subscription read and expect a new generation, no key and cleanup before any new job |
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

---
title: Page notification choices
description: Which waits and turn ends to show and sound while a page is open.
status: accepted
last_updated: 2027-01-02
related_specs: [notifications, notification-sound, closed-notifications]
---

# Page notification choices

**Purpose.** Let an operator choose which events produce a browser
notification and a kaoiro sound while this client is open.

## Settings and words

Keep **Notifications / 通知** in Menu. Add **Notification items / 通知項目**,
opening the existing light dialog at every width. Title it **Notifications
for this page / この画面の通知項目**. Put **Sound / 通知音** and its existing
explanation immediately above the table. Use **Item / 項目**,
**Notification / 通知**, and **Sound / 音** as headings. Each checkbox names
its row and column.

| Item | 項目 | Initial notification / sound |
| --- | --- | --- |
| Permission request | 許可の依頼 | On / On |
| Question (answer now) | 質問 (その場で回答) | On / On |
| Question for later | 後で答える質問 | On / On |
| Action needed | 対応依頼 | On / On |
| Ended with an error | エラーで終了 | On / On |
| Turn ended (your request) | ターン終了 (自分の依頼) | On / On |
| Turn ended (between agents) | ターン終了 (エージェント間) | Off / Off |

At a secure address the main switch enables page notifications. When it is off, show
“Notifications are off. Turn them on in Menu to get them.” /
「通知はオフです。メニューでオンにすると届きます。」 at the top of the
dialog. For a failed setup, show the same message. While preparing,
blocked or unavailable, show the existing `notices.states` message.
Choices can be edited while notifications are off.
Turning Sound off disables the sound column. Turning off a row's
notification disables its sound control. Both keep the row's sound choice.
Only manually enabling Sound while page notifications are on previews it.
The page gets ready to play whenever page notifications and Sound are on,
also while the dialog has never been opened. Turning off any item stops
new notices for that item and leaves displayed ones in place.

Keep the v0.1.0 master settings and their storage keys. Store each item
and column with its own key in the same local storage, following existing
storage events. Read missing or invalid values as the defaults. Do not
write defaults. A failed write lasts only for that page. Observe even
disabled items so enabling them does not bring back old notices.

Keep **Notifications with tabs closed / タブを閉じた後の通知** in Menu.
At a secure address show “Notifications with tabs closed are configured separately.” /
「タブを閉じた後の通知は別設定です。」 Reuse dialog scrolling and focus
return. Close the dialog on role or login loss.

## At an insecure address

Show the [address explanation](dashboard-gaps.md#4-the-words-that-say-why)
in place of the switch status. Leave out the separate-settings line.
Show clear, disabled Notification boxes without reading or changing their
stored choices. Sound starts off. When on, all Sound boxes can be changed.
The first fresh wait with its sound enabled in one look and each due batch
with any matching sound enabled (including either origin of a carried end)
each give one [candidate](notification-sound.md#at-an-insecure-address).
Observation and the turn checks below continue even while focused or muted.

## Waiting notifications

Read all existing waiting items. A permission card goes in Permission
request. A blocking question, including a later question that holds an
agent, goes in Question (answer now). A nonblocking question goes in
Question for later. Action markers and errors keep their existing triggers.
Select the first fresh enabled item in existing order and use its sound
choice. Keep the total waiting count and all cards. On waiting-list
updates, close its notice if the full list is empty.

## Turn-end handoff

Use the work-to-input-wait handoff from
[notifications with tabs closed](closed-notifications.md#scope): sending,
thinking or using a tool, optionally followed by done or error, then
`waiting_input`. A result alone counts for nothing. A direct change from
permission or question wait to input wait is silent. First sight already
in input wait, including at open or reconnect, establishes a baseline.
Repeats, replayed records and disconnect make no handoff. Live state
changes still count during transcript replay. Input wait followed by
permission or question still uses the existing waiting notification.

Read and retain `ext.turn_origin` on the first live transition into
`waiting_input` for that handoff. Map only `peer` to Between agents.
Map an absent, invalid or unknown value to Your request. Repeat envelopes,
history, replay, and snapshots do not change the recorded origin.

## When to tell

Use one shared detector and clock for both builds. While anyone is
pending, check once every interval, initially **one second**. Tell the
agents who were already pending at the previous check and are still in
the same input wait. The first check comes one interval after the first
handoff. Tell one by name or several as one count. With the
clock running on time, each handoff waits one to two intervals, and two
when it is the only one. Later handoffs do not delay earlier ones.

At kaoiro `0b43422e`, queued work resumed after 2 ms in each of two Codex
wrapper runs and about 0.61 ms in a Claude Code host run, with stand-ins
for the engines. One second leaves room for delivery and scheduling.
A hidden Chromium 151 tab checked at intervals up to 1.46 seconds
in the first five minutes and about 60 seconds apart afterwards.
With simulated handoffs arriving every second, 41 were due together, the
oldest after 100 seconds. Shortening the interval cannot guarantee
timely delivery in a throttled tab.
Antigravity can stay in input wait while queued work starts and may still
be announced.

Leaving input wait drops that handoff from both checks. A return starts
a new handoff and repeats leave the clock as it is. Use the current
connection, role, settings and focus when telling. Disconnect or a new
login clears pending entries. An agent disconnect clears that agent's
pending entry and carry-over. Consume suppressed batches at the check.

An end of Your request that an agent leaves before it was told carries
over: its next end also counts as Your request, besides its own item,
and one of them being on is enough.

Nothing carries over if the page has the focus when the agent goes back to
work. The carry ends when an end of that agent is told or consumed at a
check, when an error result blocks one, and whenever pending entries are
cleared.

Count each eligible agent once. A grouped completion can sound if at
least one of its entries has an enabled notification and sound for a
matching item. The Sound switch still applies.

Track live state and error results without waiting for history or markers.
A live error result cancels any pending completion and blocks completion
until input wait or the start of new work. An error state followed by
success can still produce a completion. Ignore historical and replayed
results and keep existing notices for errors and requests.

The current page and worker focus checks still apply. Any focused page of
this client build suppresses the completion, including a different desk.
The bundle's worker checks `/web/` windows. Focusing only the legacy
dashboard leaves the bundle eligible. Completion does not add to the
waiting count. An unrelated update, including an empty waiting list,
leaves a displayed completion in place.

## Display and cue

A completion closes only earlier completions. On the shared Push tag it
also replaces the notice with that tag. A waiting or error notice may
replace a completion. Keep the ordinary page cue
and its worker acknowledgement and one-second reply deadline. Give it
its own three-second spacing, leaving later waiting or error cues free.
Mark completions in the worker's notification
data, including when they use the shared tag, so the empty waiting-list
close skips them and leaves their sound requests alone. A close on focus,
notifications Off (including from another tab), logout or permission or
role loss keeps its existing scope. Use a separate worker message for turn
ends so an old worker ignores them.

Use the existing closed-tab turn-end title and body for one agent. A
matching, unexpired Push registration with turn ends enabled for an agent
in this batch uses `kaoiro:wait`. There it replaces a waiting notice with
the same tag, as the Push for this handoff would.
Without that coverage, make the tag from the input-wait state entry, or
from the ordered state entries for a group.

| Use | English | Japanese |
|---|---|---|
| One agent | Turn ended - {name} / Waiting for input | ターン終了 - {名前} / 入力待ち |
| Several | {count} turns ended | {件数} 件のターンが終わりました |

Reuse the existing name handling and click behavior. Keep reply text,
tool names, error details and session information out of the notice.

## Checks

Drive states one envelope at a time, in the real wrapper order. For
queued work use done, input wait, sending and thinking in sequence,
also testing the engines that go straight to thinking. Check work that
stays waiting, including without a result, and the direct change from
permission or question wait. Send three handoffs a few milliseconds
apart before the same check and expect one count at the next check.
Also check handoffs across a check boundary and a stream of late ones.

Negative controls must fail if any of these changes slips in:

- Announce a queued-work handoff before its interval or on first sight.
- Announce the three closely spaced handoffs separately.
- Announce while a window of this build is focused on a different desk.
- Skip the page's sound path for an agent covered by Push.
- Without Push coverage, replace a permission notice with a completion.
  With or without it, mute the permission cue arriving one second after a
  completion cue.
- Close a differently tagged error or action marker with a completion
  covered by Push.
- Replace an error with a completion for the same work cycle. Exercise
  both arrival orders of the error result and the state events.
- Suppress completion after recovery from an error state without an
  error result, or because of a replayed error result.
- Close a completion on an unrelated update with no waiting items.

Also check repeat and replay, logout, disconnect during the delay, settings
and role at the check, and turning off turn ends with a notice displayed.
Verify both builds and run shared-tag and sound cases through the worker.

Check EN/JA, widths 1280/360, keyboard use, global status, defaults,
v0.1.0 choices, failed writes, independent edits in two tabs, and the
full waiting count with some items off. Test sound at normal page entry
with an ordinary gesture, after enabling and after reload. Keep the dialog
closed and let the production path call `sound.open()`.

Also reject versions that:

- Stop sound after reload until the dialog is opened.
- Drop carry-over, retain it after an error, carry over while the
  page is focused when returning to work, or test only Your request
  for a carried end instead of its own item too.
- Read origin at the check after an unmarked `waiting_input` repeat
  arrived instead of retaining the origin on the original transition.
- Restore old waiting items when enabled, or sound a muted item.

Check carry-over across several peer turns, a peer turn waiting for
permission, and a reconnect. Empty the waiting
list after a shared-tag completion replaced a waiting notice. The
completion and its sound request remain.

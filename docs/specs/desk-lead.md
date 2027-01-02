---
title: One lead per room
description: Choosing a lead for every device and addressing the right agent.
status: accepted
last_updated: 2027-01-02
related_adrs: [5]
related_specs: [desk, desk-sheet, team-work, attachments, connection]
---

# One lead per room

An operator or admin chooses the same **Lead** (まとめ役) for all
devices, including in the lobby. This is kaoiro's
[representative](https://github.com/sakuraiyuta/kaoiro/blob/4973aeed68d8a81d2652394690b23d2cdcd406c6/docs/reference/inter-agent/rooms.md#representatives).
It changes display and the addressee at a desk. It grants no authority,
opens no route between rooms and changes no work or reset targets.
No automatic choice, transfer or import.

Land and publish this change only after a server release with room
representatives. Reload the client page to use it.

## What the room says

Use the latest `rooms_snapshot` on this connection. Read each room's
`representative_agent_id` afresh. There is no new join capability.
A viewer sees no lead paper, choice, hint, badge or special placement,
even with a saved browser choice. Follow [connection](connection.md#state)
for stale views and role changes. Never offer a save on a stale view.

| Value | What the operator sees |
|-------|------------------------|
| Absent or malformed | Lead unknown. Show the causes below and no change button |
| Null | No lead. A choice is possible |
| Nonempty string, confirmed | Name and full ID. Change or clear |
| Nonempty string, unconfirmed | Full ID, marked unverified. Replace or clear |

Confirmation needs membership here **and** a state or directory entry
for this ID, with no known deletion. A cut list can still confirm a
member it includes. Never infer membership from the lead, even in the
lobby. Keep a valid room with a malformed optional field. Only dropped rows
and memberships count towards `dropped`, as for any room snapshot.

Unlike the bundled dashboard, wait for explicit membership even after
a lobby launch. Choose that agent once a snapshot or rejoin confirms it.
An older server such as `v2026.12.28.1` can omit the lead. Never reuse
a previous value. Remove the browser reader and writer but leave
`kaoiro-client-ng.leads` untouched. Without an addressee the desk cannot
send. Point to direct conversations without suggesting a choice that
the person cannot make. The team and reports remain.

## Choose or clear

On a tile show the confirmed name and, with a seat, the status line.
No lead ID, state or button there. Show the value on the lead's
paper and at the lobby heading. Put "Change the lead" on that paper and
in the [lobby controls](places.md#controls-of-a-desk), in the last
row or inside the lobby fold on a phone. Use the same dialog in both.

- Name the room, distinguishing namesakes. Start with its current choice.
  Offer radio buttons for No lead (まとめ役なし) and every confirmed
  member, including disconnected and directory-only agents, by name
  then ID. Show both, wrapping long IDs. An unverified selection remains
  visible, with its name if the client knows it, but disabled. Save (保存)
  requires a valid selection or an explicit null and a live operator with
  this field still available.
- Refresh candidates. Show "Current lead" and the value separately
  only while it differs from the one at opening. Keep the selection.
  Saving can replace another person's choice. The last successful
  save wins. Cancel discards only this selection.
  Outside dismissal follows
  [room names](moving-around.md#closing-by-a-click-outside).
- On Save check again and send `set_room_representative` once with
  `version: "0"`, `room_id` and `agent_id` (explicit null to clear).
  Lock the dialog until the outcome. Close on matching `ok` with the
  requested `room_id` and `representative_agent_id`. Only snapshots
  change the display, even if one arrives before the reply or somebody
  else saves next. A missed push can leave the old display until the
  next snapshot or rejoin.
- On refusal show the reason and keep the selection subject to the
  same checks. For example, check the team again on `room_mismatch`.
  A bad success reply, timeout, lost connection, `room_change_unconfirmed`
  or `rooms_unavailable` means it may have saved. Follow the
  [one reconnect rule](connection.md#requests), with no replay.
  Close the dialog. Keep the note at the top naming the desk and
  attempted choice (name and ID at Save, or No lead). Read the next
  snapshot. A late save can follow.
  On `forbidden` it may also have saved. Drop privileged state and
  rejoin as for [questions](later-questions.md#sending). An old
  connection's outcome cannot change the new view.

## When the lead changes

Use the same choice on every open surface. A disconnect keeps it.
A saved move out or deletion clears it on the server. Returning does
not restore it. A room that disappears takes its choice with it.

- Only a confirmed lead with a seat takes first place at the desk.
  Show its status line on the lead's paper.
  Place its current report once under "Where it stands" with its course.
  With no report, substitute none. Move the other seated agents back to
  [team work](team-work.md) in their usual order. Follow
  [report placement](desk-sheet.md#where-each-report-goes) even for a
  directory-only lead. No refetch, change to closed matters, waiting
  counts or desk order. The lobby still has no desk, reports or input.
  Reset uses the lead first when forming its rows and updates the badge
  without changing anyone's selection.
- The choice dialog leaves the composer unfocused while open and
  immediately after closing. Return to "Change the lead" or its
  [fallback](moving-around.md#where-the-focus-goes).

## Writing at a desk

[Replying to a report](desk-sheet.md#reply-to-a-report) opens this same input
for the confirmed lead, subject to the writing pause below.

Only a connected lead with a seat gets an input. Drafts, files and
sends stay with their agent. A change with no focus inside the composer
switches directly, even with a draft, unless the rule below is active.

When the addressee changes while focus is inside the composer (including
IME composition), remember just the original agent A. Close the input.
Focus the page heading, never the new button. While a live connection
has no room list there is no heading. Follow the usual [focus rules](moving-around.md#where-the-focus-goes)
then. A new connection with the same lead is no change of the addressee.
Continued typing and a submit from that focused input cannot
reach a new agent. This guarantee excludes a change during a press
of Send without composer focus.

- For A show A's input again. For any other eligible lead show only
  "Write to NAME" in its place. For no eligible lead show neither.
  The same rule survives any number of changes, clears, disconnects
  and reconnects at this desk within the login and role.
- Announce "The lead changed" only when the room list explicitly says
  someone other than A or no lead. If A remains lead but disconnects,
  keep "A is not connected." Say nothing about a change while a live
  connection has no room list.
- Link once to A's conversation if A has draft text or the input
  [holds something](attachments.md#at-a-desk), including just files
  or a held send result. If A is still lead but disconnected, use that
  same link. While remembering A, offer no link for another lead's
  held items. Leave space between the link and the Write button.
- Forget A as soon as A's input returns, when leaving the desk or
  when pressing the current Write button. On pressing, focus that
  agent's text field.
- A file choice opened for A still goes to A alone during the pause
  if eligible under [At a desk](attachments.md#at-a-desk). Keep its
  rules for clearing, moving, disconnected leads with held items and
  sends in progress. [Deletion](attachments.md#a-deleted-agent) ends
  the deleted agent's drafts, link and pending work as usual.

## New words

| English | Japanese |
|---------|----------|
| Lead / Lead of DESK | まとめ役 / DESK のまとめ役 |
| No lead | まとめ役なし |
| Everyone shares this choice. | この選択は全員に反映されます。 |
| Lead unknown. The server may be older, there may be too many desks and agents or the desks may have been unreadable at startup. Check the server log. | まとめ役が分かりません。サーバーが古い、机とエージェントの数が多い、起動時に机を読み込めなかった可能性があります。サーバーの記録を確認してください。 |
| You cannot send from here. Open an agent above to write to them directly. | ここからは送れません。上のエージェントを選ぶと、直接メッセージを送れます。 |
| Change the lead | まとめ役を変更 |
| Current lead | 今のまとめ役 |
| Unverified | メンバーか確認できません |
| Save not confirmed for DESK (CHOICE). It may still take effect. | DESK のまとめ役 (CHOICE) の保存を確認できません。後から反映されることがあります。 |
| The lead changed. / Open the conversation with A | まとめ役が変わりました。 / A との会話を開く |
| Write to NAME | NAME に書く |
| This agent is not here. | このエージェントはここにいません。 |
| Invalid agent ID. | エージェントの ID が正しくありません。 |

## Checked

- Stand-in server: all cells above, stale and cut lists, role loss,
  crossed replies and pushes, missing push, each failure and rejoin.
  Seed a conflicting local choice. Assert exact requests including
  clear, and no writes on load, disappearance or reconnect.
- Real server: two clients including the bundled dashboard, operator,
  admin and viewer. Choose, replace, clear, disconnect, move, return,
  delete and restart, including the lobby. Try the older server too.
- Browser: [design checks](../guides/design.md#before-a-change-of-the-page-lands)
  and [phone measures](phone-layout.md#measure), keyboard, equal names,
  256-character IDs, reports with and without seats, two drafts and
  changes during typing, IME composition, file choice and send. Compare
  focus on each composer control with an unfocused draft with files.
  Keep typing including Space. Check heading focus, then text focus
  after pressing. Try A to B to C, A back again, a clear, disconnect
  and rejoin, leaving the desk, and a picker returning to A while
  paused. In separate trials while typing, disconnect A and reconnect
  the client with A still lead. Neither announces a change. Check for
  one link for text alone, files alone or a held result when the desk
  returns without A's input, and normal switching when it returns
  with A's input. With just files for A, check for one link to A
  both on a switch to B and on A disconnecting while still lead.
  A switch to B or to No lead must announce the change.
  Check focus during the dialog and on return for
  both reply and snapshot orders, by keyboard and pointer.
  Simulate a click that leaves the composer as the active element
  until the handler for "Change the lead" runs. Focus must still return to
  that button, never to the composer.
- Negative controls: use the reply as current state, fall back to the
  local ID, and retarget an open picker, separately. Each must fail a
  check above.

---
title: One lead per room
description: Choosing a lead for every device and addressing the right agent.
status: draft
last_updated: 2026-12-29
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
A viewer sees no choice, hint, badge or special placement, even with a
saved browser choice. Follow [connection](connection.md#state) for stale
views and role changes. Never offer a save on a stale view.

| Value | What the operator sees |
|-------|------------------------|
| Absent or malformed | Lead unknown. Check the connection and server version. No change offered |
| Null | No lead. A choice is possible |
| Nonempty string, confirmed | Name and full ID. Change or clear |
| Nonempty string, unconfirmed | Full ID, marked unverified. Replace or clear |

Confirmation needs membership here **and** a state or directory entry
for this ID, with no known deletion. A cut list can still confirm a
member it includes. Never infer membership from the lead, even in the
lobby. Keep a valid room with a malformed optional field. Only dropped rows
and memberships count towards `dropped`, as for any room snapshot.

An older server such as `v2026.12.28.1` and a server short of space
can both omit the field. Neither the previous snapshot nor
`kaoiro-client-ng.leads` fills the gap. Remove the browser reader and
writer. Leave the key untouched. Say that browser choices do not carry over and that saving is
for everyone. Without an addressee, explain
that the desk cannot send but direct conversations can. The team and
its other reports remain available as offered by the server.

## Choose or clear

On a desk tile show only the lead's name if confirmed, with no change
button. Open the desk for details. Show the table above on the lead's
paper and at the lobby heading. Put the Lead button on that paper and
in the [lobby controls](places.md#controls-of-a-desk), in the last
row or inside the lobby fold on a phone. Use the same dialog in both.

- Name the room, distinguishing namesakes. Start with its current choice.
  Offer radio buttons for No lead (まとめ役なし) and every confirmed
  member, including disconnected and directory-only agents, by name
  then ID. Show both, wrapping long IDs. An unverified selection remains
  visible but disabled. Save (保存) requires a valid selection or an
  explicit null and a live operator with this field still available.
- Refresh candidates and show the current value separately if it changes.
  Keep the selection. Saving can replace another person's choice. The
  last successful save wins. Cancel discards only this selection.
  Outside dismissal follows [room names](moving-around.md#closing-by-a-click-outside).
- On Save check again and send `set_room_representative` once with
  `version: "0"`, `room_id` and `agent_id` (explicit null to clear).
  Lock the dialog until the outcome. Close on matching `ok` with the
  requested `room_id` and `representative_agent_id`. Only snapshots
  change the display, even if one arrives before the reply or somebody
  else saves next. A missed push can leave the old display until the
  next snapshot or rejoin.
- On refusal show the reason and keep the selection subject to the
  same checks. For example, check the team again on `room_mismatch`.
  A bad success reply, timeout, lost connection or
  `room_change_unconfirmed` means it may have saved. Follow the
  [one reconnect rule](connection.md#requests), with no replay.
  Say the save is uncertain. Read the next snapshot for the current
  choice. It cannot prove who saved it, and a late save can follow.
  On `forbidden` it may also have saved. Drop privileged state and
  rejoin as for [questions](later-questions.md#sending). An old
  connection's outcome cannot change the new view.

## When the lead changes

Use the same choice on every open surface. A disconnect keeps it.
A saved move out or deletion clears it on the server. Returning does
not restore it. A room that disappears takes its choice with it.

- Only a confirmed lead with a seat takes first place at the desk.
  That agent's status line appears on the tile and on the lead's paper.
  Place its current report once under "Where it stands" with its course.
  With no report, substitute none. Move the other seated agents back to
  [team work](team-work.md) in their usual order. Follow
  [report placement](desk-sheet.md#where-each-report-goes) even for a
  directory-only lead. No refetch, change to closed matters, waiting
  counts or desk order. The lobby still has no desk, reports or input.
  Reset uses the lead first when forming its rows and updates the badge
  without changing anyone's selection.
- Only a connected lead with a seat gets the desk input. A change from
  any device leaves text, files, notes, pending sends and results with
  the original agent. Show only the new agent's own draft in its input.
- At the instant the addressee changes, check only whether focus is
  inside the desk composer, including during IME composition. If so,
  announce the change and withhold the new input until the person
  presses "Write to NAME" (NAME に書く) for that ID. Another change
  invalidates that button. Without an addressee there is no input.
  No trailing keystroke or submit goes to the new agent.
- Otherwise switch directly, even with a draft or files. Do not track
  who saved the choice. The composer has no focus while the
  choice dialog is open or immediately after it closes. Return focus
  to the Lead button or its [fallback](moving-around.md#where-the-focus-goes).
- Apply [At a desk](attachments.md#at-a-desk) unchanged, including the
  link for a disconnected or unseen chosen ID with held items. If the
  file input survives, a picker returns only to its original agent if
  still eligible. If removed, discard the selection. A send already
  begun keeps its target. [Deletion](attachments.md#a-deleted-agent)
  ends that agent's drafts and pending work as specified there.

## Checked

Implementation estimate using the existing dialog, page, request and
focus helpers. About 500 more lines of tests, outside the source total.

| Source | Added | Removed |
|--------|------:|--------:|
| Room field, member check and storage | 25 | 47 |
| Dialog, request and page wiring | 120 | 0 |
| Desk, composer and reset | 60 | 20 |
| Lobby and desk list | 30 | 3 |
| English and Japanese | 30 | 4 |
| Total | 265 | 74 |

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
  Change again before pressing. Check focus during the dialog and on
  return for both reply and snapshot orders, by keyboard and pointer.
  Simulate a click that leaves the composer as the active element
  until the Lead button's handler runs. Focus must still return to
  that button, never to the composer.
- Negative controls: use the reply as current state, fall back to the
  local ID, and retarget an open picker, separately. Each must fail a
  check above.

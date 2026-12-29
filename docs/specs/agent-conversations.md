---
title: Conversations between agents
description: The operator's list of conversations and closing one at a time.
status: accepted
last_updated: 2026-12-29
related_specs: [connection, moving-around, places, resetting-a-desk]
---

# Conversations between agents

An operator can find an open conversation between agents and close it from this client.
The list and the single close follow the bundled dashboard's Conversations section, with the
outcome and incomplete-list notices described below. The requests are available in kaoiro
v2026.12.28.1 and use the [connection's](connection.md#requests) existing request path.

The dialog covers the ordinary server list, including closed rows on request. Search, filters
by desk, closing several at once, conversation contents and the live conversation summary
are outside this dialog. [Resetting a desk](resetting-a-desk.md) covers the bulk operation.

## Opening and reading

Only an operator sees the button or the dialog and can send its requests, under the
[existing role rules](connection.md#roles-and-capabilities). The button is by the controls
of the desk list, in its **Actions and order** (操作と並び順) fold on a narrow window.
The list covers the whole server, including the lobby, even while the desks are unknown.
The [rules for places](places.md#dialogs-of-these-controls) apply to the dialog and its opener.

- Read on opening, on a new live connection while open, on Refresh, and after an `ok`
  or refusal on the connection that sent the close, if it is still live.
  Ask for `list_conversations` without a scope.
  Refresh stays available while reading. Only the latest read on the current live
  connection counts, and closing the list discards pending reads.
- Initially show that the list is loading. During a refresh on the same connection, the
  previous readable list stays visible until the answer. A refusal, a missing answer, or
  a reply without a conversations array gives a load error, with Refresh available while
  live. The error replaces the rows.
- Keep server order, newest first. Show participant names (IDs if unknown), the ID's first
  eight characters, turns, status and the readable start time in the language chosen in the client.
  Show the reason only for a closed row with `close_reason: "peer_closed"`.
- The checkbox for closed rows starts off each time the dialog opens. It filters locally.
  Show the count of hidden closed rows, also when the list is incomplete.
- If the server marked the list as cut (`conversations_incomplete`) or a row cannot be
  read, say that some conversations cannot be shown. Omit rows without a nonempty
  ID, a nonempty array of nonempty participant ID strings, a text start time, a finite turn
  count or a known status. A cut list can still offer a close for each readable open row.
  If no rows are shown, use the incomplete notice for a partial list. For a complete
  list, say either “No open conversations” or, with the checkbox on, “No conversations”.
- A lost connection clears the rows and shows that the connection is not live. Dismiss
  an unsent confirmation. Keep a sent confirmation and show its result as below. Loss
  of role or leaving the page closes both dialogs and discards their results.

## Closing one

Only an open row offers **Close conversation**. Keep its ID and participants when the
operator opens the confirmation. Refreshing the list cannot change that target. Show the
participants and the full ID as wrapping text. Follow the [dialog and focus
rules](moving-around.md#where-the-focus-goes), with Cancel focused first.

Confirm uses `change()` to send `close_conversation` with the full `conversation_id` on
the connection that offered it. While it waits the operator cannot send again or dismiss
the confirmation, including with Escape or a click outside. At the answer, timeout or
disconnect, apply the following rules. The confirmation shows its own errors and unknown
outcome. There is no separate page note.

| Result | Confirmation and list |
|--------|-----------------------|
| `ok`, `conversation_closed` or `unknown_conversation_id` | Dismiss the confirmation and read the list again if still on that connection. The list shows what the server now reports. |
| Other refusal | Leave the reason in the confirmation and read the list again on the same connection. |
| Unconfirmed, including timeout or loss of connection | Say that the close could not be confirmed. Follow [the connection's reconnect rule](connection.md#requests) and read the list on the new live connection. Keep the result until dismissed, with no retry from this confirmation. |

The client never repeats a close by itself. After a refusal that leaves the confirmation
open, keep the reason visible until the next press, so that the same reason is announced again.

- On the same live connection the operator can press Close conversation again.
- As soon as that connection ends, disable the button and show the instruction below
  the reason to cancel and choose again from the list. Announce it as an alert without
  moving focus. Keep the instruction and the disabled button after reconnecting.

An unconfirmed close never shows that instruction. Dismiss the result and use an open
row from the new list to try again. The list uses the read result even after a successful
close, so it can still show the closed row when the checkbox is on.

## Words and size

Use [Careful, ◆](look.md#actions) for the row and confirm buttons and the existing
“Cannot be opened again” band. At 360 px the rows and confirmation wrap, the list
scrolls in the dialog, and keyboard and touch can reach every control.

| English | Japanese |
|---------|----------|
| Agent conversations | エージェントどうしの会話 |
| Show closed conversations too | 閉じた会話も表示 |
| N closed conversations hidden | 閉じた会話 N 件を非表示 |
| No open conversations | 開いている会話はありません |
| No conversations | 会話はありません |
| Some conversations cannot be shown | 一部の会話を表示できません |
| Could not load the conversations | 会話の一覧を取得できませんでした |
| Open / Closed | 開いている / 閉じている |
| Started TIME | 開始 TIME |
| Closed by a participant | 参加者が閉じました |
| Close conversation | 会話を閉じる |
| The participants will be notified. | 参加者に通知されます。 |
| Closing the conversation… | 会話を閉じています… |
| Could not close the conversation (reason) | 会話を閉じられませんでした (理由) |
| The connection ended or changed. Cancel this and choose the conversation from the list again. | 接続が切れたか、再接続されました。この確認をキャンセルして、一覧から選び直してください。 |
| It is not known whether the conversation was closed | 会話を閉じられたか確認できません |

## Checked

| With | What to check before landing |
|------|------------------------------|
| Stand-in server | No control or request for a viewer. Read on opening, manual refresh, reconnect and each close outcome on the expected connection. Refresh while reading, reverse two replies and deliver a reply after dismissal or role loss. |
| Stand-in server | Server order, closed rows and hidden count, an unknown participant, two conversations of the same pair, empty and partial lists, a malformed row, a broken list and a refused or unanswered read. |
| Stand-in server | Cancel sends nothing. Refresh after opening a confirmation and verify that neither the participants nor the sent ID changes. A double press, Escape and a click outside cannot send again or dismiss a pending close. Check success, both “already closed” responses and refusal. A disconnect before sending dismisses confirmation. A timeout reconnects once, while a disconnect while sending uses the existing reconnect. Both keep the unconfirmed result dismissible with no retry in it, and read on the new connection. |
| Stand-in server | After a refusal, lose the connection and reconnect. From the loss onward the reason stays, the instruction appears, the button stays disabled and no close is sent. Cancel and choose again to send on the new connection. No instruction on the same connection or after an unconfirmed retry. |
| Real server | With the server used by the bundled dashboard, close one of two open conversations of the same pair. Check the participant notice, the refreshed closed row and the other open row. Check read and close as a viewer at the server boundary. |
| Browser | At 360 px and wide, in English and Japanese, check long names and IDs, keyboard and touch, focus after a row disappears, and no sideways scroll. |

Negative controls admit a viewer, apply an old read, make a malformed row actionable,
allow a second close while a request waits, allow a retry on a different connection,
or bypass reconnect after a timeout. The corresponding tests must fail.

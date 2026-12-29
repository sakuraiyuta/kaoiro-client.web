---
title: Conversations between agents
description: The operator's list of conversations and closing one at a time.
status: draft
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
of the desk list, in its fold on a narrow window. The list is for the whole server,
including the lobby, and can be read even while the desks are unknown. The [rules for
places](places.md#dialogs-of-these-controls) apply to the dialog and its opener.

- Read on opening, on a new live connection while open, on Refresh, and after an `ok`
  or refusal on the connection that sent the close, if it is still live.
  Ask for `list_conversations` without a scope.
  The dialog owns the results. The latest read on the current live connection wins,
  and closing the list discards its pending reads.
- Initially show that the list is loading. During a refresh on the same connection, the
  previous readable list stays visible until the answer. A refusal, a missing answer, or
  a reply without a conversations array gives a load error, with Refresh available while
  live. The error replaces the rows.
- Keep server order, newest first. A row shows the participants by name (ID if unknown),
  the first eight characters of the ID with the full ID available, turns, open or closed, the start
  time in the browser's locale when it can be read, and the reason when a participant
  closed it. Use the usual names for agents, including agents that are away.
- Hide closed rows at first and show how many were hidden from this list. The checkbox
  shows them too without reading again. It starts off each time the list dialog opens.
- If the server marked the list as cut (`conversations_incomplete`) or a row cannot be
  read, say that some conversations cannot be shown. Omit rows without a nonempty
  ID, a nonempty list of participant IDs, a text start-time field, a numeric turn count
  or a known status. A cut list can still offer a close for each readable open row.
  An empty complete list (after filtering) says that there are no open conversations.
  An incomplete list with no rows to show uses the incomplete notice.
- A lost connection clears the rows and shows that the connection is not live. A
  confirmation that has sent nothing is dismissed. When the connection returns, the
  dialog re-reads the list. A lost role or leaving the page closes both dialogs and drops
  their results.

## Closing one

Only an open row offers **Close conversation**. Keep its ID and participants when the
operator opens the confirmation. A later refresh cannot change that target. The confirmation
shows the participants and the ID, with the full ID available, and says what will happen.
Closing is final for that conversation, and the server notifies its participants. The
[dialog and focus rules](moving-around.md#where-the-focus-goes) apply. Cancel has first
focus.

Confirm uses `change()` to send `close_conversation` with the full `conversation_id` on
the connection that offered it. While it waits the operator cannot send again or dismiss
the confirmation, including with Escape or a click outside. Loss of the role still ends
the view. An answer unlocks the confirmation, as does a timeout or loss of its connection.

| Result | Confirmation and list |
|--------|-----------------------|
| `ok`, `conversation_closed` or `unknown_conversation_id` | Dismiss the confirmation and read the list again if still on that connection. The list shows what the server now reports. |
| Other refusal | Leave the reason in the confirmation and read the list again on the same connection. |
| Unconfirmed, including timeout or loss of connection | Say that the close could not be confirmed. Follow [the connection's reconnect rule](connection.md#requests) and read the list on the new live connection. Keep the result until dismissed, with no retry from this confirmation. |

The client never repeats a close by itself. After a refusal, a retry on the same connection
requires a press of the button. After an unconfirmed close, dismiss the result and use
an open row from the new list to try again. The list uses the read result even after a
successful close, so it can still show the closed row when the checkbox is on.

## Words and size

Use the [look](look.md#actions) for an action that ends something for good. At 360 px
the rows and confirmation wrap, the list scrolls inside the dialog, and every control
can be reached by touch or keyboard. Use the ordinary words for loading, refreshing,
connection, the short and full identifiers, and reasons given by the server.

| English | Japanese |
|---------|----------|
| Agent conversations | エージェントどうしの会話 |
| Show closed conversations too | 閉じた会話も表示 |
| N closed conversations hidden | 閉じた会話 N 件を非表示 |
| No open conversations | 開いている会話はありません |
| Some conversations cannot be shown | 一部の会話を表示できません |
| Could not load the conversations | 会話の一覧を取得できませんでした |
| Open / Closed | 開いている / 閉じている |
| Closed by a participant | 参加者が閉じました |
| Close conversation | 会話を閉じる |
| This conversation cannot be reopened. Its participants will be notified. | この会話は開き直せません。参加者に通知されます。 |
| Closing the conversation… | 会話を閉じています… |
| Could not close the conversation (reason) | 会話を閉じられませんでした (理由) |
| It is not known whether the conversation was closed | 会話を閉じられたか確認できません |

## Checked

| With | What to check before landing |
|------|------------------------------|
| Stand-in server | No control or request for a viewer. Opening, manual refresh, reconnect and each close outcome read on the expected connection. Reverse two replies and deliver one after dismissal or role loss. |
| Stand-in server | Server order, closed rows and hidden count, an unknown participant, two conversations of the same pair, empty and partial lists, a malformed row, a broken list and a refused or unanswered read. |
| Stand-in server | Cancel sends nothing. While waiting, double press, Escape and a click outside cannot send again or dismiss the confirmation. Exercise success, both “already closed” responses and refusal. After a timeout on a live connection, reconnect once. After a disconnect, let the existing reconnect proceed. In both cases read on the new connection, leave the unconfirmed result dismissible and offer no retry within it. Only the confirmed ID is sent. |
| Real server | With the server used by the bundled dashboard, close one of two open conversations of the same pair. Check the participant notice, the refreshed closed row and the other open row. Check read and close as a viewer at the server boundary. |
| Browser | At 360 px and wide, in English and Japanese, check long names and IDs, keyboard and touch, focus after a row disappears, and no sideways scroll. |

Negative controls admit a viewer, apply an old read, make a malformed row actionable,
allow a second close while a request waits, or bypass reconnect after a timeout.
The corresponding tests must fail.

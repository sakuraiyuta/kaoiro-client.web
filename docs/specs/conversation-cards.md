---
title: Waiting cards in a conversation
description: Open an agent's existing waiting cards where its conversation is read.
status: draft
last_updated: 2026-12-29
---

# Waiting cards in a conversation

Let the operator open an agent's waiting card without leaving its conversation.

## What opens

Use the same waiting entries and order as the desk and the page over all desks,
limited to this agent.

| Waiting entry | Opens |
| --- | --- |
| Tool permission | The same permission card, including any session offer |
| Question from a tool that holds the turn open | The same tool question card |
| Operator question that still waits for the operator, whether it stops the agent or is for later | The same [operator question dialog](later-questions.md#the-dialog) |

An unreadable request, permission recovery, an action mark, an error and a
question waiting for the agent's reply get no entry here. Permission recovery
continues through [Settings](permission-recovery.md). The viewer still sees the
agent's state and gets no waiting control, question text or permission details.

Opening selects the same card in the existing workspace or question store.
It makes no request, adds no history entry and does not open a card on arrival.
Drafts, session approval rules, the conditions for answering and the outcome
are shared with the waiting lists. Only the card has answer controls. Its link
to the conversation is omitted when that conversation is already open.

## Where it stands

At 360 px, keep a place at the end of the row of Settings and the transcript
filters. In a wide window, use the end of the same filter row, with Settings
in the head. Reserve the place even when empty, so an arrival or removal
moves neither the log nor the composer. It is empty and out of the tab order
when there is no eligible entry. Keep a target at least 40 px high.

At 360 px keep 8 px of row padding on each side, 4 px between filters and 6 px of button padding on each side. In Chrome the Japanese and English buttons used 48 and 74 px in a 329 px row, leaving 63 and 8 px, with the row 41 px high both shown and reserved.

With one entry, the button opens it directly. With several, it opens a small
list attached to the button over the log, in waiting-list order. The list names
each permission or question and its buttons only open cards. Opening or
dismissing that list does not resize the log. Escape in the list dismisses it
and returns focus to its button. Use the same conversation and card layout
at both widths, including when the conversation has been resized.

## While it is open

The card opens above the conversation, at its title. The conversation and page
behind it cannot be operated or scrolled. Preserve the page's scrollbar space,
the conversation's reading position and the composer draft. The card itself
scrolls. Escape dismisses the top surface only. A click outside follows the
[card's existing rule](moving-around.md#closing-by-a-click-outside) and is never
passed through to the conversation. The operator question uses its own existing
dismissal behaviour.

After an answer, keep the card open with its existing result. Keep a usable
focused control. If the focused action is disabled or removed, focus the card's
Close button. When the card closes, focus the conversation button if it still
offers that request, or the conversation heading otherwise. Closing does not
follow the log or change its reading position.

If a live update settles the request elsewhere, the entry goes away and the
open card shows its existing ended state with sending unavailable. An unseen
or changed request is handled by the same card rules as from the waiting list.
If the link is lost, keep the last view and the draft with the existing offline
notice and no sending. A new live state decides whether the request can still
be answered. Nothing is sent again on reconnect. Loss of the operator view
removes the controls and any open card.

## Checked

| Area | Acceptance checks |
| --- | --- |
| Entries and role | Open each kind from both places. Offer several on one agent, a request on another, and each excluded kind. Open as a viewer and lose the operator role with a card open. |
| Same path | Draft in one place and reopen from the other. Compare request body and count, including a session offer and a duplicate press. Check a refused or unconfirmed send. |
| Layout | At 360 × 575 and 1440 px in both languages, use a long name, a scrolled log, and a composer draft. While a request arrives, gets removed or opens, check the log anchor and composer position. Scroll the long card without moving the page or conversation behind it. |
| Focus | Check first focus, Tab, Shift+Tab, dismissal by Escape and outside-click behaviour. Check the return with the opener present and gone, and the Close button when the focused action becomes unavailable. |
| Live changes | Settle the request elsewhere, replace its content, lose the connection and rejoin with the same or a settled request. Compare the result and enabled controls against the card from the waiting list. |

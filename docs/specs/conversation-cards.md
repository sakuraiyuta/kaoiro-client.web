---
title: Waiting cards in a conversation
description: Open an agent's existing waiting cards where its conversation is read.
status: draft
last_updated: 2026-12-30
---

# Waiting cards in a conversation

Let the operator open an agent's waiting card without leaving its conversation.

## What opens

Use the same waiting entries as the two waiting lists, in their order after
filtering for this agent and for these kinds.

| Waiting entry | Opens |
| --- | --- |
| Tool permission | The same permission card, including any session offer |
| Question from a tool that holds the turn open | The same tool question card |
| Operator question awaiting the operator, whether it stops the agent or is for later | The same [operator question dialog](later-questions.md#the-dialog) |

An unreadable request, permission recovery, an action mark, an error and a
question waiting for the agent's reply get no entry here. Permission recovery
continues through [Settings](permission-recovery.md). A viewer sees the agent's
state. The controls, question text and permission details are operator-only.

Opening selects the same card in the existing workspace or question store.
It makes no request, adds no history entry and does not open a card on arrival.
Only the card has answer controls. Drafts, eligibility, session approval and
outcomes are shared with the waiting lists. In both kinds of card, omit the
link to the conversation if it is already open and keep Close on the right.

## Placement and words

At 360 px and in a wide window, use the row immediately above the composer,
where Stop the current work goes. There is no reserved space. Keep Stop at the
left end and the button that opens waiting cards at the right end, whether one
or both are present. When a single permission replaces Stop and when Stop
returns, preserve the row height and the composer's position. The row can grow if it also shows the result of
asking the agent to stop. When reading earlier entries, keep the entry being
read at the same offset from the top of the log. When following the end,
keep the newest entry in view. State labels continue to wrap in the header. When the
conversation itself needs to scroll, this can also move the composer on the
screen.

A question for later can appear alongside Stop. Keep both buttons in the
same row. Stop and the full answer labels may wrap. The short English
"Answer" stays on one line. When a question arrives
during idle and there is room to shrink the log, its new row takes space
from the bottom, with the same rules for reading and following the end. For
a disconnected agent, the row is above the note and any Restore button.

| Control or title | English | Japanese |
| --- | --- | --- |
| One tool permission | Answer the permission request | 許可に答える |
| One question | Answer the question | 質問に答える |
| Two or more entries | {n} waiting | 対応待ち {n} 件 |
| List title | Waiting from {name} | {名前} の対応待ち |

On a narrow window in English, the button for one request reads "Answer" and
uses less horizontal padding to clear Stop's former position. Its full name
is kept for screen readers. Show the count without truncation and
keep a target at least 40 px high. Use the Forward button from [look](look.md).
If any offered entry stops the agent,
draw the red square without text and append the waiting list's word for
Stopped (停止中) to the accessible name. For a question for later use the
waiting list's attention mark.

One entry opens its card directly. Two or more open the existing dialog
component with a list in waiting-list order. Name each request the same way
as in the waiting list and give it a button that only opens its card. This
dialog opens at its heading, with Close and dismissal by Escape or a click
outside. Choosing a card closes the list first. A live change to one entry
leaves the list open. A confirmed change to zero closes it. Loss of connection
retains the last list. While a new question list is pending, keep its last entries
visible in the chooser and let them be opened again once the new list arrives.

## While a card is open

The card opens above the conversation and starts at its title. The conversation
log and composer keep their places. The conversation and page behind the card
take no clicks while it is open. The page uses the same scroll behaviour as
behind other dialogs. Escape dismisses only the top dialog. A click outside
follows the card's [existing dismissal rule](moving-around.md#closing-by-a-click-outside).

After an answer the card stays open with its existing result. If focus was on
an action that becomes disabled or is removed, follow the
[focus rule](moving-around.md#where-the-focus-goes) for the top dialog. This also
applies to cards opened from a waiting list and to the operator question
dialog. Closing the card or list returns focus to the conversation button
if present, including a replacement for the original button, or to the
conversation heading if it is gone.

If a live update settles the request elsewhere, the entry goes away and the
open card shows its existing ended state with sending unavailable. An unseen
or changed request follows the existing rules for that card. If the link is
lost, keep the last view and draft with the existing offline notice and no
sending. The new live state decides whether the request can still be answered.
Nothing is sent again on reconnect.

Loss of the operator role closes and clears the list and both kinds of card,
from either entry point. Regaining it opens nothing. Leaving the conversation
or deleting its agent closes any list or card opened from that conversation.

## Bundled dashboard

Comparison with kaoiro's bundled dashboard at
[develop e2e7229](https://github.com/sakuraiyuta/kaoiro/commit/e2e72299fdaa318283d1cdce56a73c0c2e510e9b).

| | Bundled dashboard | This client |
| --- | --- | --- |
| Tool permission and tool question | Answer in an expanded panel between the log and composer. It can be collapsed | Open the shared card with a button |
| Permission with truncated input | An explicit confirmation can enable Allow | The existing card still requires complete input for Allow |
| Operator question for later or that stops the agent | Answer in the shared drawer outside the conversation | The same existing question dialog can also be opened from the agent's conversation |
| Viewer and recovery | Waiting state only for a viewer. Recovery has its own guidance | Waiting state only for a viewer. Recovery is in Settings |

## Checked

| Area | Acceptance checks | Negative control |
| --- | --- | --- |
| Entries and role | Open each kind from both places. Include simultaneous kinds, another agent and each excluded kind. Open as a viewer, then lose and regain the operator role with a list or card open | Show a control to a viewer, mix in another agent or reopen a stale card |
| Same path | Draft in one place and reopen from the other. Compare request body and count, including a session offer, a duplicate press, a refusal and an unconfirmed send | Send from the entry button or change the action sent by either entry point |
| Layout | At 360 × 575 and 1440 × 900, including a conversation resized to 400 px, use both languages and a two-digit count. Check the log when reading earlier entries and when following its end, with a composer draft through working → permission-waiting → working. Check Stop and the waiting button alone and together. Read Answer in a 360 px English list | Place Stop and the waiting button at the same edge, split Answer, move the composer in the one-for-one switch, or lose the reading offset |
| List and focus | Open with two or more entries. Check two → one → zero, a reconnect before questions arrive, and losing the role. Use Tab, Shift+Tab, outside clicks and Escape. Check focus on opening, when an answer disables or removes the focused action, and when closing with, without or after replacing the opener | Treat a pending list as empty, let Escape dismiss two dialogs, or leave focus on the page body after sending |
| Live changes and navigation | Settle elsewhere, replace content, lose the link and rejoin with the same or a settled request. Compare against the waiting-list card. Leave by browser Back or delete the agent with the conversation card open | Send for a settled request or keep the conversation card open after leaving |

Estimate for implementation: about 175 net added lines in `src/`, including
closing conversation-owned cards when leaving.

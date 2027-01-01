---
title: First release
description: What the first release contains with the kaoiro server as it is, what stands in for missing server features, and the units it is built in.
status: accepted
last_updated: 2027-01-01
related_adrs: [2, 5, 6, 7]
---

# First release

The operator asked on 2026-12-27 to implement as much as the kaoiro server of that day
allowed. The [desk](desk.md) stays the target; this document says which part of it was
built first, and its rules hold where no later spec replaces them. What is built today is listed in
[features](../features.md).

## What stands in for missing features

| Desk | Needs from the server | First release |
|------|----------------------|---------------|
| Team, desk | — | A room. The lobby is the waiting room |
| Matter | Exists | Open, edit, close, read closed ones, also when the room is gone |
| Lead | No such role | Originally chosen in the browser. Now [shared per room](desk-lead.md) |
| Where it stands | Typed report | Title and goal of the matter, and the status line of the lead, marked as the agent's own words with its time. [Reports on the desk](desk-sheet.md) came later |
| Course, concerns, results, changes of direction | Typed report | Not shown. The status lines of the other agents are listed as "what each one says it does". The course came later with the [reports on the desk](desk-sheet.md) |
| Stopped for the operator | Exists | Open tool permissions, waiting questions, permission recovery, marks raised by agents, and the last error of an agent |
| Waiting question | Exists as the question dialog | A question card with the fields the dialog has |
| Non-waiting question, revision, asking back | Missing | Not built. "Write to the agent" is next to the card. [Questions for later](later-questions.md) came later |
| Decisions, delegation, record of a matter | Missing | Not built |
| Conversation with one agent | Exists | Built |
| Copying a team | Missing | Not built. A room can be created and agents moved. [Copying](copying-a-team.md) came later |

The client never presents a stand-in as the real thing: a status line is not called
a report, and a missing part is not drawn empty.

## Rules for the parts

**Permissions and questions.** A card exists only for the current
`ext.pending_permission` or `ext.pending_question` in the state of an agent, and a
question only if its wrapper offers the dialog. An envelope that does not name
`session_capabilities` says nothing about the dialog; then the `question` row that the
server derives counts as the offer. Otherwise the rows of the marks and the
`permission_request` and `question_request` envelopes are hints and make no card. A
draft and an answer belong to one agent and one request with the content that was shown;
the client checks again when it sends. The request itself takes one answer: while one is on
its way or was passed on, no other is sent, also not to changed content under the same id,
and the card says so. After `ok` the card says "passed on" and stays until the state of the agent
no longer has the request; a card whose decline this page passed on says that. The words of a card are
in [question card](question-card.md#words-on-the-cards). A request that replaces another one starts
without a draft, and the old draft is shown for copying. When a request disappears, the note says
"no longer waiting", with what is known of the own answer: none, refused, passed on, or
unconfirmed, and stays until the person closes the card. Who or what ended it, and
whether the answer counted, is not known and not said. If the state does not tell
whether the agent still waits, for example because a cut list leaves the agent out, the
card says so, keeps the draft and sends nothing.

A tool permission can be allowed at once unless its input is
[known to be missing or cut](conversation-cards.md#allowing-a-request-without-seeing-what-it-would-do).
Then the person can deny it, or state that they allow it unseen. Codex
takes no words with a decision, so its cards have no field for them. With
a complete offer, the operator can [approve for the session](session-tool-approvals.md).

**Clearing a mark.** One request at a time. A refusal and an unknown outcome stay as a
note with the text of the mark, also when the mark is gone, until the person closes it.
Before that the mark cannot be cleared again. After it the person can try again: the
server gives no mark an old id, so a second request can clear nothing else. The note
says whether the server lists the mark now, not why, and says nothing while the whole
list or the row of the agent has not arrived.

**Permission recovery.** The row says that the agent cannot go on until its
permission settings are applied again, and opens the
[permission section of its settings](permission-recovery.md#where-to-act).

**Errors.** The last failed result of an agent is shown until the operator has looked at that
agent ([with the page in focus](notifications.md#errors-and-the-focus)) or it finishes a later
turn. It is worded as "ended with an error", not as
something to answer.

**Status lines.** A cut line is shown as plain text with "…" and a way to read the
whole of it. A whole line is shown as Markdown. On a desk, a first line with the form
that kaoiro asks for is shown in its parts ([team work](team-work.md)).

**Matters without a room.** While the list of rooms is known, open matters whose room is
not in it have a place of their own next to the desks, with the room name of that time, and can be
closed there. While the list is not known, open matters are shown with the room name of
that time and nothing is said about the room. Closed matters can be read for one room or for all. Deleting a room says
that its open matter stays open.

**Moving and deleting.** The confirmation shows the numbers of the server's preview
with the note that they can change. Every new list of rooms and members, also one with
the same content, and every new connection makes it ask again, and nothing can be
confirmed before the newest answer. The result shows the actual numbers. After an
unconfirmed move or deletion the client reconnects and shows the membership; it does not
offer to repeat. It says that conversations between agents of two rooms may have stayed
open, and links to the bundled dashboard, where they are listed and closed. Rooms that
share a name are shown with the start of their id.

**Session reset.** The confirmation belongs to the session and the connection that it was
opened for. The session is the one the agent was
[last seen in](attachments.md#what-an-agent-takes), also by a live line of the transcript;
a completed reset leaves none known. If either changes, or another reset begins, it stays
invalid, and the person has to start again. Checked by these cases:

- after live lines of another session and then of the first one again, nothing is sent;
- replayed lines, a `history` and lines without a session id leave it valid (where a replay
  [cannot be told](attachments.md#what-an-agent-takes), nothing is promised);
- opened while no session is known, as after a completed reset, it becomes invalid once one
  is seen, also the one that the reset named, and the person opens it again;
- a completion that arrives late, after another session was seen, leaves none known, whether
  it names an earlier session or none: it brings no earlier session back.

The reply says only that the server accepted; it names no request, and
the reset of another operator can be told after it. So the client never calls a run the
own one. It shows that a reset was accepted, whether one runs, and how the last one
ended that was seen in this login, whoever asked for it. If the connection is lost after
the acceptance and before the end of any run that may be the own one, a note says that the
result is not known, whatever arrives later. No message can be sent to an agent while its
session is being reset; the text stays.

**Where the controls are.** Move an agent in its [settings dialog](agent-settings.md).
An agent that loses its connection keeps its seat. Agents that the server knows only
by name are listed below the seats of their desk or of the waiting room, so that they
can be opened and moved. They count as not connected only if the list of agents is
complete; otherwise their state is not known. Where a room is
renamed and deleted is said in [places](places.md#controls-of-a-desk). The waiting room cannot be renamed;
a matter opened there by another client is listed with the matters without a desk.

**Notes about changes.** The numbers of a move or deletion, and every change whose
end is unknown, stay as a note above the page and in the conversation concerned
until the person closes it. When saving a matter has an unknown end, the form
closes and the note keeps the typed title and goal; the form takes no more changes while
it saves. What a note says about now comes from the current connection only. The notes end
with the login, and when the person loses a role or an ability that the server had granted.

## Not in the first release

Some of what the first release left out came later:
[starting, stopping and restoring one agent](starting-agents.md), changing its
[permission](agent-permissions.md), its [name and deletion](changing-agents.md),
[copying a team](copying-a-team.md), [attachments](attachments.md),
[notifications](notifications.md), [users](users.md) and [resetting a desk](resetting-a-desk.md). Each of these says what it does not include.

Still not built:

- server settings. They are in the bundled dashboard, which the client links to;
- A2UI cards.

## Units

Each unit lands on its own and leaves a working client.

| Unit | Content |
|------|---------|
| A. Base | Toolchain, checks, login, connection, state, requests, a plain list of rooms and agents |
| B. Desk | List of desks, seats with persona, choosing the lead, status lines, conversation, instruction, interrupt |
| C. Waiting for you | Question card, tool permission, marks, errors, and one list over all desks |
| D. Team | Matters, rooms, moving agents; model, effort and session reset of an agent |

## Conditions for all units

- English and Japanese, chosen by the browser and changeable.
- Usable from 360 pixels of width, with the keyboard alone, with reduced motion, and
  with a contrast of 4.5 for text.
- A draft of a message or an answer survives a lost connection and a change of the
  selected agent. It is not kept after the page is closed.
- An action that ends work or loses content asks first and says what is lost: session
  reset, closing a matter, deleting a room, moving an agent with open conversations.
- 40 agents and 200 transcript entries for each of them stay usable on a phone.

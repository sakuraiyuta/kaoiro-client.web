---
title: Resetting a desk
description: Closing the conversations inside one team and giving its agents new sessions, in one dialog.
status: accepted
last_updated: 2027-01-02
related_adrs: [5]
related_specs: [desk, connection, first-release]
---

# Resetting a desk

Before a team begins with something else, its old conversations and sessions are often in the
way: every agent goes on reading what the last piece of work left behind. The operator decided on
2026-12-28 to have one action for a whole desk, and that it **works like the room cleanup of the
bundled dashboard** (kaoiro `c62a6f8d`: `lib/roomCleanup.ts`, `lib/bulkCleanup.ts` and
`confirmRoomCleanup` in `App.svelte`, all in `dashboard/src`). Three things are added:

1. The dialog names the agents, and the person can leave some of them out.
2. It says for each agent what became of it. The dashboard shows numbers only.
3. The dialog that closes a matter can lead to it.

It uses the requests that exist (`list_conversations`, `close_conversation`, `session_reset`) and
nothing new on the server. Only operators see it.

## Not included

- All desks at once: see [resetting all desks](resetting-all-desks.md).
- Interrupting an agent that works. The server refuses its reset.
- Conversations with an agent that is at another desk when the targets are checked. This does not close them.
- Agents that are not connected. A session saved for restoring them stays as it is.
- Trying again by itself, and taking back what was done.
- The matter, the lead, drafts and status lines. They stay as they are.

## Where it is

- "Reset this desk" is with the other controls of a desk, at its end. The waiting room has it as
  well, where an agent can be started in it, with the name "Reset the waiting room" (ロビーをリセット): "Reset all desks"
  is near.
- The dialog that closes a matter has the choice "Then reset this desk", off at first. If the server
  said that the matter was closed, the dialog of the reset opens. It asks on its own: closing the
  matter has happened by then, whatever the person does next. The choice is not there for a matter
  whose desk is not in the list of the desks.

There is **one at a time** in a page, whichever way it was opened: from the first request for the targets until
the dialog is closed no other one can begin. If the person closes the dialog while it waits for the targets,
the late reply is dropped and touches no dialog that was opened since. So is a reply of an earlier connection.

## What it is about

**The targets** are worked out from a reply to `list_conversations` with the scope `room_cleanup` and
from the lists of desks and agents as they are when it arrives. They are three lists of ids, each in ascending
order:

- the members of the desk, connected or not. A deleted agent is none, here and below, also while the list
  of the desks still has it: the server sends no new list after a deletion;
- the open conversations whose participants are all at this desk;
- the connected agents of this desk.

If neither the list of the agents nor that of the desks is cut, an agent that is in the first and that the second leaves
out was started since and sits in the waiting room ([connection](connection.md#state)), also as a participant of a
conversation. An id that only a conversation names is not known.

**Limit.** If the server saved a start at a desk but failed to send the list of the desks for it, that agent is seen in the
waiting room, here as on the rest of the page, and is a target there. The dialog names every agent, and each can be left
out.

There are none, and nothing can be reset, if

- the request is refused or has no answer, or its reply is cut (`conversations_incomplete`);
- the list of the desks or of the agents is cut, or does not have the desk;
- the desk of any agent in the list is not in the list of the desks, the desk of any participant of an open conversation
  is not known, or such a conversation names no participant or cannot be read (its id or its participants).

They are worked out **twice**: when the dialog opens, and again when the person presses "Reset". When it
opens, the ids of all desks, and the desk of every agent, must also be the same before and after the request;
names and the order of the desks do not count. The second time only the three lists are compared with the first
ones: if there are targets both times, a change at another desk does not matter, nor does an agent that only begins or ends its work. Leaving
agents out does not make these lists shorter. All this holds for the lists that have arrived: a move of which this page has
not heard changes nothing here.

If there are no targets, or the second ones are not the same, no change is requested. The dialog says that the
targets changed or could not be checked, and that it has to be opened again; it can then only be closed. (The
bundled dashboard closes its dialog and says the same in a note.)

## What the person confirms

The dialog says, with the name of the desk, how many conversations will be closed, and has a row for each
connected agent with its face, its name, its state of now, and whether it is the lead, in the order
of the seats. **Every row is taken at first**, whatever the agent does, and the person can leave it out. Leaving agents out changes nothing
about the conversations and nothing about the second check. The dialog also says that

- an agent whose reset succeeds forgets what was said to it, also what was said after this check, and its log
  is removed from the screen;
- an agent that is at work when its turn comes is refused by the server and keeps its session;
- none of it can be taken back;
- who is at the desk is checked once more after "Reset" is pressed, by what this page has heard until then. If
  somebody moves an agent after that check, or this page has not heard of it, the requests can still reach it
  at its new desk.

It promises nothing about a reset that was accepted: how it ends is said by [the result](#the-result).

"Reset" is possible if there is a conversation to close or a row that is taken. If the dialog
[has no footing any more](#when-it-has-no-footing-any-more) before the person presses it, it says that it has to
be opened again.

### Names

A choice belongs to the id of an agent, and the person makes it by the name. So every name in the dialog is the present
one, from the lists of the page, also during the run and in the result. Where two agents that the dialog names have the
same name, both show the id behind it: `Twin (host.1)`. That follows the present names too. An agent that no list has
now, as after a deletion, is named as it was when the dialog first named it, and **always** with its id. That name can
be an old one, and the id says who is meant.

**A new name of any row before the run ends the confirmation**, whether the row is taken or not, also if the agent gets
its old name back. Nothing is requested. The rows stay and show the present names, nothing can be chosen, and the dialog
says "An agent was renamed. Close this and open it again." (エージェントの名前が変わりました。閉じて、開き直してください。)
"Before the run" includes the wait for the second look at the targets, and covers the names that this page has received by
then. One that arrives later changes only what is shown, even if it was given earlier. A name that the page does not know
at the moment is no new name.

### When it has no footing any more

That is so if the connection is not the one the dialog was opened on or is not live, if the person is no operator
any more, if this connection has no list of the desks, or if that list or the one of the agents is cut.

## What happens

First the conversations are closed (`close_conversation`), then the agents that are taken are reset
(`session_reset` with the mode **`clear`**), both in the order of their ids, one request at a time, the next one
when the one before has its answer or had none in time. Nothing is sent twice. From "Reset" on nothing can be
chosen, and the dialog cannot be closed until the last answer.

**The run stops** if it has no footing any more, and at the answer `forbidden`. It sends nothing more then. The
footing is looked at right before a request is sent and right after its answer, and not in between: a list
that is cut and is whole again before the answer does not stop the run. The answer counts first, as the
table says, and then the run stops. Only the loss of the role [ends the dialog at once](#the-result). Everything
else lets the run go on:

| | Result |
|-|--------|
| **A conversation** | |
| `ok` | Closed |
| Any refusal, or no answer | Not confirmed as closed |
| **An agent** | |
| It is not in the list or not connected when its turn comes | Not asked: it is not connected |
| `ok` | Accepted |
| `agent_busy`, `unsupported_session_reset`, `invalid_mode`, `unknown_agent`, `missing_agent_id`, `invalid_agent_id`, `payload_too_large`, `invalid_payload` | Not reset, with the reason |
| No answer, `session_reset_pending`, or a reason that is not in this table | Not known |
| `forbidden` | Not reset, with the reason. The run stops |

A request that waits when the connection ends has no answer. The requests are bound to the connection on which
the dialog was opened. Whether the agent is still at the desk is not
looked at again after the second check, and neither is its state: the server decides about that.

### The result

The dialog then says

- how many conversations were closed, and how many are not confirmed as closed, because they were closed
  already, refused or not answered;
- for each agent that was taken: what the table says;
- if the run stopped: why, and which agents and how many conversations were not asked for.

An accepted reset ends later, often after the run, and `ok` does not name it. So its row says two things
apart: that the request was accepted, and **what is seen of the resets of this agent**. The client keeps the
resets of an agent in an order (`resetRuns`); one whose end is heard without its start stands before the one that
runs. The row shows the last in this order that has the mode `clear` and was not there yet when the request was
sent. That one runs, is complete, or failed, with the reason; it counts also if only its end was heard, or if it
was heard before the `ok`. It does not say whose it is. If none was heard, the row says only that the
request was accepted. When the connection ends, the row stays as it is, and if it shows no end, it says that the
end is not known; nothing that comes later changes it.

The result stays until the person closes it. This is the one place where the client does **not** connect
again right after an [unconfirmed change](connection.md#requests), since that would end the run. It does
so once, when the person closes the result, if a request had no answer in time and the connection is still
that one. A refusal that leaves the result unknown, as `session_reset_pending`, is an answer and does not count.
There is no note above the page either: the dialog has said it.

If the person is no operator any more, the dialog closes at once, without a result and without connecting again.
If the browser leaves the client or loads it again, nothing more is sent. Going to another desk or to the list of
desks is no such end: the dialog stays in front, and the run goes on.

## Checked

- With a stand-in server:
  - each reason for having no targets, when the dialog opens and at the second check, and each of the three
    lists that differs between the two, also by an agent that is left out: no `close_conversation` and no
    `session_reset` is sent;
  - an agent that was started in the waiting room after the list of the desks arrived: a desk can be reset without it,
    and the waiting room with it, but not while the list is cut or if its move to another desk is heard between the two;
  - between the two, an agent that begins to work, another order of the desks, and a move between two other desks: the
    run begins;
  - a new name of a row that is taken and of one that is left out, two names exchanged, and one changed and changed
    back: before "Reset", and received between "Reset" and the second reply. Nothing is requested, also no
    `close_conversation`, and the rows show the present names. A new name of an agent without a row: the run begins;
  - a new name during the run and after it: every request goes to the confirmed ids, and the rows and the lists of names in
    the result show the new name. A new name and then a deletion, of a row, of one that is left out because its desk is not
    known and of one that came up since: the name of the beginning with the id, also if another agent has that name now;
  - two equal names from the start, and names that become equal before the run and during it: each of the two shows its id,
    and no other row does;
  - each line of the table, for the first and the last request of its kind, that the next one follows, and the
    order of the requests;
  - each way to lose the footing, before the person presses "Reset", before a request, and while one waits and
    still at its answer: that answer counts, and nothing more is sent. A list that is cut and whole again before
    the answer does not stop the run;
  - the loss of the role while a request waits: the dialog closes, there is no result, nothing more is sent, and
    the reset of the desk does not connect again;
  - a second way to open it while one is open, and a late reply after the dialog was closed and opened again;
  - rows that are left out: they are not asked, and the conversations are closed all the same;
  - no answer to a conversation and to an agent: the run goes on on the same connection, and there is one new
    connection after the result is closed, not before, and none after `session_reset_pending` alone;
  - an accepted reset that completes, that fails, that is heard before the `ok`, of which only the end is heard,
    that is followed by another one, and whose connection ends; and, while one runs, the late end of another one
    whose start was not heard: the row goes on showing the one that runs;
  - closing a matter with and without the choice, and one whose closing is refused or not confirmed: then
    no reset is offered;
  - the keyboard alone, 360 px and a finger, and 40 agents.
- With a real server and runner before it lands: a desk of three agents with one conversation inside, one
  with another desk, and one agent at work. Rename one of them in another tab while the dialog is open.

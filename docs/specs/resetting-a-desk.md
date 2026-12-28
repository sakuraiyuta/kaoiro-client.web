---
title: Resetting a desk
description: Closing the conversations inside one team and giving its agents new sessions, in one dialog.
status: draft
last_updated: 2026-12-28
related_adrs: [5]
related_specs: [desk, connection, first-release]
---

# Resetting a desk

Before a team begins with something else, its old conversations and sessions are often in the
way: every agent goes on reading what the last piece of work left behind. Today each session
is reset on its own page, and conversations between agents can be closed only in the bundled
dashboard. The operator decided on 2026-12-28 to have one action for a whole desk.

One dialog shows what will be closed and who gets a new session, lets the person leave agents
out, asks once, and then says for each what became of it. It uses the requests that exist
(`list_conversations`, `close_conversation`, `session_reset`) and nothing new on the server.
Only operators see it.

## Not included

- Interrupting an agent that works. The server resets only an agent that is idle or waits for
  input. Who is to be stopped is stopped first, in its own conversation.
- Conversations with an agent of another desk. They stay open.
- Agents that are not connected. They have nothing that could be reset.
- The waiting room, and all desks at once. The bundled dashboard has both.
- Trying again by itself, and taking back what was done.
- The matter. It stays as it is, and so do the desk, the lead, drafts and the status lines.

## Where it is

- "Reset this desk" is with the other controls of a desk, at its end, while the list of the
  desks is known and has it. The waiting room has none.
- The dialog that closes a matter has the choice "Then reset this desk", off at first. If the
  matter was closed, the dialog of the reset opens. It asks on its own: closing the matter
  has happened by then, whatever the person does next. The choice is not there for a matter
  whose desk is gone or that is in the waiting room.

## What the dialog shows

**What it is about is fixed when it opens**, on the connection that is live then: the agents
that are at the desk, and the conversations inside it. An agent or a conversation that comes
later is not added, and the dialog says so.

### Conversations

The list is asked for once, with the scope `room_cleanup`. A conversation is **inside the desk**
if it is open and every participant is at this desk in the list of the desks. The dialog says
how many are inside and will be closed, and how many more are open with somebody at this desk and
stay open, because somebody else in them is elsewhere or it is not known where.

Until the reply is there, and if it is refused, does not come, or says that it is not complete
(`conversations_incomplete`), nothing can be started. In the last three cases the dialog says
why and leads to the bundled dashboard.

### Agents

One row for each connected agent of the desk, with its face, its name, its state and whether it
is the lead. A row can be left out.

| The agent | Its row at first |
|-----------|------------------|
| Is idle or waits for input, and offers the chosen kind of reset | Taken |
| Is in any other state | Left out. It says that it is at work, or waits for the person, and that the server refuses a reset now. The person can take it |
| Does not offer the chosen kind of reset | Left out, and cannot be taken. It says so |

The state that a row shows is the one of now. What is taken changes only by the person, or when
the kind is changed: then the table is applied again to all rows. Agents of the desk that are not
connected are counted in one line. If the server cut its list of agents or of desks, the dialog
says that there may be more than these, and nothing can be started.

The kind of reset is chosen once for all rows: a new session, which is chosen at first, or a new
session with the shown log emptied, as in the settings of one agent.

The dialog says what is lost: **the agents forget what was said to them. What they need for their
next work has to be written down before**, by the lead as well, if its row is taken. It says that
the conversations are closed for good, also for those whose rows are left out.

"Reset" is possible if the connection is still the one the dialog was opened on and is live, the
list of the conversations is there, and there is a conversation to close or a row that is taken.
On another connection the dialog says that it has to be opened again.

## What happens

First the conversations, then the rows from top to bottom: one request at a time, the next one
when the one before has its answer. From the first request on, nothing can be chosen any more.

**Before each request this is looked at again**, in what the server told last:

| What is found | Then |
|---------------|------|
| The connection is another one or not live, the person is no operator any more, or a complete list of the desks does not have the desk | Nothing more is sent |
| A participant of this conversation is not at the desk any more | It is not closed, and counts as staying open |
| This agent is not at the desk or not connected any more, or was seen in another session than when the dialog opened, or a reset of it began since then | It is not reset. The row says which |
| None of these | The request is sent, and never a second time |

"Another session" is told as for [one reset](first-release.md#rules-for-the-parts).

| Answer | A conversation | A row |
|--------|----------------|-------|
| `ok` | Closed | "Accepted", then as for one reset: whether a run goes on, and how the last one ended |
| `conversation_closed`, `unknown_conversation_id` | Counts as closed: it is not open any more | |
| Another refusal | Counts as not closed, with the reason | The reason. For `agent_busy`: that the agent is at work |
| No answer in time | It is not known whether it was closed | It is not known whether it was reset |

- A refusal does not stop the others, unless its reason is `forbidden`. **After a request without an
  answer nothing more is sent**: the client connects again then, as after every unconfirmed change.
- What was not asked for is said to be so.
- An accepted reset ends later, often after the last request. If the connection is lost before that,
  the [note of one reset](first-release.md#rules-for-the-parts) says that its result is not known.
- At the end the dialog says how many conversations were closed, stayed open or are not known,
  and has each row with its result. It stays until the person closes it. What is left to do is
  done by opening it again: it then shows what is open and who is there at that time.
- The dialog cannot be closed from the first request until the last answer. If the page is left,
  nothing more is sent. Closing it afterwards ends nothing: an accepted reset is followed as for one
  reset, and a request without an answer has its note above the page.
- If the role is taken away, the dialog closes, and nothing more is sent.

## Checked

- With a stand-in server:
  - the three tables, each line for a conversation and for the first, a middle and the last row;
  - a conversation with an agent of another desk, with one whose desk is not known, and one that
    is closed by somebody else after the dialog opened;
  - an agent that moves away, starts to work, ends, or is reset by somebody else while the
    others are being asked;
  - a list that is cut, refused, or late: after the dialog was closed, and after a new connection;
  - that nothing is sent before "Reset", nothing twice, and nothing after a stop;
  - closing a matter with and without the choice, and one whose closing is refused or not
    confirmed: then no reset is offered;
  - the keyboard alone, 360 px and a finger, and 40 agents.
- With a real server and runner before it lands: a desk of three agents with one conversation
  inside, one with another desk, and one agent at work.

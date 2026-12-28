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
- Emptying the shown log. The new session is the kind `new`: what was shown stays. The other
  kind is in the settings of each agent.
- Conversations with an agent of another desk. This does not close them.
- Agents that are not connected. A session saved for restoring them stays as it is.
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

## What it is about

The dialog asks for the conversations once when it opens, with the scope `room_cleanup`. **When the
reply arrives, everything is fixed**: the conversations in that reply, and the agents that are at the
desk in what the server told last at that moment. Until then the dialog says that it is getting
ready. What comes later is not added, and the dialog says so.

It says why, leads to the bundled dashboard, and can only be closed, if the request is refused or has
no answer, if the reply says that it is not complete (`conversations_incomplete`), or if at that moment
the list of the desks or of the agents is cut, or does not have the desk.

- **A conversation is closed** if it is open in the reply and every participant is at this desk.
- Open conversations with somebody at this desk and somebody who is elsewhere, or of whom that is
  not known, are counted: they are not closed by this.
- **There is a row for each connected agent of the desk**, with its face, its name, its state and
  whether it is the lead. Those that are not connected are counted in one line.

| The agent, the first line that is true | Its row at first |
|----------------------------------------|------------------|
| Does not offer the kind `new` | Left out, and cannot be taken. It says that this agent cannot switch sessions |
| Is in the middle of a reset, whoever asked for it | Left out, and cannot be taken in this dialog, also after that reset has ended. It says so |
| Is idle or waits for input | Taken |
| Is in any other state | Left out, with its state and "cannot be reset now". The person can take it, for the case that it is done when its turn comes |

After that only the person changes what is taken. The state in a row is the one of now.

## What the person confirms

Next to the button stands, with the name of the desk: how many conversations are to be closed, and how
many agents are to get a new session, with their names. The dialog says that

- **the agents forget what was said to them. What they need for their next work has to be written
  down before**, by the lead as well, if its row is taken;
- the conversations are closed for good, also those of agents whose rows are left out;
- none of it can be taken back, also if only a part of it is done in the end;
- before each request it is looked at again who is at the desk and in which session. If somebody moves an
  agent or gives it a new session and this page has not heard of it yet, the request can still be sent.

"Reset" is possible if the connection is the one the dialog was opened on and is live, and there is a
conversation to close or a row that is taken. On another connection the dialog says that it has to be
opened again.

## What happens

First the conversations, then the taken rows from top to bottom: one request at a time, the next one
when the one before has its answer. From the first request on, nothing can be chosen any more.

**A request is sent only if all of this is known to be so, in what the server told last**, and never a
second time:

| For | It is known that | Else |
|-----|------------------|------|
| All | The connection is that one and live, the person is an operator, and the list of the desks has the desk | **The run stops.** Nothing more is sent |
| A conversation | Every participant is at the desk | Skipped, and the next one follows |
| A row | The agent is at the desk and connected, offers the kind `new`, and is idle or waits for input. When everything was fixed no reset of it was going on; since then none began, and it was seen in no other session | Skipped with the reason, and the next one follows |

"Not known" is not enough: an agent that is missing in a list that is cut is skipped. The last line
holds for good: what was seen once is not undone by a line of the earlier session or by the end of
that reset. Which session an agent is in is told as for [one reset](first-release.md#rules-for-the-parts).

These are checks of the client. The server is asked by the id of a conversation or of an agent alone, so
a move or another reset that it handles just before the request, and that the client has not heard of,
does not hold the request back.

### Answers

| Answer | A conversation | A row | The run |
|--------|----------------|-------|---------|
| `ok` | Closed | Accepted | Goes on |
| `conversation_closed`, `unknown_conversation_id` | Was not open any more | | Goes on |
| Any other refusal | Not closed, with the reason | Not reset, with the reason. `agent_busy` reads "cannot be reset now" | Goes on, unless it is `forbidden` |
| None in time, or the connection ended | Not known | Not known | Stops |

So two answers stop the run. `forbidden` does, since the person may not do any of this any more. No answer
does: as after every unconfirmed change the client connects again, and what the person confirmed belonged
to the connection before. After any other refusal the next one follows.

An accepted reset ends later, often after the run. The row then follows it as the settings of the
agent do for [one reset](first-release.md#rules-for-the-parts): whether one runs, and how the last one
ended, whoever asked for it. If the connection is lost before that, the note of one reset says that its
result is not known.

### The result

When the last answer is there, or the run has stopped, the dialog says why it stopped, and

- how many conversations were closed, were not open any more, were refused or skipped, are not known, and
  were not reached before the run stopped;
- for each row that was taken: accepted and how it goes on, refused or skipped and why, not known, or not
  reached before the run stopped.

It stays until the person closes it. It says that opening it again shows what is there then, and that
what is not known should be looked at before: an agent that was reset a moment ago would lose what it
was told since.

The dialog cannot be closed during the run. If the page is left, nothing more is sent. A request without
an answer also has its note above the page. If the role is taken away, the dialog closes.

## Checked

- With a stand-in server:
  - each line of the three tables, for a conversation and for the first, a middle and the last row;
  - a conversation with an agent of another desk, with one whose desk is not known, and one that
    somebody else closes after everything was fixed; one that begins before the reply, and one after it;
  - an agent that is being reset when everything is fixed, and whose reset ends before its turn without a
    session that is known; one that moves away, starts to work, ends, or is reset by somebody else while the
    others are being asked, and a late line of its earlier session after that; a list that is cut during the run;
  - a reply that is cut, refused, or late: after the dialog was closed, and after a new connection;
  - that nothing is sent before "Reset", nothing twice, and nothing after a stop;
  - closing a matter with and without the choice, and one whose closing is refused or not
    confirmed: then no reset is offered;
  - the keyboard alone, 360 px and a finger, and 40 agents.
- With a real server and runner before it lands: a desk of three agents with one conversation
  inside, one with another desk, and one agent at work.

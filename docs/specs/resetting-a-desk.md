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

- All desks at once. The bundled dashboard has that in its settings.
- Interrupting an agent that works. The server refuses its reset.
- Conversations with an agent of another desk. This does not close them.
- Agents that are not connected. A session saved for restoring them stays as it is.
- Trying again by itself, and taking back what was done.
- The matter, the lead, drafts and status lines. They stay as they are.

## Where it is

- "Reset this desk" is with the other controls of a desk, at its end. The waiting room has it as
  well, where an agent can be started in it.
- The dialog that closes a matter has the choice "Then reset this desk", off at first. If the server
  said that the matter was closed, the dialog of the reset opens. It asks on its own: closing the
  matter has happened by then, whatever the person does next. The choice is not there for a matter
  whose desk is not in the list of the desks.

## What it is about

**The targets** are worked out from a reply to `list_conversations` with the scope `room_cleanup` and
from the lists of desks and agents as they are when it arrives:

- the members of the desk, connected or not;
- the open conversations whose participants are all at this desk;
- the connected agents of this desk.

There are none, and nothing can be reset, if

- the request is refused or has no answer, or its reply is cut (`conversations_incomplete`);
- the list of the desks or of the agents is cut, or does not have the desk;
- the desk of any agent in the list, or of any participant of an open conversation, is not known, or such a
  conversation names no participant.

They are worked out **twice**: when the dialog opens, and again when the person presses "Reset". When it
opens, the desks and who is at which must also be the same before and after the request. If there are
none, or the second ones are not the same as the first, no change is requested, and the dialog says that
the targets changed or could not be checked, and that it has to be opened again. An agent that only
begins or ends its work changes nothing here.

## What the person confirms

The dialog says, with the name of the desk, how many conversations will be closed, and has a row for each
connected agent with its face, its name, its state of now, and whether it is the lead. **Every row is taken
at first**, whatever the agent does, and the person can leave it out. Leaving agents out changes nothing
about the conversations and nothing about the second check. The dialog also says that

- the agents that are taken forget what was said to them, and their logs are removed from the screen;
- an agent that is at work when its turn comes is refused by the server and keeps its session;
- none of it can be taken back;
- if somebody moves an agent after the check, or this page has not heard of it, the requests can still
  reach it at its new desk.

"Reset" is possible if there is a conversation to close or a row that is taken. If the connection on which
the dialog was opened ends, or one of the lists is cut, before the person presses it, the dialog says that
it has to be opened again.

## What happens

First the conversations are closed (`close_conversation`), then the taken agents are reset (`session_reset`
with the mode **`clear`**), one request at a time, the next one when the one before has its answer or none
came in time. Nothing is sent twice. From "Reset" on nothing can be chosen, and the dialog cannot be closed
until the last answer.

**The run stops**, and sends nothing more, if before a request or after its answer the connection is not the
one the dialog was opened on or not live, the person is no operator any more, or the list of the desks or
of the agents is cut or missing. It also stops at the answer `forbidden`. Everything else lets it go on:

| | Result |
|-|--------|
| **A conversation** | |
| `ok` | Closed |
| Any other refusal, or no answer | Not confirmed as closed |
| **An agent** | |
| It is not in the list or not connected when its turn comes | Not asked: it is not connected |
| `ok` | Accepted |
| `agent_busy`, `unsupported_session_reset`, `invalid_mode`, `unknown_agent`, `missing_agent_id`, `invalid_agent_id`, `payload_too_large`, `invalid_payload` | Not reset, with the reason |
| No answer, `session_reset_pending`, or a reason that is not in this table | Not known |

A request that waits when the connection ends has no answer. Whether the agent is still at the desk is not
looked at again after the second check, and neither is its state: the server decides about that.

### The result

The dialog then says

- how many conversations were closed, and how many are not confirmed as closed, because they were closed
  already, refused or not answered;
- for each agent that was taken: what the table says;
- if the run stopped: why, and which agents and how many conversations were not asked for.

An accepted reset ends later, often after the run. Its row follows the newest reset of this agent that
began after the request was sent: it runs, it is complete, or it failed, with the reason. The server does not
say whose reset that is, so another one can be meant. If the connection ends before that, the row
says that the end is not known. The page of the agent shows the same for
[one reset](first-release.md#rules-for-the-parts).

The result stays until the person closes it. This is the one place where the client does **not** connect
again right after an [unconfirmed change](connection.md#requests), since that would end the run: it
does so once, when the person closes the result, if a request had no answer and the connection is still that
one. There is no note above the page either: the dialog has said it.

If the page is left, nothing more is sent. If the person is no operator any more, the dialog closes.

## Checked

- With a stand-in server:
  - each reason for having no targets, when the dialog opens and at the second check, and each part of the
    targets that differs between the two: no `close_conversation` and no `session_reset` is sent;
  - an agent that begins to work between the two: the run begins;
  - each line of the table, for the first and the last request of its kind, and that the next one follows;
  - each reason to stop, before a request and while one waits: nothing more is sent;
  - rows that are left out: they are not asked, and the conversations are closed all the same;
  - no answer to a conversation and to an agent: the run goes on on the same connection, and there is one new
    connection after the result is closed, not before, and none without such a request;
  - an accepted reset that completes, that fails, and whose connection ends;
  - closing a matter with and without the choice, and one whose closing is refused or not confirmed: then
    no reset is offered;
  - the keyboard alone, 360 px and a finger, and 40 agents.
- With a real server and runner before it lands: a desk of three agents with one conversation inside, one
  with another desk, and one agent at work.

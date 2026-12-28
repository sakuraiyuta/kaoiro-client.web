---
title: State sheets
description: How the client gets the reports of agents about their work from the server and keeps them; what a desk shows of them is not written yet.
status: draft
last_updated: 2026-12-29
related_adrs: [5]
related_specs: [connection, desk, team-work]
---

# State sheets

kaoiro keeps, for each room, the latest report of each agent: what was reached, the next step and a course of up to
seven steps ([issue 2092](https://github.com/sakuraiyuta/kaoiro/issues/2092)). It is the first part of the
[state sheet](desk.md#the-state-sheet). The contract is that of the kaoiro repository at `dba9586b`:
[state sheets](https://github.com/sakuraiyuta/kaoiro/blob/dba9586bb1aa7a66a22288d378eaa36ebf3caec0/docs/reference/protocol/channels.md#state-sheets).

This version of the document has only the lower layer: what the client asks for, what it keeps, and when what it has
is no longer good. It follows the bundled dashboard except where a difference is named. **Nothing of it is on the
screen yet.** What a desk shows, and where, is a second part that waits for the operator.

## What is kept

For each room: the **target** and its **rows**, or one of two states without rows.

| State | Meaning |
|-------|---------|
| Ready | The rows are those of the present target of the room. The list can be empty |
| Not confirmed | Asked for and not answered yet, or the answer was for another target |
| Not available | The server said so, or the request failed |

And for all rooms together: whether this server has sheets at all. Without the capability `state_sheet: "v1"` in the
answer to the join the client asks for nothing and keeps nothing. That is so for a viewer and for a server that is older.

A row has the id of the agent, the name it had when it reported, the time, the revision, what was reached, the next
step if there is one, and the course: steps with a name, one of the states done, active and planned, and a note if
there is one. The rendering in `text` is not used. All of it is **text of an agent and not Markdown**. A row that does not
have this shape is left out and counted as dropped, as in every list ([connection](connection.md)); a list whose
`rows` are no list, or that lacks one of its ids, changes nothing and counts as one.

## Asking

- The rooms are the waiting room and every room of the list. The waiting room does not need the list.
- A room is asked for as soon as the connection is live, the capability is there and the open matters are known. The
  client sends `read_state_sheet` with the room and a new `request_id`. The reply only acknowledges it. The rows come
  as an event.
- A room that is new in the list is asked for then. One that left the list is forgotten.
- **Every new request for a room takes away what is kept of it**, until its own answer is there.

A room is asked for again when

1. another matter is open in it than before, or none any more, or the first one; a new title or goal is no reason,
2. a change arrives for another target than the one that is kept,
3. `state_sheet_reset` arrives; that concerns every room.

Nothing else asks again. No timer does, and no failure by itself.

## What arrives

| Event | Effect |
|-------|--------|
| `state_sheet_snapshot` with rows | Kept if it has the id of the last request for this room on this connection **and** a target that fits. Else it changes nothing |
| `state_sheet_changed` | Without rows that are kept for the room: nothing. For the same target: the agents in `removed` and the row of the author are taken out, the new row is put in. For another target: the room is asked for again |
| `state_sheet_snapshot` with `unavailable`, room and request | The room is not available, if it is the last request |
| the same with room and target | The room is not available, if this target is kept |
| the same with neither | All rooms are not available, also those that come later, until a reset or a new connection. Nothing is asked for in that time |
| `state_sheet_reset` | Everything that is kept goes, and all rooms are asked for again |

**A target fits** if it is the id of the open matter of the room, or, while the room has none, if it begins with
`none:`. The matters and the sheets come from two places in the server, so either can be first. If the rows are first,
they do not fit yet, and the matters that arrive later ask for the room again by rule 1.

A request that is refused or has no answer makes its room not available, if it is still the last one for the room.
**It never starts a new connection**, because it changes nothing on the server.

If the matters are not available, no room has a sheet and nothing is asked for. When they are known again,
all rooms are asked for.

## The life of what is kept

It belongs to the connection, like every other list: a new connection starts without it and asks again. Until the new
state is there, the page shows the last one with its age, also here. This differs from the dashboard, which drops the
sheets at once. When the role is lost or the login ends, everything goes at once. Nothing is stored in the browser and
nothing is written to the console.

## Checked

- No capability: no request, also after the matters and the rooms arrive. A viewer.
- The order of the join, the snapshot, the matters and the rooms in each way that can happen: each room is asked for
  once.
- Each line of the two tables above. An answer to an earlier request that arrives after a later request, with rows and
  with `unavailable`. The same room and target with another id.
- Rows before their matter, and the matter before its rows; a matter that closes and another one that opens while an answer is
  on its way; a new title.
- A change before the rows; one that replaces a row, adds one, and removes some, also with the author among the removed;
  one for another target.
- `unavailable` for all, then a new room, then a reset. A reset while requests are open.
- A room that leaves the list while its answer is on the way, and comes back.
- A refused request, one without an answer, and the end of the connection while requests are open. None of them makes a new
  connection.
- A row with a wrong state of a step, with a missing name, and with an unknown extra field; the last one is kept.
- The names of agents and rooms can be any text, also `__proto__`.

## Not included

- Anything on the screen, and any text of the user interface.
- Reading the sheet of a closed matter (`read_closed_sheet`). It comes with its page.
- Marks of change, changes of direction, concerns and results, and evidence, which the server does not have yet.

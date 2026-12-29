---
title: State sheets
description: How the reports of agents about their work are received and kept.
status: accepted
last_updated: 2026-12-29
related_adrs: [5]
related_specs: [connection, desk, team-work]
---

# State sheets

kaoiro keeps, for each room, the latest report of each agent: what was reached, the next step and a course of up to
seven steps ([issue 2092](https://github.com/sakuraiyuta/kaoiro/issues/2092)). It is the first part of the
[state sheet](desk.md#the-state-sheet). The contract is that of the kaoiro repository at `dba9586b`:
[state sheets](https://github.com/sakuraiyuta/kaoiro/blob/dba9586bb1aa7a66a22288d378eaa36ebf3caec0/docs/reference/protocol/channels.md#state-sheets).

This version of the document specifies only the lower layer: what the client asks for, what it keeps, and when what it
has is no longer good. This layer is built. The bundled dashboard is the model; what this client does is defined
here, also where it is stricter. What a desk shows of it is said in [reports on the desk](desk-sheet.md).

Live reads also keep [panels](panels.md#two-lists-on-one-sheet) as a
separate list on the same target. The rules below for rows and dropped
data describe reports. The panel view and declaration are still pending.

## What is kept

For each room: the **target** and its **rows**, or one of two states without rows.

| State | Meaning |
|-------|---------|
| Ready | The rows are those of the present target of the room. The list can be empty |
| Not confirmed | No answer yet, an answer that does not fit, or it is not known whether the room has a matter |
| Not available | The server said so, it refused the request, or it did not confirm that it took it |

And for all rooms together: whether this server has sheets at all. That is so if the answer to the join has
`state_sheet: "v1"` and `matters: "v1"`. Without both the client asks for nothing and keeps nothing: for a viewer, and
with a server that is older.

A **row** has the id of the agent, the name it had when it reported, the time, the revision (a safe whole number from
1), what was reached, the next step if there is one, and the course: steps with a name, one of the states `done`,
`active` and `planned`, and a note if there is one. "If there is one" means that the field is absent and not null. All
of it is **text of an agent and not Markdown**. The rendering in `text` and unknown fields are not kept.

What does not have its shape is left out and counted as dropped ([connection](connection.md)), also where the list
as a whole changes nothing:

- a row in a list; the other rows stay. A second row of the same agent in one list is left out too;
- as a whole, a change whose row, target, room or list `removed` is malformed, and a list without its ids or its rows.

The limits of the server (128 rows, 7 steps, the length of each text) are not checked again.

## Asking

The rooms are the waiting room and every room of the list. The waiting room does not need the list.

A room is asked for with `read_state_sheet`, its `room_id` and a new `request_id` (a version 4 UUID in small letters).
It **can** be asked for if all of this holds:

- the connection is live and the server has sheets,
- it is the waiting room or in the list,
- it is known whether it has an open matter,
- the server has not said that everything is unavailable, or it has sent a reset since.

It **is** asked for once when all of this holds for the first time, and again each time when it holds anew. While it
holds, the room is asked for again when

1. another matter is open in it than before, or none any more, or the first one; a new title or goal is no reason,
2. a change arrives for another target than the one that is kept,
3. `state_sheet_reset` arrives.

Nothing else asks again: no timer and no failure. When it no longer holds, what was kept of the room goes, and its
request ends.

**Not knowing a matter is not the same as no matter.** If a row of the list of open matters was dropped as malformed, it
could have been for any room that has no matter in the rest of the list. For such a room it is not known, until a list
without a malformed row arrives; the room is not confirmed. Rooms with a matter in the list are not affected. If the
matters are *unavailable*, it is not known for any room.

## Which answer counts

Each room has at most one **open request**. Asking for a room makes a new one, and what was kept of the room goes at
that moment. The open request ends when

- its rows were kept,
- the server refuses it, or says that the request, the room or everything is not available,
- a new request for the room takes its place,
- the room can no longer be asked for, or the connection ends.

**Whatever comes for a request that is not open changes nothing**: rows, "unavailable", and the reply to the request
itself, be it a refusal or a missing one. So nothing that was asked before a change can come back after it, also when
both times have no matter, and a late failure of an old request does not touch the new one.

The reply says only that the server took the request. The rows or an "unavailable" come as an event, for which the
server sets itself a limit of five seconds.

| Reply to the open request | Effect |
|---------------------------|--------|
| It was taken | None. If no event follows, the room stays not confirmed; no time is set for that |
| A refusal | The room is not available. No event follows a refusal, so the request ends |
| None in time | The room is not available, but the server may have taken the request. It stays open, and its rows still count when they come |

None of this starts a new connection or a new request, because reading changes nothing on the server.

## What arrives

| Event | Effect |
|-------|--------|
| `state_sheet_snapshot` with rows | For the open request and a target that fits: kept, and the room is ready. With a target that does not fit: nothing |
| `state_sheet_snapshot`, `unavailable`, with `room_id` and `request_id` only | For the open request: the room is not available |
| the same with `room_id` and `target` only | If this target is kept: the rows go, and the room is not available |
| the same with none of the three | No room is available, also those that come later. Everything that is kept goes, every open request ends, and no room can be asked for, whatever the matters and the rooms do, until a reset or a new connection |
| the same with any other choice of the three, or one that is no text | Malformed: counted, and changes nothing |
| `state_sheet_changed` | If nothing is kept for the room: nothing. For the target that is kept: the agents in `removed` and the author are taken out, then the new row is put in. For another target: the room is asked for again |
| `state_sheet_reset` | First everything that is kept goes, every open request ends, and "not available" ends for all rooms. Then every room that can be asked for is asked for. The others stay not confirmed and are asked for when they can be |

**A target fits** if it is the id of the open matter of the room, or, while the room is known to have none, if it is
`none:room:` with the id of this room, or `none:closed:` with an id. Which matter was closed last is not checked: the
client cannot know it at the start. That the answer is for the open request is what makes it the present one.

The matters and the sheets come from two places in the server, so either can be first. If the rows for a new matter come
before the list that has it, their target is not the one that is known, so they change nothing, and the list asks for
the room again.

Rows are changed by these events only. The deletion of an agent, its move, and its end of the connection change no row: a
report of someone who left stays with its matter.

## The life of what is kept

It lives with the connection, as in the dashboard. **When the connection ends, for whatever reason, all of it goes at
once**, although the rest of the last state stays on the page with its age. The reason is that the server can end a
connection because the role was taken away, and does not say so. A new connection starts without sheets and asks. The
end of the login and a join without the capability find nothing left. Nothing is stored in the browser and nothing is
written to the console.

## Checked

- Without each of the two capabilities: no request, also after the matters and the rooms arrive.
- The join, the snapshot, the matters and the rooms in each order that can happen: each room is asked for once. The
  payload of a request.
- Each condition under which a room can be asked for, once missing alone and then met. Each line of the tables of the
  events and the replies, each reason to ask again, and each reason for the end of a request, once alone.
- For a request that ended, for each of the reasons: its rows, its "unavailable", its refusal and its missing reply. The
  last two also while a newer request of the same room has no rows yet: that room stays not confirmed. Among the reasons no
  matter, then one that opens and closes, where the old and the new target both begin with `none:`.
- Rows after a missing reply are kept; rows after a refusal are not.
- The rows for a new matter before the list that has it, and after it; a new title.
- A list of matters with a malformed row: a room with a matter in it, one without, and one without that had rows; then a
  whole list.
- "Unavailable" for all: before the matters, with open requests, then matters that become unavailable and known again,
  then a new room, then a reset: exactly one request for each room at that moment. Rows of an old request after it and
  after the reset.
- A reset while the matters are unavailable: no request, then one for each room when they are known. A reset while it
  is known for some rooms only: these alone.
- A change before the rows; one that replaces a row, adds one, removes some, also with the author among the removed; one
  for another target; one with a malformed list `removed`.
- A room that leaves the list while its answer is on the way, and comes back.
- A row with a wrong state of a step, a missing name, `next: null`, revision 0, a second row of the same agent, and an
  unknown field; the last one is kept without the field.
- An agent with a row that is deleted, moves or disconnects: the row stays.
- The end of the connection with rows and with open requests, while the next attempts fail: the rows are gone and the
  other lists are there. A viewer afterwards, another login, an answer of the old connection.
- No failure of a request makes a new connection.
- The names of agents can be any text, also `__proto__`.

## Not included

- Anything on the screen, and any text of the user interface.
- Reading the sheet of a closed matter (`read_closed_sheet`): [reports on the desk](desk-sheet.md#a-closed-matter).
- Marks of change, changes of direction, concerns and results, and evidence, which the server does not have yet.

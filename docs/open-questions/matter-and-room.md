---
title: How a matter maps to a kaoiro room
description: Decide whether a matter is a room, and what has to be stored beside it.
status: open
urgency: high
blocks: [spec-0]
opened: 2026-12-26
decided: null
---

## Background

A kaoiro room has an id, a name and members, and limits which agents can
message each other (kaoiro `docs/reference/inter-agent/rooms.md`). That is close
to a matter. Two rules of rooms matter here:

- An agent is in exactly one room.
- Moving an agent closes its conversations with agents of the old room.

The lobby, where agents without another room are, is close to the waiting room.

Reading the kaoiro documents on 2026-12-26 added three facts:

- The server stores only the id, the name and the members of a room.
- Deleting a room returns its members to the lobby. Nothing of the room remains.
- The display history belongs to an agent and is rebuilt from the transcript of
  its session. It does not record the room in which something was said.

## Options

- One matter is one room. An agent works on one matter at a time.
- A matter is a separate object that refers to agents in any room.
- A matter is a separate object that holds exactly one room while it is active.
  An agent still works on one matter at a time.

## Direction (2026-12-26)

The operator keeps fixed teams and mostly works without boundaries. So the room
is the lasting part and the matter is a period of its work: a matter is its own
record, a room has at most one open matter, and closing a matter does not touch
the room. This is the third option, seen from the room.

Work across teams is planned in kaoiro
[issue 537](https://github.com/sakuraiyuta/kaoiro/issues/537), section
"Representatives": each room has a representative, representatives can talk to each
other, and a representative of the lobby reaches all of them. It is decided there
and not built. Until then each team has its own agents.

What it covers:

| Case | Covered |
|------|---------|
| A lead with several matters | Yes. The lead of the lobby directs the leads of the rooms |
| Asking a reviewer of another team | In part. The request goes through the two representatives. Where reviewers sit is still open there |

In the client, the list of desks is the place of the lobby's lead, and the waiting
room is the lobby.

## Impact

With the first option a finished matter disappears with its room, and its goal,
decisions and record have no place of their own. With the third option they stay
with the matter, and the room can be deleted when the matter ends. In both, an
agent that leads several matters is not possible.

## Points to decide

- What is shown after an agent moves: its earlier exchanges have to stay with
  the matter in which they were made.
- How a message from the operator is marked as belonging to the matter or not.
- Agents who help at several matters, such as reviewers and advisers. An agent is
  in one room and cannot message across rooms, so such an agent cannot reach a
  second matter today.
- A lead with several goals at the same time.
- The record of a matter has to hold its own copy of the exchanges. A session
  reset removes the source they are rebuilt from today.
- An agent has one session. A conversation that is not about the matter still
  uses the same context and can interrupt the work.

## Inputs needed

The server feature in the kaoiro repository
([issue 2012](https://github.com/sakuraiyuta/kaoiro/issues/2012)). It is filed and
not being worked on; see the [roadmap](../plans/roadmap.md#work-in-the-kaoiro-repository).

## Interim policy

None.

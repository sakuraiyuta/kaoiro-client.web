---
title: First release
description: What the first release contains with the kaoiro server as it is, what stands in for missing server features, and the units it is built in.
status: draft
last_updated: 2026-12-27
related_adrs: [2, 5, 6, 7]
---

# First release

The operator asked on 2026-12-27 to implement as much as the current kaoiro server
allows. The [desk](desk.md) stays the target; this document says which part of it is
built now.

## What stands in for missing features

| Desk | Needs from the server | First release |
|------|----------------------|---------------|
| Team, desk | — | A room. The lobby is the waiting room |
| Matter | Exists | Open, edit, close, read closed ones |
| Lead | No such role | Chosen by the operator per room and kept in the browser. Without one, the input asks for an addressee |
| Where it stands | Typed report | Title and goal of the matter, and the status line of the lead, marked as the agent's own words with its time |
| Course, concerns, results, changes of direction | Typed report | Not shown. The status lines of the other agents are listed as "what each one says it does" |
| Stopped for the operator | Exists | Open tool permissions, waiting questions, permission recovery, marks raised by agents, and errors |
| Waiting question | Exists as the question dialog | A question card with the fields the dialog has |
| Non-waiting question, revision, asking back | Missing | Not built. "Write to the agent" is next to the card |
| Decisions, delegation, record of a matter | Missing | Not built |
| Conversation with one agent | Exists | Built |
| Copying a team | Missing | Not built. A room can be created and agents moved |

The client never presents a stand-in as the real thing: a status line is not called
a report, and a missing part is not drawn empty.

## Not in the first release

Attachments, launching and restoring agents, permission settings (except answering
a request), deleting agents, notifications, A2UI cards, user and server
settings. The bundled dashboard has them, and the client links to it.

## Units

Each unit lands on its own and leaves a working client.

| Unit | Content |
|------|---------|
| A. Base | Toolchain, checks, login, connection, state, requests, a plain list of rooms and agents |
| B. Desk | List of desks, seats with persona, status lines, conversation, instruction, interrupt |
| C. Waiting for you | Question card, tool permission, marks, errors, and one list over all desks |
| D. Team | Matters, rooms, moving agents, choosing the lead; model, effort and session reset of an agent |

## Conditions for all units

- English and Japanese, chosen by the browser and changeable.
- Usable from 360 pixels of width, with the keyboard alone, with reduced motion, and
  with a contrast of 4.5 for text.
- A draft of a message or an answer survives a lost connection and a change of the
  selected agent. It is not kept after the page is closed.
- An action that ends work or loses content asks first and says what is lost: session
  reset, closing a matter, deleting a room, moving an agent with open conversations.
- 40 agents and 200 transcript entries for each of them stay usable on a phone.

---
title: Desk
description: The main screen for one matter, the list of desks, and how the operator talks to a single agent.
status: draft
last_updated: 2026-12-26
related_adrs: [4, 5]
---

# Desk

The desk is the main screen for one matter
([ADR-0005](../adr/0005-matter-desk-as-main-screen.md)). This draft follows a
mock-up that the operator accepted as the base. Sections marked "proposal" are
not decided.

## List of desks

The first screen lists all desks. A desk where an agent is stopped on a question
comes first, then desks with open questions, then desks with changes.

## Parts of a desk

| Part | Content |
|------|---------|
| Far side | The agents of the matter, their current activity, and who needs an answer. One agent is the lead |
| State sheet | Where the matter stands, the steps to the goal, changes of direction with the reason, concerns, and results |
| Open questions | [Question cards](question-card.md) of this matter |
| Decisions | What the operator decided |
| Delegated decisions | Kinds of decisions the operator left to the agents, with a way to take them back |
| Record | The exchanges of the matter, folded by default |

- Changes since the operator's last look are marked until the operator says
  they were seen.
- Each part of the state sheet names its author and time, and links to the
  exchanges it is based on.
- The operator can point at a place on the state sheet or in a result, write a
  comment there, and hand over several comments at once.

## Talking to a single agent (proposal)

- The input on the desk goes to the lead.
- Selecting any agent opens a direct conversation with that agent. The lead does
  not relay it.
- For an agent at a desk the operator says whether the message is about the
  matter. If it is, it is added to the record of the desk, and the lead is told
  unless the operator turns that off. If not, it stays out of the record.
- Agents without a desk are listed in a waiting room. A conversation there can
  be turned into a new matter, with the conversation as its first record.

## Not decided

- The length limit of the state sheet and the layout for many agents.
- How a kind of decision is delegated, and how far the delegation reaches.
- Where the per-agent functions of the bundled dashboard go (model, effort,
  interrupt, session, full log).

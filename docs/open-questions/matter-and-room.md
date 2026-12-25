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

## Options

- One matter is one room. An agent works on one matter at a time.
- A matter is a separate object that refers to agents in any room.

## Impact

With the first option the goal, state sheet, questions, decisions and
delegations are stored per room. An agent that leads several matters is not
possible.

## Points to decide

- What is shown after an agent moves: its earlier exchanges have to stay with
  the matter in which they were made.
- How a message from the operator is marked as belonging to the matter or not.
- An agent has one session. A conversation that is not about the matter still
  uses the same context and can interrupt the work.

## Inputs needed

A check of the first option in the kaoiro repository. The proposal is to start
with it.

## Interim policy

None.

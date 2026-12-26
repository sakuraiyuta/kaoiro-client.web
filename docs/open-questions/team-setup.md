---
title: How to start a whole team in one step
description: Decide how the operator creates a room and launches its agents from a saved composition.
status: open
urgency: medium
blocks: []
opened: 2026-12-26
decided: null
---

## Background

The operator wants to set up a room and launch and assign its agents with little
effort. Today a room is created by hand and each agent is launched on its own. A
launch can already name the room, and it carries persona, engine, model, effort,
directory and permissions (kaoiro `docs/reference/protocol/runner-control.md`).

## Options

- **Copy a team**: take the composition of an existing room and start the same one
  under a new name. No editor and no saved template are needed.
- **Saved templates**: name a composition, edit it, and start it.
- Both, with "save this team as a template" as the way to make one.

## Mock-up (2026-12-26)

- The dialog lists the agents with engine and effort. Each can be left out. The
  conversations and the matter are not copied.
- Each agent shows its own result. When some fail, the operator can try those
  again or open the desk with the others.

## Impact

Copying can be built in the client from the existing requests. Saved templates
need a place on the server if they are to be the same on every device. Launching
several agents at once needs a clear result when only some of them start.

## Inputs needed

The operator decided on 2026-12-26 to start with copying a team. Open: what is
shown when only some of the agents start, and whether saved templates follow.

## Interim policy

None.

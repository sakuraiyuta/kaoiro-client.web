---
title: Copying a team
description: Starting a new team with the same composition as one that exists.
status: draft
last_updated: 2026-12-27
related_adrs: [5]
related_specs: [starting-agents, connection, desk]
---

# Copying a team

A new piece of work often needs the same kind of team at a new desk. Today that is a new desk
and one start for each agent, with the same choices typed again. The operator decided on
2026-12-26 to begin with copying a team
([open question](../open-questions/team-setup.md)).

One dialog makes the new desk and starts the agents that are chosen in it. It uses the
requests of [starting agents](starting-agents.md) and nothing new on the server. Only
operators see it.

## Not included

- Saved compositions. A desk that exists is the template.
- Conversations, sessions, the matter and the choice of the lead. The new agents know nothing
  of the old ones.
- Restoring several agents at once. Each is one press at its desk.
- Taking back what was started. An agent can be ended one by one, a desk can be deleted once
  it is empty.

## What is known about an agent

Measured on 2026-12-27 with a real server and runner at kaoiro
`c62a6f8d31691d9213b64bcf9fd66f54433ca7db`:

| Value | Known from |
|-------|------------|
| Host, persona | Always |
| Engine | `ext.engine`, while connected |
| Model, effort | `ext.effective.model` and `ext.effective.effort` with the source `launch`: somebody chose them. With another source, or while a fallback runs, the default or the choice is meant and not what runs |
| Directory | `ext.cwd`, while connected. Claude Code reports it from its first turn on, and it is where the agent **is now**, which can differ from where it was started |
| Claude Code: mode | `ext.permission_mode`, also before the first turn |
| Codex: sandbox, network | `ext.permission_control.requested`, also before the first turn |
| Other engines: sandbox, network, asking | `ext.permission_control.requested`, else `ext.permission` and `ext.effective.network_access`, once reported |
| Anything of an agent that is not connected | Nothing but the host and the persona |

These are the values of **now**. A mode that was changed after the start is copied as it is.

## The dialog

"Start a team like this" is at every desk with an agent, not in the waiting room. The dialog
has:

- **The name of the new desk**, empty at first and needed.
- **One row for each agent of the desk**, with its face, its name, its engine and a line with
  everything that would be sent: model, effort, directory, permission. A row can be left out.
  At first those that are connected are taken, the others are left out.
- **"Change" in a row** opens the fields of a start as described in
  [starting agents](starting-agents.md#start-an-agent), without the desk and the first message.

Rules:

- A row is filled with what the table above knows **and the host offers now**. Nothing is
  guessed: what is not known, or not offered, is empty and says so. A value that was not
  chosen at the start, such as a model that is the default, stays "Default of the engine".
- **A permission that is not known stays empty.** It does not get the first value that a new
  start would get, since the person expects the one of the other agent.
- The name of a row is the name of the agent, if that is not only the name of its persona.
- "Start" is possible when the desk has a name and every row that is taken is complete. A row
  that is not says what is missing.
- A permission without limits (`bypassPermissions`, `danger-full-access`, or one that is not
  chosen here) carries its warning in the row, also when nobody opened its fields.
- While the dialog is open, a new list of the hosts empties what is no longer offered, in the
  same way as for one start. **What the agents report meanwhile changes nothing in it**, so
  that what is sent is what was read. An agent that joins or leaves the desk meanwhile is not
  added or removed.

## What happens at the start

1. The desk is made. If that is refused, the reason is shown and nothing else happens. If there
   is no reply, nothing else is sent; the page says that the desk may exist and that no agent
   was started.
2. Each row that is taken is asked for, one after the other, at the desk that the reply named.
   The next one is sent when the one before has its answer.

- **Every row shows its own result** in the dialog: waiting, asked, refused with the reason and
  whether an entry may be left, or not known. One failure does not stop the others.
- **If there is no reply, the rest is not sent.** The connection is made again then, and those
  rows say that they were not asked for. So do they if the connection ends or the role is
  taken away.
- Rows that were refused or not asked for can be changed and asked for again, at the same new
  desk. A row that was asked for or whose result is not known cannot be sent again from here.
- The dialog cannot be closed while a request waits. Afterwards it can be at any time; what
  was not started by then is dropped, and the dialog says so before it closes.
- "Open the desk" is there from the moment it exists.
- What becomes of each agent after it was asked for is told by the same notes as for one start.

If the desk is deleted while rows are left, the server refuses them with `unknown_room`. That
is shown like any refusal; no second desk is made.

## Checked

- With a stand-in server: each of the outcomes above for the desk and for the first, a middle
  and the last row; that nothing is sent twice; that a row with an unknown permission cannot be
  sent; 360 px and a finger.
- With a real server and runner before it lands: a team of a Claude Code agent with a changed
  mode, a Codex agent that never worked with a chosen network, and one that is not connected.
  The new agents report the permission of the old ones.

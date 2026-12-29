---
title: Copying a team
description: Starting a new team with the same composition as one that exists.
status: accepted
last_updated: 2026-12-29
related_adrs: [5]
related_specs: [starting-agents, connection, desk]
---

# Copying a team

A new piece of work often needs the same kind of team at a new desk. A copy takes over the
choices of a team that exists, so that they need not be typed again for each agent. Other ways to
set up a team are an [open question](../open-questions/team-setup.md).

One dialog makes the new desk and starts the agents that are chosen in it. It fills in what
the client can know, asks for the rest, and shows everything that will be sent before anything
is sent. It uses the requests of [starting agents](starting-agents.md) and nothing new on the
server. Only operators see it.

**The copy is of values that were asked for or reported, and promises nothing about what is in
force.** Nothing on the page says that a new agent may do the same as the old one. What it may
do is told by its own report, as for every start.

## Not included

- Saved compositions. A desk that exists is the template.
- Conversations, sessions, the matter and the choice of the lead. The new agents know nothing
  of the old ones.
- Restoring several agents at once. Each is one press at its desk.
- Taking back what was started. An agent can be ended one by one, a desk can be deleted once
  it is empty.
- An empty desk. That is made as before.

## What a row is filled with

A row is filled once, when the dialog opens. It says at the top that these are the values as
they were known at that time. **What the agents report later changes nothing in it**, so that
what is sent is what was read.

"Open" below means: the field is empty, says so, and the person has to choose before anything
can be sent. Every value but the model and the effort also has to be one that the chosen host
offers now; else it is open. A model or an effort that is not listed is not open: it stays in
sight and cannot be sent, see "The models" below.

| Field | Filled with | Otherwise |
|-------|-------------|-----------|
| Host | The one in the id of the agent, if it is connected | Open |
| Persona | That of the agent | Open |
| Name | The name of the agent, if it is not only that of its persona | Empty |
| Directory | The one that is **saved for restoring** it, see below. Where the agent is now (`ext.cwd`) is not used | Open |
| Engine | `ext.engine` | Open |
| Model | `ext.effective.model` with source `launch` or `config` | "Default of the engine" |
| Effort | `ext.effective.effort` with source `launch` or `config`, if the model is copied as well | "Default of the engine" |
| First message | Never | Empty |

**The saved directory.** It normally is the one the agent was started in; for an agent whose
start did not record one it is the first that it reported. The row calls it "saved directory"
and nothing more. When the dialog opens, `get_restore_cwd` is asked for each agent, connected or
not, if this connection says that the server can (`restore_cwd: "v1"`). The field is open, and
says that it is being asked for, until the reply is there. It stays open after an empty reply, a
refusal, no reply, or a path that the host does not offer.

A reply fills the field only if the dialog is still the same one, on the same connection, and
the person has neither chosen a directory nor changed the host in this row. After a new
connection it is not asked for again; what was filled stays.

The agent has to be connected for the engine, the model, the effort and the permission. For
the others the page says that only the host, the persona, the name and the directory are known.

**The models.** For the copy, the sources in the table count as choices for this agent,
whether set at its start or later. Each field has its own source. A source of `default` or
`env`, a missing source, or any other source leaves that field at the engine default.
An engine that reports no `ext.effective` (currently Muse) leaves both at engine defaults.
An effort the engine adjusts after a model switch also counts if reported as `config`.
While the engine runs a fallback, the row uses the choice in `ext.effective` under the same
rules. For a known value left out, the note names the value from `ext.effective`, or from
`ext.model` or `ext.effort` if absent there. The same words apply to either field and reason.

| English | Japanese |
|---------|----------|
| (Model / Effort): this agent has “X”. It is not copied. | (モデル / 推論レベル): 現在は「X」です。コピーには引き継ぎません。 |

The model and the effort that the table gives are kept, whatever the host lists at
that time. From then on [the rules of a start](starting-agents.md#the-models-of-an-engine) apply
to them. *Sendable* below means what it means there: the default of the engine, or a value that
is listed now. A row whose model or effort is not sendable says so without being opened, and
nothing can be sent for it until a list has the value or the person chooses another one.

The hosts are asked as for a start, once for all rows with the same host and engine, as long as
one of them can still be changed. For an engine that is asked, a row that is not sendable and can
still be changed also has the button and what is known about reading, without being opened.

**Another host opens everything below it**, also if there is only one directory or engine there
and if something was started there before from this browser. Another engine opens its permission.

### Permission of a row

| Engine | Filled with | Open if |
|--------|-------------|---------|
| Claude Code | `ext.permission_mode`: the mode that it reports, which may have been changed after the start | It reports none |
| Any other, with a `permission_control` | Its `requested` values: what is recorded for its next work. That it was applied is not said | Its status is `failed` or `unknown`. The row says which: that applying it failed, or that it is not confirmed whether it was applied |
| Any other, without one | Sandbox, approval and network of the same report (`ext.permission`, `ext.effective.network_access`) | Whatever of them it does not report |

- **A permission never gets the first value of a new start here**, neither at first nor when
  "Change" is opened, nor when the host or the engine of the row is changed. It is open until
  it is known or chosen. Changing the sandbox to the middle level leaves the network open as
  well: it has three states here, used, not used, and open.
- Only an axis that the host lets the operator choose can be open. If it is fixed or not known
  there, nothing is sent for it and it does not hold up the start. The row shows the words and
  the warning of a [start](starting-agents.md#permission), and, if there is a value for it, that
  this value is not asked for: as one that the agent was asked to have, or as one that it has.
- The words of a row say which it is: "as asked for" or "as reported".
- A Claude Code agent does not report at once that its mode was changed while it was idle, but
  with the next report of its state
  ([kaoiro issue 2076](https://github.com/sakuraiyuta/kaoiro/issues/2076)). The row has the mode
  that was reported last when the dialog was opened, and that is what is asked for.

## The dialog

"Start a team like this" is at every desk with an agent, not in the waiting room. The dialog
has the name of the new desk, empty at first and needed, and one row for each agent that the
list of the desks has there. The names of those that are not connected arrive after that list,
or not at all if theirs is cut. A row of which only the id is known shows the id, says that the
name and the persona are not known yet, and is left out at first. Focus starts in the desk name.
The [mark beside the timestamp](standing-explanations.md#inventory) explains the copied settings.

- **A row shows everything that would be sent** without opening it: persona, name, host,
  directory, engine, model, effort, permission. What is open is named there. "Change" opens
  the fields of a start, without the desk and the first message.
- **A row can be left out.** At first those that are known to be connected are taken. An agent
  that is not connected, or of which that is not known, is left out.
- If the server cut its list of agents or of desks, the page says that there may be more agents
  at this desk than these.
- An agent that joins or leaves the desk while the dialog is open is not added or removed.
- "Start" is possible when the connection is live, the desk has a name, at least one row is
  taken, and in every taken row nothing is open and the model and the effort are sendable.
- `bypassPermissions`, `danger-full-access` and a sandbox that is not chosen here carry their
  warning in the row.
- A new list of the hosts opens what is no longer offered, in the same way as for one start. The
  model and the effort stay and follow the rules of [the models](#what-a-row-is-filled-with). The
  row says so if it is not known whether its host is connected.

## What happens at the start

One attempt makes one desk and asks for each row at most once at a time. From the first request
on, the name of the desk and the choice of the rows cannot be changed. After a desk that was
refused they can. The fields of a row can be changed as long as it can still be asked for. **A
row that was asked for shows what was sent**, whatever the hosts offer afterwards. Only one that
was refused takes in their lists again.

### The desk

| Known | Then |
|-------|------|
| Waiting | "Start" cannot be pressed again, nor by the enter key |
| The reply with an id | The rows are asked for, at the desk with this id. "Open the desk" is offered as soon as the list of the server has it |
| Refused with `forbidden`, `invalid_room_name` or, by this client, `not_connected`: nothing was written | The reason. No row is asked for. The person can press "Start" again |
| No reply, a reply without an id, or any other refusal, among them `room_change_unconfirmed` and `rooms_unavailable`: the server may have written the desk before it failed | The page says that the desk may exist, and that no agent was started. It offers neither to try again nor a desk of that name from the list: a name does not tell who made it |

### The rows

They are asked for one after the other. The next one is sent when the one before has its
answer. The sequence belongs to the connection on which "Start" was pressed. **Before each row
all of this is looked at again**: that connection is live, the person is an operator, the desk
was not deleted, and every value of the row is still offered.

| What is found | Then |
|---------------|------|
| All is so | The row counts as asked for, before its request is sent, and is never sent by itself again |
| A value is not offered, or the model or the effort is not sendable | This row is not sent. It says which. The others go on. Models that are being read are not waited for, and their arrival sends nothing |
| The connection, the role or the desk is gone | Nothing more is sent, also if the connection is back already |

| Result of a row | Said | Can it be asked for again |
|-----------------|------|---------------------------|
| Passed on: `ok` with the id of an agent | "Asked the host to start it", and the note of a [start](starting-agents.md#after-a-start) from there on | No. What the host reports later, and what is offered then, is in the note |
| Refused | The reason, and the words of a start about an entry that may have been left | Yes, by a press on this row. If an entry may be left, it says that there can be two then. The others go on, unless the reason is `forbidden` or `unknown_room` |
| No reply, `ok` without the id of an agent (an empty one is none), or the connection ended before the answer | It is not known whether it was started, as in its note. Nothing more is sent | No |
| Not asked for | That it was not, and why | Yes, by a press, if all of the above is so |

- An answer that arrived before the connection ended stays what it was.
- **Nothing goes on by itself after a stop.** Each press on a row is a request of its own, for
  this row only and on the connection that is live then. It goes to the same desk, which has to
  be in the list of the server, and everything is looked at again first.
- **A desk that was deleted ends the attempt.** It counts as deleted if a list of the desks had
  it and a later full one does not, if the first full list of a new connection does not have it,
  or if a row was refused with `unknown_room`. The first holds also if both lists came before
  the reply with the id of the desk. Whichever it was, no list that comes afterwards undoes it,
  and the last holds also while the page still has an older list with the desk. No row can be
  sent any more, not by a press either, and "Open the desk" goes. A cut list does not say that a
  desk is gone. No second desk is made, and no other is taken instead.
- What was asked for before the deletion keeps its own result. The server moves the agents that
  are at a desk when it is deleted to the waiting room; one that was moved elsewhere before stays
  there. Where each is, is told by its note and the list of the server, not by this dialog.
- If the role is taken away, the dialog closes: nothing of it may be seen any more.
- The dialog cannot be closed while the request for the desk or for a row waits. Reading the
  models does not hold it open, and a result that comes after it was closed changes nothing.
  Otherwise it can be closed at any time. If there are rows that can still be asked for, it says
  first that they are dropped. "Open the desk" closes it in the same way, and leads there if the
  list still has the desk then.

## Checked

- With a stand-in server:
  - the tables above, for the first, a middle and the last row;
  - a permission that is open in each way of the table, and that opening "Change" or changing
    the host, the engine or the sandbox gives it no value;
  - a `requested` that waits, one that failed, and a network that is reported as not used and
    one that is not reported;
  - an agent that moved to another directory; a saved directory that arrives after the person
    chose one, after the host was changed, and after a new connection;
  - `room_change_unconfirmed`, `rooms_unavailable`, the list of desks before the reply, and a
    desk that is made and deleted before it;
  - a row that was sent, and a list of hosts without its directory after that;
  - an agent whose name arrives after the hosts;
  - an agent with a chosen model and effort at a host that lists only a stand-in: before and after
    the real list, after a failure, and after the person chose another model; one with an engine
    that is not asked, without the button; and two rows with the same host and engine, for which
    one request is sent;
  - a row with the default and one with a model that is not listed: nothing can be started with
    both, and the first one can once the other is left out;
  - closing the dialog while only the models are being read;
  - a model that is no longer listed when its row comes up, the real list after that, and a new
    connection after some rows were sent;
  - a reply that is followed by a new connection, a lost role, a deleted desk or a new list of
    hosts before the next row; `ok` without an id; `unknown_room` and an older list with the desk
    after it;
  - that nothing is sent twice, and that no row is sent with something open;
  - 360 px and a finger.
- With a real server and runner before it lands: a team of a Claude Code agent whose mode was
  changed while it ran, a Codex agent that never worked with a chosen network, one whose sandbox
  was changed while it ran, and one that is not connected. What the runner is asked for is what
  the rows showed.

For the copy of model and effort choices, check before landing:

- With a stand-in server: `launch` and `config` for each field, including mixed sources;
  `default`, `env`, a missing or unknown source; the choices in `ext.effective` when
  `ext.model_source` is `fallback`; and the same note for omitted values, including an
  effort chosen on its own, which stays at the engine default in the copy.
- With a real server and runner at v2026.12.28.1: start Claude Code and Codex with a chosen
  model and effort. Copy that desk and check that the runner starts the new agents with
  those same choices. Switch choices in the original agents and copy again to check that
  the runner receives the updated values.

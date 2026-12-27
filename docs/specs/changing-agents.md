---
title: Changing agents
description: Permission, name and deletion of one agent from its desk.
status: draft
last_updated: 2026-12-27
related_adrs: [5]
related_specs: [starting-agents, connection, desk, first-release]
---

# Changing agents

An agent that runs sometimes needs another permission or another name, and one that is not
needed any more should go from its desk. Today that is done in the bundled dashboard. This
brings the three to the desk, for one agent at a time, with the requests the server has.

The contracts are in the kaoiro repository at `c62a6f8d31691d9213b64bcf9fd66f54433ca7db`:
[permission changes](https://github.com/sakuraiyuta/kaoiro/blob/c62a6f8d31691d9213b64bcf9fd66f54433ca7db/docs/reference/protocol/permission-requests.md#permission-changes-at-an-execution-boundary),
[permission state](https://github.com/sakuraiyuta/kaoiro/blob/c62a6f8d31691d9213b64bcf9fd66f54433ca7db/docs/reference/protocol/permission-state.md)
and [channels](https://github.com/sakuraiyuta/kaoiro/blob/c62a6f8d31691d9213b64bcf9fd66f54433ca7db/docs/reference/protocol/channels.md).
Only operators see any of this.

## Not included

- Changing the permission of an agent that is not connected. The server can keep a mode for
  the next launch of some of them; restoring first is one press more and shows what is true.
- Several agents at once.
- Revoking the token of a connected agent, and the policy of deliveries.
- Deleting what an agent left on its host. The server cannot do that.

## Permission

The settings of the conversation get a section for it, while the agent is connected.

**What can be changed**

| Agent | Field | Condition |
|-------|-------|-----------|
| Has one mode | One of the six modes | `supports_permission_mode_switch` is `true`, and nothing it reports names another enforcement than `mode` |
| Has a sandbox | The sandbox; the network for the middle level | `supports_permission_switch` is `true`. If `permission_switch_axes` is there, only the axes with a well-formed limit in it |
| Has an approval of its own | The approval | Only with a well-formed limit in `permission_switch_axes`; with `values`, only those |

- A value above the limit is in the list, cannot be chosen, and says that the host does not
  allow it. The network can always be switched off.
- What has no field is named with its value and that it is fixed, or that it is not known. An
  agent without any field says that its permission cannot be changed here.
- Nothing is chosen at first. The fields show what is asked for already, and "Apply" sends only
  what the person changed. The server puts that together with the rest.
- `bypassPermissions` and `danger-full-access` carry the same warning in words as in the dialog
  of a [start](starting-agents.md#permission).

**What is said about it**

What was asked for and what the agent reports are two lines and never one:

| Known | Said |
|-------|------|
| The reply | "Asked for it." Not that it is in force |
| `permission_control` is `pending` | It applies from its next turn on |
| `applying` | It is being applied; what is in force is not known |
| `applied`, for the revision that was asked for last | It is in force, as the agent reports it |
| `failed` | It is not in force, with the reason. What the agent reports instead, if it does |
| `unknown` | It is not known what is in force, with the reason |
| A mode | What the agent reports now. As long as that is another than was asked for, both |
| Refused | The reason. The fields stay as they were typed |
| No reply | It is not known whether the server took it. What the agent reports next says it |

- What the agent said before is shown only as "before", never as what applies now.
- Somebody else can ask for another one meanwhile. The server counts these with a revision;
  a state with a higher one is what counts, and the note says that it was asked for again.

**An agent that cannot go on.** The list of those waiting has a row for an agent that is
blocked until its permission is chosen again. It leads to this section, which then offers
"Apply the same again" as well: it sends the values that are asked for already, as a new
request. The message that was cancelled by the block is not sent again; the page says so. The
row ends when the server ends it.

## Name

- "Rename" is next to the name in the conversation, for connected agents and others that are
  listed. The field starts with the name it has now.
- A name has at least one visible character, at most 64 characters as a person counts them and
  256 bytes, and no control characters. The field says what is wrong before anything is sent.
- The reply says that the server has the name. It is then the name on this page, also while the
  agent still reports the one before. The agent itself learns it when it is connected.
- Without a reply the field keeps what was typed and the page says that the server may have
  taken it.
- Two agents may have one name; the page says so and does not forbid it, since the id tells them
  apart.

## Delete

- "Delete" is next to "Restore", only for an agent that is not connected, and in the note of a
  start that failed. The links to the bundled dashboard for it go.
- The confirmation names the agent and its id, and says: the server forgets it with its
  conversation; it cannot be restored; its files and what its engine kept stay on the host; a
  process that still runs there without a connection cannot come back.
- It is open for this agent in this state. If the agent connects, is renamed, is known to have
  moved, or is deleted meanwhile, it closes with a word about it. A new connection alone does not
  close it, and neither does a list that has not arrived.
- `ok` or `agent_deleted` means it is gone, from its desk, from the lists and from the choice of
  the lead, and [nothing brings it back](starting-agents.md#in-every-case) on that connection.
  A person whose page shows it is led to the desk. What it said to another agent stays in the
  conversation of that one.
- `not_disconnected`: it was connected when the server looked, so it is still listed. The page says
  that it was not deleted, and nothing about its connection: the server may have cut it already.
- **No reply, or another refusal, says nothing about what was deleted.** The page says that parts
  may be gone, and does not offer it again before a new connection told what is still listed.

## In every case

- A request is sent once. While one waits for its reply, no other of this kind is possible for
  this agent in this page.
- What waits when the connection ends is not known, not refused.
- **A request needs only what it is about.** What is not known yet, as at the beginning of a new
  connection, takes away nothing that was typed or chosen and closes nothing. It only keeps the
  request from being sent, and the page says what it waits for:

  | Request | Has to be known |
  |---------|-----------------|
  | A permission | The agent is connected, and reports that this can be changed and up to which limit |
  | A name | The agent is there, connected or not |
  | A deletion | The agent is there and not connected |

  Neither its desk nor its host is needed for any of them.
- If an agent loses its connection while a permission was asked for, the note says so and that
  it is not known what applies when it comes back. What was chosen and not sent yet is gone with
  the section.
- **A deletion is the last word**, also for the notes: that of a permission or a name says that
  the agent was deleted, and nothing else any more.
- The notes follow [starting agents](starting-agents.md#what-is-known-after-a-request): the
  person can close them, they end with the login. That of a permission ends once what was asked
  for last is in force, that of a name once the server has the name.

## Measured before the implementation

On a server and a runner made for this:

1. A mode that the start did not allow (`bypassPermissions`): what the reply is and what the
   agent reports.
2. Codex before its first turn, between two turns and during one: the states that arrive and
   their order.
3. A rename of a connected agent and of another one: the reply, the directory, and what the
   agent reports before and after it learned the name.
4. A deletion, also while the process still runs without a connection: the reply, the events,
   and the lists of the next connection.

## Checked

With a stand-in server each row of the tables above, the order of reply and report both ways,
a second request by somebody else, 360 px and a finger. With the real ones the four cases above.

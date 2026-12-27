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
- Applying the same permission again for an agent that is blocked. The mark for it does not say
  which values these are. The list of those waiting keeps its link to the bundled dashboard. If
  the section below can be used, another choice there ends the block as well.
- Several agents at once.
- Revoking the token of a connected agent, and the policy of deliveries.
- Deleting what an agent left on its host. The server cannot do that.

## Permission

The settings of the conversation get a section for it, while the agent is connected.

### What can be changed

An agent has either a mode or the two axes, by what it says itself.

| Field | Is there if |
|-------|-------------|
| One of the six modes | `supports_permission_mode_switch` is `true`, and nothing it reports names another enforcement than `mode` |
| The sandbox; the network for the middle level | `supports_permission_switch` is `true`. If `permission_switch_axes` is there: each with a well-formed limit in it |
| The approval | `supports_permission_switch` is `true`, and it has a well-formed limit in `permission_switch_axes`. With `values`, only those |

- A value above the limit is in the list, cannot be chosen, and says that the host does not
  allow it. The network can be switched off whatever its limit is, except for Grok: it does not
  take the middle level without the network, so that is not offered, with the reason. Any other
  pair that an agent does not take is told by its report, as `failed`.
- What has no field is named with its value and that it is fixed, or that it is not known. An
  agent without any field says that its permission cannot be changed here.
- Nothing is chosen at first. The fields show the last choice on the server, or for a mode what
  is reported, or that it is not known. "Apply" sends only what the person changed. The server
  puts that together with the rest.
- `bypassPermissions` and `danger-full-access` carry the same warning in words as in the dialog
  of a [start](starting-agents.md#permission). Next to `bypassPermissions` it also says that the
  agent does not take it if its start did not allow it.
- The latest envelope of an agent may name no abilities, for example a rejection. What was
  chosen stays in sight then, and nothing can be sent until the agent names them again.

### What is said about the axes

Three things, each as what it is:

| Line | From | Says |
|------|------|------|
| Last choice | `permission_control` in the state of the agent: `requested`, `status`, `reason` | The values that are for its next work, whoever chose them, and: waits for its next work (`pending`), is being applied (`applying`), was applied (`applied`), failed, with the reason (`failed`), or not confirmed, with the reason (`unknown`) |
| What applies now | `effective` in the same state, which has its own values | These values, as the agent reports them. Without it: not known |
| The own request | Its reply | Taken; or refused, with the reason, and the fields stay as they were typed. No reply: as for the model and the effort |

- The first two can differ: a choice that waits stands beside what the work under way uses.
  "Waits for its next work" is not a promise that it will be applied then: another one may come
  first, or it may fail.
- `last_effective` is never shown as what applies now. `rolled_back_to` is shown as what the
  server falls back to, not as what applies.
- The reply changes nothing in the first two lines. It gives the own request its revision. As
  soon as the state has this revision, the line of the own request goes. If the state has a
  higher one, the line says that another choice was made after it, not by whom.
- **The last choice never goes back** on a connection: a state with a lower revision than one
  seen before, or with `pending` for a revision that was seen as anything else, does not
  replace it. What applies now is that of the newest state.

### What is said about a mode

- The page shows the mode that the agent reported last, and after "Apply" which one was asked
  for, with the reply. `ok` means that the server saved it and passed it on.
- **Nothing tells whether the agent took it**
  ([kaoiro issue 2076](https://github.com/sakuraiyuta/kaoiro/issues/2076)). A changed mode is
  in the next report of its state, which may come with its next work or for another reason. The
  page says that, and does not conclude from a report that the request was taken or refused:
  somebody else may have asked for the same, and a report may have been on its way before.
- What was asked for is shown as long as these settings are open.

## Name

- "Rename" is next to the name in the conversation. It can be sent if the server's directory has
  the agent, connected or not. An agent that is connected without having been started by a host
  may not be in it; the page says that it cannot be renamed. If the directory has not arrived or
  is cut, that is not known: what was typed stays, and it cannot be sent yet.
- A name has at least one visible character, at most 64 characters as a person counts them and
  256 bytes, and no control characters. The field says what is wrong before anything is sent.
  Blanks around it are cut off.
- **The reply says what was saved, and changes no name on the page.** The names come from the
  directory and from the reports of the agents, as before. So a late reply does not undo what
  somebody else wrote after it.
- Without a reply the field keeps what was typed and the page says that the server may have
  taken it, as for the name of a desk.
- Two agents may have one name; the page says so and does not forbid it, since the id tells them
  apart.

## Delete

- "Delete" is next to "Restore", only for an agent that is not connected, and in the note of a
  start that failed. The links to the bundled dashboard for it go.
- The confirmation names the agent and its id, and says what happens:
  - gone for good: its entry, its conversation here, what is needed to restore it, and its right
    to connect;
  - left: what it said to others, in their conversations; the record of its starts and sessions
    on the server; its files and what its engine kept on the host;
  - a process that still runs there goes on and cannot connect any more.
- It is open for this agent in this state. If the agent connects, is renamed, is known to have
  moved, or is deleted meanwhile, it closes with a word about it. A new connection alone does not
  close it, and neither does a list that has not arrived.
- What is known afterwards:

  | Known | Said | Offered again |
  |-------|------|---------------|
  | `ok` or `agent_deleted` | It was deleted | Never on this connection |
  | Not sent, `forbidden`, `invalid_agent_id`, `missing_agent_id` | Nothing was changed, with the reason | Yes |
  | `unknown_agent` | The server does not know it. Not that it was deleted | Only if a later connection lists it |
  | `not_disconnected` | It is connected, so it was not deleted. Its right to connect may be gone already | While the lists have it as not connected |
  | Any other refusal, or no reply | It is not known what was deleted. Parts may be gone | Only if a later connection lists it as not connected |

- **`ok` and `agent_deleted` are the last word**, whatever other reply or list comes before or
  after them: it is gone from its desk, from the lists and from the choice of the lead, and
  [nothing brings it back](starting-agents.md#in-every-case) on that connection. A person whose
  page shows it is led to the desk.

## In every case

- A request is sent once. While one waits for its reply, no other of this kind is possible for
  this agent in this page.
- What waits when the connection ends is not known, not refused. The note for that is the one
  that a change of the model has: it can be closed and ends with the login.
- **A request needs only what it is about.** What is not known yet, as at the beginning of a new
  connection, takes away nothing that was typed or chosen and closes nothing. It only keeps the
  request from being sent, and the page says what it waits for:

  | Request | Has to be known |
  |---------|-----------------|
  | A permission | The agent is connected, and says that this can be changed and up to which limit |
  | A name | The directory has the agent |
  | A deletion | The agent is there and not connected |

  Neither its desk nor its host is needed for any of them.
- If an agent loses its connection, the section of its permission goes, with what was chosen
  there and not sent.

## Measured

On a server and a runner made for this, at the commit above, with a stand-in for the model:

| What | Found |
|------|-------|
| A mode of an idle Claude Code agent | `ok`, and no report within 2.5 s, neither before its first turn nor after one. The reports of its next turn have the mode |
| `bypassPermissions` that the start did not allow, after a turn | `ok`, and no report within 3 s. The next ones have the mode before. Another value than the six: `invalid value: mode` |
| The sandbox of Codex before its first turn | `ok` with what is asked for and its revision, and at once a report with `pending`. `applying` and `applied` come with the turn |
| Twice between two turns | Only the last one is applied, with its revision |
| During a turn | The turn goes on with the one before |
| An approval of Codex, a sandbox of Claude Code, a mode of Codex | `unsupported_permission_switch`; nothing to change: `invalid_payload` |
| A rename of a connected agent, by one person | The reply, the directory and a report with the new name, all at once. Blanks around it are cut off; empty, 65 characters or a control character: `invalid_name` |
| A rename of one that is not connected | The reply and the directory |
| A deletion of a connected one, of one that is not, and once more | `not_disconnected`; `ok` and `agent_deleted`; `unknown_agent`. Neither the lists of the next connection nor a restore know it |
| A deletion while the process runs without a connection | `ok`. The process goes on and does not come back |

## Checked

- With a stand-in server:
  - each row of the tables above;
  - a state and a reply in both orders, a second request by somebody else before, between and
    after them, and a late `pending`;
  - abilities that go with a rejection and come back, and a directory that has not arrived;
  - a deletion with another reply, a list and a new connection after it;
  - 360 px and a finger.
- With a real server and runner before it lands: a mode, a sandbox, a name and a deletion, each
  from the page.
- The links to the bundled dashboard for a deletion are gone from
  [starting agents](starting-agents.md), and that spec names this one.

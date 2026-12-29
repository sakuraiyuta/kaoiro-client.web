---
title: Agent permissions
description: Changing what a connected agent may do.
status: accepted
last_updated: 2026-12-29
related_adrs: [5]
related_specs: [starting-agents, changing-agents, connection, first-release]
---

# Agent permissions

An agent that runs sometimes needs another permission. It is changed in the settings of its
conversation.

The contracts are in the kaoiro repository at `c62a6f8d31691d9213b64bcf9fd66f54433ca7db`:
[permission changes](https://github.com/sakuraiyuta/kaoiro/blob/c62a6f8d31691d9213b64bcf9fd66f54433ca7db/docs/reference/protocol/permission-requests.md#permission-changes-at-an-execution-boundary)
and [permission state](https://github.com/sakuraiyuta/kaoiro/blob/c62a6f8d31691d9213b64bcf9fd66f54433ca7db/docs/reference/protocol/permission-state.md).
Only operators see any of this.

**The page shows the last report about the agent, and concludes nothing from it.** It keeps no
history of its own, does not match a report to a request, never says that a request worked, and
does not say what the next work will use: no message tells that for sure. An accepted
[permission change](permission-recovery.md#reapplying) withholds reapplication while
the report is older than its accepted revision.

**It sends the fields that the person chose, and nothing else.** No report fills a field. What
has no field is not sent. The server puts such a part together with what it has stored, which
the page does not know. [Reapplying](permission-recovery.md#reapplying) is a separate
action that sends the reported requested values and leaves the ordinary fields as typed.

## Not included

- An agent that is not connected.
- Several agents at once.

## What can be changed

An agent has either a mode or the axes, by what it says itself.

| Field | Is there if |
|-------|-------------|
| One of the six modes | `supports_permission_mode_switch` is `true`, and nothing it reports names another enforcement than `mode` |
| The sandbox; the network for the middle level | `supports_permission_switch` is `true`. If `permission_switch_axes` is there: each with a well-formed limit in it |
| The approval | `supports_permission_switch` is `true`, and it has a well-formed limit in `permission_switch_axes`. With `values`, only those |

- A value above the limit is in the list, cannot be chosen, and says that the host does not
  allow it. The network can be switched off whatever its limit is.
- **Grok does not take the middle level without the network.** For it that cannot be chosen
  together, with the reason. Which pairs another agent does not take is not known here.
- What has no field is named, with the value in the last report if there is one, and that it
  cannot be changed here. If nothing can be changed, the page says so.
- **All fields are empty at first**, also for an agent that reports something. What it reported is
  next to them, and is not a choice.
- "Apply" is possible when every field that is shown is chosen. The network has a field only if
  it can be changed and the middle level is chosen here, since the other two decide it. At the
  middle level without that field the page says that it is not known whether the network can be
  used. If only the approval can be changed, only that is shown and sent.
- `bypassPermissions` and `danger-full-access` carry the same warning in words as in the dialog
  of a [start](starting-agents.md#permission). Next to `bypassPermissions` it also says that the
  agent does not take it if its start did not allow it.
- The latest envelope of an agent may name no abilities, for example a rejection. What was
  chosen stays in sight then. Sending needs named abilities, which a current
  [recovery row](permission-recovery.md#what-the-client-knows) may supply.
- If an agent loses its connection, it cannot take a change. A recovery row can still
  open the section and show the next step.

## What is said about the axes

The newest state of the agent, under the words "last reported". A state without a
`permission_control` has only "in force", from `permission` as it is shown today.

| Line | From `permission_control` | Says |
|------|---------------------------|------|
| Setting | `requested`, `status`, `reason` | The values, and one of: waits for its next work (`pending`), being applied (`applying`), applied (`applied`), failed, with the reason (`failed`), not confirmed, with the reason (`unknown`) |
| In force | `effective`, with its own values | These values. Without it: not known. Never `last_effective` |

- The two can differ: what waits stands beside what the work under way uses.
- With `enforcement: "advisory"` the values are no boundary: the line says next to them that
  the engine keeps to this by itself and no sandbox enforces it, as the facts of the agent do.
  For the setting that is in `constraints`, for what is in force in its own `permission`.
- `rolled_back_to` is not shown.
- The page adds: "This is the last report. It can be behind.", and where there is a field "Below
  you can ask for a change." It does not say who asked for the setting, whether it is the newest request, or
  what comes after a failure.

## What is said about a mode

- The mode that the agent reported last. From "Apply" on also which one was asked for here,
  whatever the reply is and also without one, as long as the line about the
  [own request](#what-is-said-about-the-own-request) would stay.
- **Nothing tells whether the agent took it**
  ([kaoiro issue 2076](https://github.com/sakuraiyuta/kaoiro/issues/2076)). The page says that
  next to the two.

## What is said about the own request

| Reply | Said |
|-------|------|
| `ok` | The server accepted it. Nothing about whether it was stored for good, passed on, or taken by the agent |
| Refused | The reason. The fields stay as they were typed |
| No reply, or `persistence_failed` | It is not known whether the server has it; for the second, that it may still store it. The note is the one that a change of the model has |

- After `ok`, and when the outcome is not known, the fields are empty again, unless the person
  changed one of them while the request waited: that is another choice, also if it came back to
  the same values, and all of them stay.
- This line changes none of the others, and stays until the next request or until the settings
  are closed. A reply that comes after that is not shown when they are opened again. The note
  about an outcome that is not known is on the page in any case.
- A request is sent once. While one waits for its reply, no other is possible for the permission
  of this agent in this page.
- It needs that the agent is connected and says that this can be changed, and up to which limit.
  Neither its desk nor its host is needed.
- After a [deletion](changing-agents.md#in-every-case) there is no note about it any more.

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

## Checked

- With a stand-in server:
  - each row of the tables above;
  - a request that waits beside a permission in force; `applied`, then `applying` and `applied`
    again with one revision; `applied`, then `pending` with the same one after the agent began
    anew while the page stayed connected; a refusal with and without a fallback; a lower revision
    after a higher one;
  - that nothing of these fills a field or changes what is sent, also while the person chooses;
  - the keys and the values that are sent: the network on and off at the middle level, neither
    at the other two nor where it cannot be changed, and an approval alone;
  - a state before and after the reply, and a request by somebody else between them;
  - a reply after the settings were closed; a choice that was changed and changed back while the
    request waited; the mode that was asked for, before a reply, refused and without one;
  - abilities that go with a rejection and come back;
  - for Grok: the network off at the middle level, chosen in either order;
  - 360 px and a finger.
- With a real server and runner before it lands: a mode and a sandbox, each from the page.
- [Connection](connection.md) names `persistence_failed` of this request among the replies
  after which something may have happened.

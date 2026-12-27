---
title: Agent permissions
description: Changing what a connected agent may do.
status: draft
last_updated: 2026-12-28
related_adrs: [5]
related_specs: [starting-agents, changing-agents, connection, first-release]
---

# Agent permissions

An agent that runs sometimes needs another permission. Today that is done in the bundled
dashboard. This brings it to the settings of its conversation.

The contracts are in the kaoiro repository at `c62a6f8d31691d9213b64bcf9fd66f54433ca7db`:
[permission changes](https://github.com/sakuraiyuta/kaoiro/blob/c62a6f8d31691d9213b64bcf9fd66f54433ca7db/docs/reference/protocol/permission-requests.md#permission-changes-at-an-execution-boundary)
and [permission state](https://github.com/sakuraiyuta/kaoiro/blob/c62a6f8d31691d9213b64bcf9fd66f54433ca7db/docs/reference/protocol/permission-state.md).
Only operators see any of this.

**The page shows the last message about the agent, and concludes nothing from it.** It keeps no
history of its own, does not match a report to a request, and never says that a request worked.
**What it sends depends on nothing that it shows**: a request has every value that the person
chose, and nothing is filled in from what the server or the agent said.

## Not included

- An agent that is not connected. The server can keep a mode for the next launch of some of
  them; restoring first is one press more and shows what is true.
- Applying the same permission again for an agent that is blocked. The mark for it does not say
  which values these are. The list of those waiting keeps its link to the bundled dashboard.
  Whether an agent is still blocked is told by that mark, not by anything here.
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
  together, with the reason. Any other pair that an agent does not take is told by its report,
  as `failed`.
- What has no field is named with its value and that it is fixed, or that it is not known. An
  agent without any field says that its permission cannot be changed here.
- **All fields are empty at first**, also for an agent that reports something. What it reported is
  next to them, and is not a choice.
- "Apply" is possible when every field that is there is chosen: the sandbox, the network if it is
  the middle level, and the approval if it has a field. All of them are sent, so it does not
  matter with what the server would have put a part of them together. For the other two levels
  the network follows from the level. At the middle level without a field for the network, the
  page says that it is not known whether the network can be used.
- `bypassPermissions` and `danger-full-access` carry the same warning in words as in the dialog
  of a [start](starting-agents.md#permission). Next to `bypassPermissions` it also says that the
  agent does not take it if its start did not allow it.
- The latest envelope of an agent may name no abilities, for example a rejection. What was
  chosen stays in sight then, and nothing can be sent until the agent names them again.
- If an agent loses its connection, the section goes, with what was chosen there and not sent.

## What is said about the axes

The last message about the agent that has a `permission_control`, under the words "last reported":

| Line | From | Says |
|------|------|------|
| Request | `requested`, `status`, `reason` | The values of a request, whoever made it, and how far it is: waits for the next work (`pending`), is being applied (`applying`), was applied (`applied`), refused or not as asked, with the reason (`failed`), not confirmed, with the reason (`unknown`) |
| In force | `effective`, with its own values | These values. Without it: not known. Never `last_effective`; `rolled_back_to` is not shown |

- The two can differ: what waits stands beside what the work under way uses.
- **It is what was said last, and may be behind.** If two people ask at nearly the same time, the
  server can show the earlier request after the later one until the agent reports again. After a
  refusal the next work uses the values of a request before it, and no message names them for
  sure. For both the page has one sentence: "This is the last report. To be sure, apply what you
  want."
- After `applied` it may be `applying` or `pending` again with the same values: for its next
  work, or because the agent began anew.
- Without `permission_control` there is only "in force", from `permission` as it is shown today.

## What is said about a mode

- The mode that the agent reported last, and after "Apply" which one was asked for.
- **Nothing tells whether the agent took it**
  ([kaoiro issue 2076](https://github.com/sakuraiyuta/kaoiro/issues/2076)). A changed mode is
  in the next report of its state, which may come with its next work or for another reason. The
  page says that next to the two.

## What is said about the own request

| Reply | Said |
|-------|------|
| `ok` | The server accepted it. Nothing about whether it was stored for good, passed on, or taken by the agent |
| Refused | The reason. The fields stay as they were typed |
| No reply, or `persistence_failed` | It is not known whether the server has it; for the second, that it may still store it. The note is the one that a change of the model has |

- This line changes none of the others, and stays until the next request or until the settings
  are closed.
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
  - a state before and after the reply, and a request by somebody else between them;
  - abilities that go with a rejection and come back;
  - for Grok: the network off at the middle level, chosen in either order;
  - 360 px and a finger.
- With a real server and runner before it lands: a mode and a sandbox, each from the page.
- [Connection](connection.md) names `persistence_failed` of this request among the replies
  after which something may have happened.

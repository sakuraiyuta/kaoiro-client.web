---
title: Recovering from a permission block
description: Reapplying a Codex permission setting and opening the choices for a blocked agent.
status: draft
last_updated: 2026-12-29
related_specs: [agent-permissions, connection, first-release, look, places]
---

# Recovering from a permission block

An operator can open a blocked agent's permission settings from either waiting
list. Codex offers a button to reapply the same values. Grok offers guidance for
choosing again. The operator sends a cancelled or refused instruction again if
needed. The client sends no instruction as part of recovery.

Use `action_marker_snapshot`, `action_marker_changed`, agent state and
`set_permission` from kaoiro v2026.12.28.1. The server checks the operator, agent
connection, launch limits and reset exclusion. An accepted change gets a new
revision even with the same values.

## Where to act

The waiting row opens the agent's permission section and focuses its heading.
Only operators can see the recovery section or its waiting-list entry. The entry
goes away when the agent is known to be unblocked. The reapply button sits beside
the last reported setting and the values to reapply. Use the existing
[Careful warning](look.md#actions) for unrestricted sandbox access.
Ordinary permission settings are available according to their existing rules.
If the current state or agent presence is unknown, explain that and withhold
reapplication. Tool permission requests take precedence.

## What the client knows

| From the current connection | Use |
|-----------------------------|-----|
| `permission_recovery` row for this agent | A reported block with the engine and optional `switch_axes` and Grok `gate`. A present row is usable even in a cut list. |
| Latest agent state, `permission_control` | For Codex, use `requested`, the status and the revision. The stop is `unknown` with a reason, or `failed` for `observation_unavailable`, `policy_mismatch` or `approval_policy_mismatch`, without `rolled_back_to`. |
| Latest agent state, `permission_gate` | For Grok, use the current gate even if the request status differs. A well-formed gate from the row can supply it when using the sparse-report path below. |

For these settings alone, the current row can supply the engine and switch
capability if the latest report contains neither `engine` nor
`session_capabilities`. A null or invalid key is present. When both sources name
an engine, they must agree. Read `switch_axes` by the
[ordinary choice rules](agent-permissions.md#what-can-be-changed).

For Grok, `rolled_back_to` does not affect recovery. Give the reason for the stop
when known and point to the ordinary choices. If Grok's old combination exceeds
the new launch limits, explain that a permitted combination must be chosen.
Where the choices are unavailable, link to the bundled dashboard. For a Codex
approval mismatch, name the approval setting to check before reapplying.

## Reapplying

A live Codex recovery row and current blocked report are both required. Use the
typed values of `requested` only. A missing or invalid field needed by the patch
withholds the button and leads to the ordinary choices or dashboard. Earlier
reports, `submitted`, `effective`, fallbacks, launch defaults, replies and tool
permission requests supply no values.

Send `approval` alone when approval is the only advertised axis. Otherwise send
`sandbox` and `network_access`, including `false`. The server enforces which values
may be applied. Use the ordinary permission value labels and show network only
at the middle sandbox level. The patch still carries the reported
`network_access` for the sandbox-and-network pair.

On press, use the values currently shown for the agent on this connection and
session. Use the same send path as an ordinary permission change, with one
outstanding permission change per agent and the usual protocol version. The
server request has no expected-revision field. Another operator's newer change
can race with this press.

An `ok` acknowledges acceptance. The wrapper still has to apply the new
revision. A report older than the accepted revision cannot offer reapplication.
Codex releases the wait for a newer selection. Grok requires a newer selection
that passes its launch-limit and profile checks. Ordinary changes can release
both waits.

Use the [ordinary permission response rules](agent-permissions.md#what-is-said-about-the-own-request)
and [connection rules](connection.md#requests), including refusal wording and the
unconfirmed-change note and reconnect.

### Differences from the bundled dashboard

- The button requires the current recovery row as well as the blocked report.
- The row supplies capability only when both metadata keys are absent.
- Reapplying uses the ordinary send path, which allows one change at a time for
  this agent in the client.

## Words

| English | Japanese |
|---------|----------|
| Open permission settings | 権限の設定を開く |
| Permission settings must be reapplied | 権限設定の再適用が必要です |
| Values to reapply | 再適用する値 |
| Reapply the same permission settings | 同じ権限設定を再適用 |
| The values to reapply could not be confirmed | 再適用する値を確認できません |
| Choose permitted values below and apply them | 以下で許可されている値を選び、適用してください |
| Choose a setting within the launch limits | 起動時の上限に収まる設定を選んでください |
| Check Codex's approval settings (`approvals_reviewer`) on the host before reapplying | 再適用する前にホストの Codex の承認設定 (`approvals_reviewer`) を確認してください |
| Send an instruction again if it was cancelled. | 取り消された指示は、必要ならもう一度送ってください。 |
| It could not be confirmed what was in force | 実際に有効だった権限を確認できませんでした |
| It stopped before the setting was applied | 設定を適用する前に止まりました |

Use the last two reasons for `observation_unavailable` and
`awaiting_server_next`, respectively.

## Checked before landing

- With a stand-in server, exercise both links, focus and wrapping at 360 px and
  wide, keyboard and touch, viewer, cut list, disconnected or reset agent, tool
  request precedence, sparse denial, and loss of role, session or connection.
- Cover the legacy pair, three axes, approval only, missing values, null axes,
  malformed choices, rollback, and accepted and refused block statuses. Use
  distinct `requested`, `submitted` and `effective` in a `policy_mismatch` report,
  with the latter two broader, and assert the exact requested patch. For
  unrestricted access with stored network `false`, hide the network label and
  still send `false`. With a row and empty report `ext`, explain missing values
  and keep the ordinary choices. After a report without `engine`, check that
  Grok cannot select no network at the middle level.
- Change values or revision before the press. Try two presses and an ordinary
  change during reapplication. Cover every outcome, an old report after `ok`, a
  newer report before the reply, a competing operator, and late replies and a
  new blocked report after reconnect.
- Negative controls must catch a viewer send, a send without the row, filling a
  missing value, sending `submitted` or `effective`, the wrong approval-only
  patch, duplicate sends, and accepting a late reply.
- At the start of implementation, produce a failed observation with a real Codex
  wrapper and a controlled engine boundary. Run the client against an isolated
  real kaoiro server and runner. Read the row and control, reapply once and
  observe the newer revision and whether work can start. Check an ordinary
  choice, viewer refusal, and Grok's ordinary choice against its gate.
  If the failure cannot be reproduced, feed the real server a wrapper report
  from `protocol/fixtures/permission-recovery.json` and check the revision and
  values it forwards from the client. Use kaoiro's wrapper tests for whether a
  newer revision releases the stop.

## Documentation to update with implementation

Cover the reapplication exceptions in `agent-permissions.md` (20–26, 61–62)
and `first-release.md` (66–68, 141–142). Update the features and spec index,
waiting-list placement, action levels and request table where this changes them.

## Implementation records

[Permission state](https://github.com/sakuraiyuta/kaoiro/blob/fc71b06c76ebccef9c3aa202e9df8ebf17d05ed2/docs/reference/protocol/permission-state.md#a-block-the-operator-can-end),
[permission requests](https://github.com/sakuraiyuta/kaoiro/blob/fc71b06c76ebccef9c3aa202e9df8ebf17d05ed2/docs/reference/protocol/permission-requests.md#after-a-rejection-without-metadata),
and [request rows](https://github.com/sakuraiyuta/kaoiro/blob/fc71b06c76ebccef9c3aa202e9df8ebf17d05ed2/docs/reference/protocol/channels.md#action-needed-markers).

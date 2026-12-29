---
title: Recovering from a permission block
description: Reapplying a Codex permission setting and opening the choices for a blocked agent.
status: draft
last_updated: 2026-12-29
related_specs: [agent-permissions, connection, first-release, look, places]
---

# Recovering from a permission block

An operator can go from a stopped row to the agent's permission settings to get the agent
ready for its next work. This covers one agent at a time. Only Codex gets a button to
reapply the same values. Grok gets guidance for choosing again in the existing settings.
An instruction that was cancelled or refused must be sent again by the person if it is
still needed. The client sends no instruction as part of recovery.

The reference is kaoiro v2026.12.28.1 (`fc71b06c76ebccef9c3aa202e9df8ebf17d05ed2`).
Use its existing `action_marker_snapshot`, `action_marker_changed`, agent state and
`set_permission`. Apply the [connection rules](connection.md#requests) for a change.
The server still checks the operator, the current connection of the agent, its launch
limits and reset exclusion. Each accepted change gets a new revision, even with the
same values.

## Where to act

The stopped row in either waiting list opens the permission section of that agent's
settings. Open the settings if folded and move focus to the permission heading. This
link sends nothing. There is one place to press **Reapply the same permission settings**,
beside the last reported setting and the values this button would send. No separate
confirmation is needed. Use the existing [Careful warning](look.md#actions) if the
sandbox being sent lets the agent do anything on its host.

Only an operator can see the recovery section or its entry from the waiting list.
When it is known that the agent no longer has a block, the recovery entry goes away.
The ordinary permission settings remain available. If the client cannot read the
current state, the settings say so. They cannot send a reapplication while the
connection or the agent's presence is unknown.

## What the client knows

| From the current connection | Use |
|-----------------------------|-----|
| `permission_recovery` row for the agent | A block reported by Codex or Grok. The row carries the engine and may carry `switch_axes`. For Grok, `gate` can carry its reason, revision and step. No setting values are in the row. |
| The latest agent state, `permission_control` | For Codex, the requested values, status and revision. A Codex block has no `rolled_back_to` and is `unknown`, or `failed` for `observation_unavailable`, `policy_mismatch` or `approval_policy_mismatch`. |
| The latest agent state, `permission_gate` | For Grok, the reported stop and why it happened. A current gate is independent of the latest request's status. Use a well-formed gate from the row if the latest report lacks its capability metadata. |

Check the report against the permission contract, including the revision, requested
configuration, evidence for its status, and the shape and engine of the row. Do not
use an earlier report to fill missing values, or take values from the effective
setting, a fallback, a launch default, or a reply to a request. A missing row
is not evidence of a stop. A valid row that is present can be used even if the
list is cut. An envelope of type `permission_request` describes a tool request.
Its input is not the agent's permission setting.

For these settings only, the current row may supply the engine and launch limits
after a sparse report, such as a refused instruction. Use that path only when the
latest report has neither `engine` nor `session_capabilities`; a key that is present
with a missing or invalid value is still present. The row must belong to this agent
on this live connection. It establishes switch support for these settings only. Its engine
must agree with the report when both are known. Use only recognized axes with
well-formed limits. For approval, a list of choices,
if given, must be a non-empty list of distinct known values that includes its limit.
An absent axes key is the legacy sandbox and network contract. An axes key that is
present but null, malformed or empty supplies no legacy permission. A well-formed
map with an unrecognized or malformed axis supplies no permission for that axis.
Do not use the recovery row to supply capabilities to any other control.

A Codex rollback rules out reapplication. When Grok has a gate, its
`rolled_back_to` names the fallback the server chose, and does not establish that
it was applied. Give the reason for the stop when known. If [ordinary permission
choices](agent-permissions.md#what-can-be-changed) are available, point to them to
choose and apply permitted values. For a Grok selection above the new launch
limit, point out that the old combination cannot be selected again. If the choices
are unavailable here, offer the link to the bundled dashboard. In the Codex
approval mismatch case, say that the host's Codex approval settings need to be
checked: reapplying before the mismatch is resolved can lead to the same stop.

## Reapplying

Offer the button only for a live Codex agent with both a current recovery row and
a valid current blocked `permission_control`, with all the fields this button would
send. When an axis the patch needs is fixed, a required value is missing, or a
value is outside a current limit, explain why and offer the next step above.
Show only the fields that would actually be sent:

| Codex capabilities | Keys of the patch |
|--------------------|-------------------|
| Legacy, or sandbox and network both advertised | The reported `sandbox` and `network_access`, including `false`. This is also the patch when all three axes are advertised. |
| Only approval advertised | The reported `approval` alone. |
| Other combinations | No reapply button. |

The values and limits on screen must still match at the press, on the same live
connection and for the same agent and session. If the stop ends, its revision
changes, a capability changes, or a tool permission request has appeared, discard
the old offer. Existing tool permission answers take precedence. Send one
`set_permission` for that agent with the shown patch and the usual protocol
version. The revision on screen is for identifying the offer, and is not a field of
the request. Another operator can still change a setting after this client's checks.
The request cannot require an expected revision from the server.

A normal permission change uses the same server request and can also release a
block. The server relays the new revision to the wrapper. Codex releases its wait
for a selection newer than the blocked revision. Grok releases its wait for a newer
selection it can take, after its launch-limit and profile checks. Neither result
follows from the acceptance reply.

| Result | What to show and what can be sent next |
|--------|-----------------------------------------|
| `ok` | **The server accepted the request.** Use pushed state to show what the agent reports. The old offer does not return while the view catches up. A new offer requires a later blocked report. |
| Refused | Show the reason in the permission section. Nothing is resent automatically. For `permission_not_ready`, tell the operator to wait for the latest setting and try again if the button is offered. |
| Unconfirmed | Use the existing permission-change note and reconnect rule, including for `persistence_failed`. Keep the note until dismissed. A fresh live offer is required for a new press. |

Do not use a reply on another connection or for a different agent or session to
update this view. A newer pushed report takes precedence over an older reply.
The existing note about an unconfirmed permission change belongs to the login.
A settings panel that was closed does not reopen for a reply.

### Where this is stricter than the bundled dashboard

- Reapplying requires **both** the current recovery row and the current blocked
  report with the values. A blocked-looking report alone cannot offer the action.
- The settings allow **one** permission change at a time for this agent in this
  client, including reapplication. A reply or a rerender cannot turn a second
  press into another request for the same server acceptance.

## Words

| English | Japanese |
|---------|----------|
| Open permission settings | 権限の設定を開く |
| Permission settings must be applied again | 権限の設定を適用し直す必要があります |
| Values to send again | もう一度送る値 |
| Reapply the same permission settings | 同じ権限の設定をもう一度適用 |
| The values to reapply could not be confirmed | 再適用する値を確認できません |
| The reported values do not fit the current limits | 報告された値は現在の上限に収まりません |
| Choose permitted values below and apply them | 以下で許可されている値を選び、適用してください |
| Choose a setting within the launch limits | 起動時の上限に収まる設定を選んでください |
| Check the Codex approval settings on the host before trying again | やり直す前にホストの Codex の承認設定を確認してください |
| The server accepted the request | サーバーが依頼を受け付けました |
| Wait for the latest permission setting | 最新の権限の設定が届くまでお待ちください |

Reuse the ordinary permission value labels, the refusal words and the page note
for an unconfirmed change.

## Checked before landing

- A stand-in server exercises both waiting-list links and the same permission section,
  the viewer, a cut list, a disconnected or reset agent, tool permission precedence,
  a rejection with sparse metadata, and loss of the role, session or connection.
  Check the focus and wrapping at 360 px and wide, and keyboard and touch.
- Pin the exact payload of the legacy pair, the pair with all three axes advertised
  and the approval-only case. Include `false`, missing values, null axes, malformed
  approval choices, a limit below the reported value, a rolled-back report, and
  each accepted and refused block status. Grok can only make an ordinary choice.
- Change values or revision before the press. Try two presses and an ordinary
  change during a reapplication. Reverse the reply and a newer report, including
  one from another operator, and deliver an old reply after reconnect. Exercise all
  outcomes, the old report still present after `ok`, and a new blocked report
  after reconnection.
- Negative controls let a viewer send, let a report without its recovery row send,
  fill a missing value, send the other axes for an approval-only agent, allow
  a duplicate, or treat a late reply as current. Each corresponding test must fail.
- Run the client against an isolated real kaoiro server and runner. Use a real Codex
  wrapper and a controlled engine boundary to make the permission observation fail.
  Read the resulting recovery row and control, send once from the settings, and
  observe the newer revision and whether subsequent work can start. Check a normal
  choice as a recovery path and a viewer refusal at the server boundary. Check Grok's
  ordinary choice against its reported gate on a supporting host. The fixture for a reproducible failed observation is unmeasured.

## Implementation records

Update the features and first-release entries, the permission settings and spec index,
the waiting-list placement and action levels, and the connection's request table where
the implemented behaviour changes them. The feature uses one permission send path and
one settings entry. The expected source diff is 190–285 added and deleted lines,
including wording. This is an estimate, without a prototype.

Source at the pinned version: dashboard `AgentDetail.svelte:633`, `:2094`, `:2217`,
`:2337`, `:4993` and `protocol.ts:1311`; server `permission_recovery.ex:40`, `:141`,
`agent_states.ex:1252`, `:1331`, `:1421` and `agents_channel.ex:1118`, `:4515`;
Codex `wrapper/codex/src/host.ts:1181` and `permission_state.ts:189`; Grok
`wrapper/grok/src/host.ts:1711` and `permission_state.ts:55`.
[Permission state](https://github.com/sakuraiyuta/kaoiro/blob/fc71b06c76ebccef9c3aa202e9df8ebf17d05ed2/docs/reference/protocol/permission-state.md#a-block-the-operator-can-end),
[permission requests](https://github.com/sakuraiyuta/kaoiro/blob/fc71b06c76ebccef9c3aa202e9df8ebf17d05ed2/docs/reference/protocol/permission-requests.md#after-a-rejection-without-metadata),
and [request rows](https://github.com/sakuraiyuta/kaoiro/blob/fc71b06c76ebccef9c3aa202e9df8ebf17d05ed2/docs/reference/protocol/channels.md#action-needed-markers).

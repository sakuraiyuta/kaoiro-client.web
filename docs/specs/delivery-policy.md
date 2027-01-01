---
title: Delivery while an agent works
description: Choosing whether one agent can take messages during its turn.
status: accepted
last_updated: 2027-01-01
related_specs: [agent-settings, connection, starting-agents]
---

# Delivery while an agent works

An operator can allow or stop new early messages and requests to yield
during a turn. Ordinary messages can still queue. Turning this off cannot
recall accepted input or stop the agent.

## Where

Open [Settings](agent-settings.md) beside Rename at 1440 px or beside the
filters at 360 px. Show the saved choice in its own section above Session,
after the draft's Apply and Cancel buttons and a divider. Use the same
heading style as Session. With a connected and supporting wrapper, show the
application and three abilities even when off. While the agent is
disconnected, show only the saved value and Waiting for connection.
Wrap within the window. The checkbox saves immediately and leaves the draft
alone. Apply and Cancel neither send nor undo this change.

A read-only view for viewers is **not included**.

The [dashboard](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/docs/reference/ui/delivery-controls.md#L81-L123) shows delivery in agent detail.
Here only operators and admins have Settings. [Starting](starting-agents.md)
keeps the host default. No launch override.

## Reading

Use the [channel contract](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/docs/reference/protocol/channels.md#L477-L550),
[join](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server_web/channels/agents_channel.ex#L338-L356), [events](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server_web/channels/agents_channel.ex#L674-L686) and
[view](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server/delivery_policies/state.ex#L37-L78). Seed from `ext.delivery_policy`
in the snapshot or first state. Prefer `delivery_policy_changed` for the
same id, including before the snapshot. Ordinary state cannot overwrite it.
Start fresh on a new connection. Drop on deletion or role loss.

- Read `policy` (on, off or unknown), boolean `confirmed`, `pending` and
  `wrapper_support`. Known choices require a positive safe integer `revision`.
  Optional `applied_revision` has the same bounds. Broken means unknown.
  A supporting wrapper has applied a known choice only if confirmed, not
  pending and both revisions match. Otherwise show waiting. With
  `wrapper_support: false` show only the saved setting and Cannot switch.
  Omit the state line even if `confirmed` is true.
- For a supporting wrapper, read all of `mechanisms`. Both `operator_early`
  and `inter_agent_early` take fold, steer, hook or none.
  `inter_agent_yield` takes `tool_boundary` or none. Missing or broken means
  unknown. All none means queue only. Never infer abilities from the
  engine name.

[Both requests](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server_web/channels/agents_channel.ex#L1204-L1263) require a live operator or admin
(`action_marker: "v1"`) **and** `delivery_policy_control: "v1"` on this
join. Viewers also get the latter. Recheck at dispatch. Without the
control marker, say the setting cannot be changed on this connection.
[Requests](connection.md#requests) add `version: "0"`.

On opening Settings, Refresh and reconnect while open, read `get_delivery_policy`
with `agent_id` by `request()`. Require the same id and a valid
`delivery_policy`. Only the latest read for this opening counts. A save
invalidates earlier reads. Read even a known choice on opening because
another page may have changed it. Failure or timeout blocks editing until
a fresh view arrives. Refresh makes no new connection.

[Notifications can arrive out of revision order](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server/delivery_policy_admission.ex#L21-L29).
For the same agent on the same connection, ignore an event or read
result only if its known revision is below the one currently displayed.
Accept equal revisions and unknowns. A new connection starts without
a comparison. Keep no revision from a save reply.

## Saving

1. Require a connected agent, known choice and revision, wrapper support
   and some mechanism. Allow off while awaiting application. Disable while
   reading, saving or another Settings action runs. Recheck the current
   choice and revision when dispatching. Only a change sends `set_delivery_policy` by
   `change()` with `agent_id`, `policy` (`on` or `off`) and that revision
   as `expected_revision`. Never use zero to create a row.
   Hold Settings and block its other actions during the request. Keep
   keyboard focus on the switch during saving and the following read.
2. On `ok` show Saved and read once more. Clear Saved when the displayed
   revision changes, reading fails, the agent or client disconnects, or
   the operator saves or refreshes again. The saved value and application
   come from reads and events.
3. On `revision_conflict` read again and require a fresh choice. Show the
   usual reason for other refusals.
4. In `src/protocol/connection.ts`, add one rule beside `set_permission`.
   For `set_delivery_policy` only, `policy_unknown` and `persistence_failed`
   both mean unconfirmed.
   A [wait can expire](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server/agent_acceptance.ex#L109-L131) or a
   [write can fail after insertion](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server/delivery_policies.ex#L151-L165). So unlike the dashboard,
   treat both like a timeout or lost reply. `change()` reports an
   unconfirmed save and reconnects [once](connection.md#requests).
   Keep the note until dismissed even after rereading. Never resend.

While offline mark old facts stale and disable requests. Bind results
to this login, agent and operation. Ignore stale replies. On role loss
or logout discard requests, draft and notes for the old operator.

## Words

Use the usual Refresh, saving, offline and refusal texts. Announce changes
politely. Keep the reason for a disabled switch visible.
The [dashboard](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/dashboard/src/lib/DeliveryPolicyControl.svelte#L31-L34)
shows the early modes by name in [English](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/dashboard/src/lib/i18n/en/deliveryPolicy.ts#L8-L12)
and [Japanese](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/dashboard/src/lib/i18n/ja/deliveryPolicy.ts#L6-L10).
Explain each mode before its name here.

| Use | English | Japanese |
| --- | --- | --- |
| Heading | Delivery during a turn | 作業中の配達 |
| Switch | Allow delivery during a turn. | 作業中の配達を許可する |
| Switch note | Turning off blocks new requests during a turn. Apply and Cancel have no effect on this setting. | オフにすると、作業中に新しい便を割り込ませません。適用・キャンセルでは変わりません。 |
| Saved | Saved setting: On / Off / Unknown | 保存した設定はオン / オフ / 不明 |
| State | Applied / Awaiting confirmation / Waiting for connection | 反映済み / 反映の確認待ち / 接続待ち |
| Limits | Queue only / Cannot switch / Cannot change this setting on this connection. | 順番待ちのみ / 切り替え非対応 / この接続では設定を変えられません |
| Abilities | From you / Between agents / Stopping between agents | あなたから / エージェント間 / エージェント間の停止 |
| Early `fold` | At a tool boundary (fold) | ツールの区切りで (fold) |
| Early `steer` | Add to the current turn (steer) | 現在の作業に追加 (steer) |
| Early `hook` | Through a hook (hook) | フック経由 (hook) |
| Early `none` | unsupported | 非対応 |
| Stop `tool_boundary` / `none` | at tool boundary / unsupported | ツール境界 / 非対応 |
| [Help](standing-explanations.md) | Messages can still queue. Accepted requests may still run. | 通常の便は順番を待ちます。受け付け済みの要求は実行されることがあります。 |
| Accepted | Saved. | 保存しました。 |
| Read failed (including `policy_unknown` on read) | Could not read the setting. Refresh to try again. | 設定を取得できません。更新してください。 |
| Conflict (`revision_conflict`) | The setting changed. Check it and choose again. | 設定が変わりました。確認して選び直してください。 |
| Unconfirmed (including `policy_unknown` and `persistence_failed` on save) | Save not confirmed. Check the current setting. | 保存を確認できません。現在の設定を確かめてください。 |

## Checks and landing

One change (about 215 lines of source including words, 210 of tests and
25 of docs). Update Settings, connection and the start exclusion. Check
both widths and languages with keyboard and long names, and two operators
changing the same agent.

| Check | Negative control |
| --- | --- |
| Viewer, old join, agent offline, no mechanisms, only one available, legacy with confirmed true, pending off | Use the join marker alone or show Applied for a legacy wrapper |
| Pre-snapshot event, late read, confirmation before save reply, one read after success | Let a stale read win or claim application on acceptance |
| Older events and reads, equal revision with confirmation, unknown, lower revision after reconnect | Let an older view win, reject an equal or unknown revision or keep a revision across reconnects |
| Each of `policy_unknown` and `persistence_failed` on save gives unconfirmed, one reconnect and no resend | Remove either case, reconnect twice or repeat a write |
| Conflict, failed read, lost link, deletion, repeated click and Cancel with a draft | Reconnect on read failure, retry a write or send the draft |

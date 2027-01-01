---
title: Changes of delivery mode
description: A mark when the server grants a lesser mode for a message.
status: accepted
last_updated: 2027-01-01
related_specs: [connection, phone-layout, standing-explanations]
---

# Changes of delivery mode

An operator or admin can see when the server allowed less than the
sending agent requested. The grant says nothing about
actual receipt, interruption or completion.

## Where and when

At 1440 px open either agent's conversation and turn on Messages between
agents. At 360 px the same filter says Messages. Put a small, noninteractive
attention mark in the message bubble after the sender or recipient, before
the body or error. Wrap the text and work id there. There is no new
delivery control, timeline, sequence number or request. Viewers have no transcript.

Read only the [copy in this transcript](connection.md#transcripts).
The [server](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server_web/channels/wrapper_channel.ex#L3906-L4006) chooses the final pair and
[stamps it](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server_web/channels/wrapper_channel.ex#L1891-L1912) in `inter_agent_message` under
`payload.delivery_authority`. Use these exact `requested` and `granted`
values, even without a reason.

| Requested | Granted | Meaning |
| --- | --- | --- |
| early | normal | Wait instead of joining the turn |
| yield | early | May join the turn without stopping work |
| yield | normal | Wait without stopping work |

No other pair gets a mark. Exclude server notices (server, turn zero).
A missing or invalid grant stays unknown. Neither `delivery_intent`, the
reason alone nor today's setting proves a downgrade.
Read only the two modes, `downgrade` and, for a yield request, `work_id`
(fall back to `payload.work_id` if the recorded id is absent or invalid). Never render or log the authority object or its token.
Follow the [dashboard bounds](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/dashboard/src/lib/protocol.ts#L2005-L2038) for optional text.
Nonblank strings up to 64 UTF-16 units for reasons and 128 for work ids
are plain text. Use Unknown otherwise. Use the localized reason below,
or the bounded code itself for an unfamiliar reason.

Changing the setting elsewhere leaves recorded decisions alone. No independent failure
or retry. While offline the existing conversation is stale. Reconnect,
history replacement, clearing and replay follow the rows. Never combine
copies. A replayed sender copy may lack a decision still on the recipient's.

## Difference from the dashboard

The [dashboard](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/docs/reference/ui/delivery-controls.md#L21-L44) also labels unchanged early and yield
grants, missing grants and notices. Mark only downgrades here so that
exceptions stand out in a long conversation. While the filter is on,
show a [question mark](standing-explanations.md) beside it. Its note
explains the mark and says it may appear on just one side.

## Words

| Use | English | Japanese |
| --- | --- | --- |
| Filter note | A mark means the server allowed less than requested. It may appear only in the other agent's conversation. | 希望した配達方法が許可されなかった記録にだけ印が付きます。印が相手側の会話にだけ付くこともあります。 |
| Mark | Requested {wanted}, allowed {given} | 希望は「{wanted}」、許可は「{given}」 |
| normal / early / yield | Queue / During the turn / Stop work | 順番待ち / 作業中に配達 / 作業を停止 |
| Detail | Reason: {reason} / Work: {id} / Unknown | 理由は{reason} / 対象の作業は {id} / 不明 |
| recipient_policy_off | Disabled by recipient | 受信側の設定がオフ |
| policy_unknown / policy_unconfirmed | Setting unknown / Change unconfirmed | 設定不明 / 反映未確認 |
| recipient_legacy / unsupported_by_recipient | Older software / Unsupported by recipient | 受信側が旧版 / 受信側が非対応 |
| early_quota / yield_capacity | Too many early messages / Too many stop requests | 作業中に配達する便が上限 / 停止要求が上限 |
| yield_interval | Stop requests too close together | 停止要求の間隔が短すぎます |
| yield_not_authorized | Stop not authorized | 停止が許可されませんでした |
| yield_token_unavailable | Requested mode unavailable | 希望の配達方法を利用できません |

## Checks

Check light and dark, both widths and languages with long unbroken text.

| Check | Negative control |
| --- | --- |
| All nine pairs, missing authority, notice, error, filter off and viewer | Mark unequal pairs indiscriminately or infer a grant from intent |
| All ten reasons in both languages, missing or unknown code, blank, 64/65 and 128/129 units, token sentinel | Hide an unfamiliar code, show raw authority or suppress the mark without a reason |
| Live copies, history with different copies and the filter note, reconnect, replay and clear of one side | Borrow the other copy's grant or retain a mark after replacement |

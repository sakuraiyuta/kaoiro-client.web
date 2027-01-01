---
title: Session events and clearing earlier logs
description: Reading events for one agent and clearing its older display logs.
status: accepted
last_updated: 2027-01-01
related_specs: [agent-settings, connection, status-line-history, moving-around]
---

# Session events and clearing earlier logs

An operator or admin can inspect session changes. The list is separate
from conversation logs. Neither reading events nor clearing earlier logs
starts, restores or resets a session or sends a Settings draft.

**Only reading is available. Clearing earlier logs will follow in E5.**

## Where

At 1440 px open [Settings](agent-settings.md) beside Rename. At 360 px it
is beside the filters. Under Session put Session events above the session
actions and Clear earlier logs on its own row below them, spaced apart
with a red edge. Each opens a Dialog. Keep the Settings draft and restore
focus on close. Block both during a Settings operation. Require the current
[operator role](connection.md#roles-and-capabilities) for both windows
and check again at dispatch. A viewer gets neither. All requests carry
`version: "0"`. Logout or loss of the role drops everything, even a sent
question, and late replies cannot bring it back.

## Reading events

Keep the [dashboard's second entrance](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/docs/reference/protocol/channels.md#L151-L170) for deleted
agents. From Settings open that agent's list. Session events at the foot
of the page opens the same wide Dialog with an agent id field and Show.
The field starts empty each time.
Place the [explanation](standing-explanations.md) beside Agent ID.
No directory or erase action here. Focus the heading. Wrap names and ids
and stack controls at 360 px. Closing the list during a read discards its reply.

- Use `request("list_session_events", {agent_id})` on opening with an id,
  Show, Refresh, each live reconnect and this id's `session_reset_started`
  or `session_reset_completed`. Use the last submitted id for refresh.
  Only the latest read for this id, opening and connection counts. Identify
  the results by full id. Clear old rows when changing targets or reading.
  A reset notification can precede recording. Other changes require
  Refresh. No polling or claim of a complete live feed.
  A completion appears only when the server records it. Do not infer the
  current state from a missing completion.
- The [query](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server_web/channels/agents_channel.ex#L1710-L1731) checks [format only](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server_web/channels/agents_channel.ex#L4507-L4518).
  A deleted id can have rows. A valid unknown id can have none.
  [The reply](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/docs/reference/protocol/channels.md#L134) needs an `events` array and, if present,
  boolean `events_incomplete`. True means a newest-first prefix, even
  when empty. Show No events only on complete empty success. Refusal,
  `session_lifecycle_unavailable`, timeout or malformed list means failed,
  with Refresh and no forced reconnect. Offline, drop rows and say so.
- Keep server order and duplicates. Show local date and time from `at` and
  the [kind](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server/session_lifecycle_events.ex#L40-L63). Show `trigger` only for
  `compact_boundary` when supplied. A [queued resume note](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/wrapper/claude-code/src/host.ts#L5197-L5207)
  does not prove the agent resumed. Keep an unreadable or unknown row in
  place with its available kind and time as text. Never dump `details`.
- For `disconnected` show the [origin and reason pair](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server/disconnect_attribution.ex#L4-L17).
  For `session_reset_started` show [origin](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server/session_reset_attribution.ex#L15-L44).
  For director include `requested_by` (agent, current name if known and
  full id) and [work title if present](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server_web/channels/agents_channel.ex#L2577-L2613) with `work_id`.
  Missing titles leave ids. Absent or null legacy details give no origin.
  Invalid pairs or broken director attribution make the row unreadable.
  Like the dashboard, show permission events by kind and time only.

## Clearing earlier logs (planned for E5)

Use the [status history confirmation](status-line-history.md#the-two-questions)
instead of the dashboard's browser prompt. It protects against a changed
target and repeated presses. Use the compact red band, Cancel first and
the [press guard](moving-around.md#pressing-a-button). Keep the question
at page level so leaving the conversation cannot lose a sent result.

1. Require a live connection, history received and a nonempty session id
   in the agent's latest state matching the [last id seen](attachments.md#what-an-agent-takes)
   for it. No deletion, reset or replay may be pending. An offline agent with this
   state is eligible. A directory entry or a historical row alone is not.
   Do not infer what the server can clear from a short or filtered list.
2. Show the agent name and id and the session id to keep. Until sent,
   dismiss it automatically only on a change of login, connection, role,
   agent or `session_id`, or when this agent's reset, replay or deletion
   starts. Check again on the press. A change back cannot revive consent.
   New rows and a clear in the same session leave the question open.
3. Send only `change("clear_history", {agent_id})` once. The
   [server](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server_web/channels/agents_channel.ex#L1987-L2004) selects the session when handling the
   request and [checks it again](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server/agent_states.ex#L862-L882) when removing
   other sessions' display logs. A display log without a `session_id`
   is removed too. **No client session id is compared.**
   A switch unseen at the time of sending can change which logs survive.
4. The [broadcast](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/docs/reference/protocol/channels.md#L73) carries `agent_id`, `session_id` and
   `clear_watermark` to operators. Use [existing filtering](connection.md#transcripts)
   in every tab, never remove rows on the reply. Live rows must match the
   session and messages must also be above the cutoff. On reconnect use
   [server selection per agent](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server_web/channels/agents_channel.ex#L2431-L2479). Without a recorded
   start the [cutoff stays unchanged](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server_web/channels/agents_channel.ex#L2297-L2314). Messages may
   remain or return. [Host logs stay](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/docs/reference/protocol/channels.md#L95), as do other agents'
   copies and the separate events above.
5. Once sent, keep the question busy through its own event, agent deletion
   and connection loss until settled. Show completion on `ok`, the reason
   on refusal (including `no_current_session` or `unknown_agent`), or
   unconfirmed on timeout or loss of the reply. Reconnect on uncertainty.
   **Close only** after every outcome, including refusal. A broadcast
   cannot settle this request. Never resend or reopen deleted Settings.

## Words

Reuse Refresh, Close, Cancel, loading, offline and refusal words. Use the
following labels for the event kinds and their details.

| Use | English | Japanese |
| --- | --- | --- |
| Events / lookup | Session events / Agent ID / Show | セッションの出来事 / エージェント ID / 表示 |
| Note | Enter a deleted agent's ID to see its events. Refresh for recent events. | 削除済みのエージェントも ID で検索できます。直近の記録は更新して確認してください。 |
| Empty / partial | No events. / Older events were omitted. | 記録はありません。 / 古い記録は省略されています。 |
| Failure (including `session_lifecycle_unavailable`) / row | Could not load events. / Unreadable entry | 記録を取得できません。 / 読み取れない記録 |
| compacting / compact_boundary / compact_failed | Compacting / Compacted / Compaction failed | 要約中 / 要約完了 / 要約失敗 |
| request_compact / sdk_auto / manual | Requested / Automatic / Manual | 要求による要約 / 自動 / 手動 |
| resume_reserved / resume_fired | Resume note reserved / Resume note queued | 再開指示を予約 / 再開指示が順番待ちに追加 |
| threshold_notice / conversation_reset | Threshold reached / Conversation reset | しきい値に到達 / 会話をリセット |
| permission_requested / permission_applied / permission_failed | Permission change requested / Permission applied / Permission change failed | 権限変更を要求 / 権限を反映 / 権限変更に失敗 |
| disconnected / reconnecting / reconnected | Disconnected / Reconnecting / Reconnected | 切断 / 再接続中 / 再接続完了 |
| session_reset_started / session_reset_completed | Session reset started / Session reset finished | セッションのリセット開始 / セッションのリセット完了 |
| Origin | Operator / Agent itself / Director / Runner / Unplanned | 操作者 / 自身 / 調整役 / 起動管理サービス / 予定外 |
| Reason | Stop / Quota exhausted / Crash / Connection lost | 停止 / 利用枠切れ / 異常終了 / 通信断 |
| Director | Requested by {who} for {work} | {who} が {work} のために要求 |
| Unavailable | Wait for the current session and its logs. | 現在のセッションとログの確認を待っています。 |
| Button / question | Clear earlier logs / Clear earlier logs for {name} ({id})? | 過去のログを消去 / {name} ({id}) の過去のログを消去しますか? |
| Scope | Current session: {session}. Only the session current when the server acts keeps its display logs. This cannot be undone. | 現在のセッションは {session} です。サーバーの処理時点で使用中のセッションだけ表示用ログを残します。元に戻せません。 |
| Copies | Agent messages may remain or return. Session events and logs on the host stay. | エージェント間の便は残ったり再表示されたりします。セッションの出来事と実行元のログは残ります。 |
| Refusal (`no_current_session`) | No current session to keep. | 残すセッションを確認できません。 |
| Result | Earlier logs cleared. Messages between agents may remain. | 過去のログを消去しました。エージェント間の便は残ることがあります。 |
| Unconfirmed | Could not confirm clearing. Check the conversation. | 消去を確認できません。会話を確かめてください。 |

## Checks

Check both widths, both languages,
keyboard, long ids, focus and two operator tabs.

| Check | Negative control |
| --- | --- |
| Deleted and unknown ids, reverse reads, early reset event, late reply after role loss, partial empty and store failure | Require a live agent, accept stale rows or report empty on failure |
| Every kind, missing title, missing details, invalid pair, repeated time, unknown kind, markup | Guess an origin, drop a row or render raw details |
| Same-session clear and new rows keep the question open | Dismiss on a transcript change |
| Login, connection, role, agent or session changes and changes back, replay, reset, deletion, second tap | Compare only agent id or skip the press guard |
| Own event first, refusal then an update, lost reply, role lost during send, dismissal after deletion | Settle on broadcast, offer retry, lose uncertainty or revive a result |
| Current, old and untagged logs, messages at and above cutoff, missing start, other pane and event list | Keep untagged logs, clear on reply, clear both panes or drop every message on rejoin |

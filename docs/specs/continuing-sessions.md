---
title: Continuing an older session
description: Choosing a session on the host when starting an agent or changing an existing one.
status: accepted
last_updated: 2027-01-01
related_specs: [connection, starting-agents, agent-settings, places, look]
---

# Continuing an older session

An operator can choose a saved session under a host's directory and ask an agent to continue it,
either at a start or for an existing agent. An operator includes an admin. A viewer
gets neither the list nor these actions. A session contains only what its engine saved; work that
was interrupted and unsaved text may be gone.

The bundled dashboard at kaoiro `1027267c` was the reference (`LaunchDialog.svelte`,
`AgentDetail.svelte`). The wire is
[runner control](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/docs/reference/protocol/runner-control.md#client--server-launch-control-22-adr-0024):
`enumerate_sessions`, `runner_sessions`, `spawn` with `resume_session_id`, and `resume_session`.
A candidate is not a promise that the engine will load it. Each host needs a runner with the
fixes for [sessions already in use](https://github.com/sakuraiyuta/kaoiro/issues/2219) and
[large lists](https://github.com/sakuraiyuta/kaoiro/issues/2220). Older runners can miss a
session in use or send a list that is too large. Switching builds on the
[Restart support](https://github.com/sakuraiyuta/kaoiro-client.web/pull/44).

## Where and who

- At **Start an agent**, after host, directory and engine, choose "New session" or "Continue an
  older session". New is the default. Continue replaces the optional first message with a list of
  sessions and a required choice. The chosen host, persona, directory, engine, model, permission
  and desk still follow [starting an agent](starting-agents.md#start-an-agent).
- For an existing agent, "Continue an older session" is a separate action in its conversation's
  [Settings](agent-settings.md#cancelling-and-separate-actions), for a connected or disconnected
  agent. It opens a list for that agent's recorded host, engine and directory. The agent id and
  directory stay the same. This is separate from Restore, which uses the last saved session.
- The action needs a live client connection and a connected host. If the host is absent, say that
  its sessions cannot be read and disable the action. Do not substitute another host. A missing
  recorded directory is a refusal, not an empty list.

The five bundled engines are Claude Code, Codex, Antigravity, Grok and Muse. Ask the selected
engine's session store. Muse's runner uses ACP `session/list`; it can return candidates. Muse on
resume does not offer a new effort choice in the bundled dashboard. For an external engine, offer
listing only when the host's version-1 operations advertise `enumerate_sessions`; permit a start
or switch only when they also advertise `spawn` and `resume`. A missing capability is not an empty
list. The bundled runner's configured external engines support fresh launches only and are
outside session enumeration. If the engine of a connected agent is unknown, explain why the
list is unavailable.

## Reading a list

At start send `enumerate_sessions` with `host_id`, `cwd` and `engine`. For an existing agent,
first get its directory with `get_restore_cwd`. If available, send `host_id`, `agent_id` and
its `engine`; the server supplies the recorded directory. For a disconnected agent whose engine
is absent, omit `engine` and let the server use its saved engine. Otherwise explain why no list
can be read. Ask on opening the list, changing host, directory, engine or agent, or pressing
Refresh. Changing the target or closing the list clears the previous choice.

`ok` says only that the server passed the request on. Accept a well-formed `runner_sessions`
report for the current host, directory and engine, while the list is open on this connection.
When the request omitted the engine, match host and directory and require the report to name an
engine. Show that engine in the list. A concurrent enumeration on the same host and directory
can deliver a different engine's list on this path
because the broadcast has no request ID. The server still uses the agent's saved engine to resume.
Show the list's receipt time. If `truncated: true`, display the partial-list note before the choices,
even if the report has no rows. The host may omit older sessions or some optional details to
fit the report. Other limits, such as an engine's own limit, still apply.

Use the normal ten-second reply timeout. If no matching list arrives within 45 seconds of
sending, show the list failure and allow Refresh. A refusal, invalid list or lost host also
shows the list failure. For an empty list with `truncated: true`, show only the partial-list
note. Otherwise the empty-list note allows for a failed scan. Leaving the connection clears
the list and choice. Preserve the person's other start fields.

## The choices

Sort by last-modified time, newest first; rows without a readable time come last. Each row shows
its summary or session id, and its date if readable. Give the full id on request for the
selected row. An id unsuitable for the server cannot be selected. Disable sessions reported
in `lobby.sessions` by a connected agent on the same host, including the current agent's
session. Put "In use by {name}" before the summary.
Recheck this at confirmation and immediately before sending either action. The runner verifies
that the session exists in the agent's directory and refuses an ID it knows another agent on
the same runner is using or has reserved.

A summary may be an opening instruction and can contain secrets. Show it as untrusted plain text,
only to the operator, with the sensitive-text notice. Collapse whitespace and cap the excerpt
at 100 characters. Keep summaries out of browser storage, analytics and logs. At 360 px, wrap
or clip long text within its row and keep the choice and actions reachable by keyboard.

## Ask to continue

At start, the Start button sends exactly one `spawn` with the selected `resume_session_id`, no
`initial_prompt`, and the other valid fields. It allocates a new agent id. Use the existing start
note for a refusal, an unknown reply and the host's later `spawn_result`.

For an existing agent, selecting a row does not send. "Continue this session" uses the same
gates as [Restart](starting-agents.md#restart) for a Restart, Restore or reset wait and for a
request awaiting a reply or with no known reply. Always confirm a connected switch. Describe
the interruption, loss of session approvals, possible return to the starting model and effort,
and replacement of the conversation. A disconnected agent needs no interruption confirmation.

Recheck the choice, agent, capability, connection and occupancy at confirmation and before
sending. If the connection, agent's connected status, or choice's availability changes during
confirmation, close it, return to the list and show "The state changed. No request was sent."
Clear the choice if it became in use. Cancel sends nothing.

Send `resume_session` once. For a connected agent, follow [Restart](starting-agents.md#restart)
for the notices, wait, Restore and Restart blocking, and `agent_busy` wording. For a disconnected
agent, follow [Restore](starting-agents.md#restore). Replace the displayed conversation through
the existing `history_reset` flow and keep the draft for that agent. On `already_running`,
a new start shows the session-in-use notice. An existing agent uses the usual host refusal
wording without suggesting another message. Both omit the stop-process action.
Asking for a new session, including when resetting a desk, dismisses a finished
switch notice for the same agent.

Use switch wording in the confirmation and notes. For an existing agent, the wait ends in
success only after a new connected report of the selected top-level `session_id`. For a connected
switch, first require an observed departure after sending, as for Restart. A connection alone
keeps the wait open. `ok` acknowledges the relay and starts the 60-second wait. Show a runner
refusal immediately as the host's report. The reply gives the client no ID to tie that report
to this request, so the report does not end the wait. If the selected session has not been
confirmed when the wait expires, show an unconfirmed outcome unless the host reported a
refusal. Antigravity omits the session
ID while idle before the first message. The wait and timeout explain that some engines report
the ID only after the next message. A switch grouped with Restore all keeps the same outcome
rules: a report of the selected session closes the notice, and the timeout shows the switch
as unconfirmed. Leave retrying to the operator.

Use a dialog and confirmation with their normal focus and Escape rules. The list is a labelled
single-choice control, the currently selected choice is announced, and the result is one polite
status. On closing, return focus to the opener if it remains. At 360 px choices and confirmation
buttons fit without horizontal scrolling; long text and both languages remain readable.

## Words

| Use | English | Japanese |
|-----|---------|----------|
| Mode | New session; Continue an older session | 新しいセッション; 過去のセッションを続ける |
| List | Sessions reported by this host | このホストから報告されたセッション |
| Receipt time | Received at {time} | 受信時刻 {time} |
| Refresh | Refresh | 更新 |
| Partial list | The host may have left out older sessions or details. | ホストが古いセッションや一部の詳細を省いた場合があります。 |
| No directory | This agent's directory is unavailable. | このエージェントの作業ディレクトリが分かりません。 |
| Loading | Reading sessions… | セッションの一覧を取得中… |
| Empty or scan failed | The host returned no sessions; it may also have been unable to read them. | ホストからセッションが返りませんでした。取得に失敗した可能性もあります。 |
| List failure | The session list could not be read. Refresh to try again. | セッションの一覧を取得できませんでした。再試行するには更新してください。 |
| No host | This host is not connected. | このホストは接続されていません。 |
| Unknown engine | The engine is unknown, so the session list cannot be read. | エンジンが分からないため、一覧を取得できません。 |
| Engine in the reply | Engine reported by the host: {engine} | ホストが報告したエンジン: {engine} |
| Unsupported engine | This host cannot list or resume sessions for this engine. | このホストでは、このエンジンのセッションを取得・再開できません。 |
| Sensitive text | A summary may contain sensitive text. | 要約には機密情報が含まれる場合があります。 |
| In use | In use by {name} | {name} が使用中 |
| Session in use | Another agent is using this session. | 別のエージェントが同じセッションを使用しています。 |
| Full ID | Show session ID | セッション ID を表示 |
| Continue | Continue this session | このセッションを続ける |
| Confirmation title | Switch to the selected session? | 選んだセッションに切り替えますか。 |
| Confirmation | Current work will be interrupted. Unsaved work may be lost, and completed actions cannot be undone. The conversation changes to the selected session. Approvals remembered for this session end. The model and effort may return to their starting values. | 実行中の作業を中断します。保存されていない内容が失われることがあり、実行済みの操作は元に戻せません。会話の表示は選んだセッションの内容に替わります。このセッションで「次から聞かない」にした許可は、なくなります。モデルと推論レベルが起動時の値に戻る場合があります。 |
| Changed during confirmation | The state changed. No request was sent. | 状態が変わったので、送っていません。 |
| Pending switch | Switching to the selected session… | 選んだセッションに切り替えています… |
| Notice title | Switching the session of {name} | {name} のセッションの切り替え |
| Passed on, with a refusal report | Asked the host to continue this session. | このセッションを続けるようホストに依頼しました。 |
| While waiting | Switch requested. You can ask again after a report of the chosen session or after 60 seconds. Some engines report the session only after you send the next message. | 切り替えを依頼しました。選んだセッションが報告されるか、受付から 60 秒経つともう一度依頼できます。エンジンによっては、次のメッセージを送るまで報告されません。 |
| Report | The agent reports this session. | エージェントがこのセッションを報告しています。 |
| Unknown | Not yet confirmed. Check the agent before trying again. Some engines report the session only after you send the next message. | まだ確認できていません。もう一度試す前にエージェントを確認してください。エンジンによっては、次のメッセージを送るまで報告されません。 |

## Differences from the bundled dashboard

| | Bundled dashboard | This client | Why |
|---|---|---|---|
| Existing bundled engine | The list request omits the engine and the server supplies the saved engine | Specify a known engine, or ask the server for the disconnected agent's engine | Match the report to the requested scope |
| Empty list | Says no sessions | Says a scan failure may also produce it | The runner can turn a failure into an empty list |
| Outcome | The selection closes after the request | Keep what was reported and what is not confirmed | A relay acknowledgement is not completion |
| Summary | A single-line option, full text in a tooltip | Bounded text and a full id available by action | A phone has no tooltip; summaries can contain private text |

## Checked

| Area | Cases | Negative control |
|------|-------|------------------|
| List | Bundled engines, external capabilities, absent host, unknown directory or engine, changed target, reconnect, empty, invalid, refusal and both timeouts. Mark flagged partial reports, including empty reports | Default to Claude, accept a previous host's result, or drop the partial-list note |
| Selection | Summary as text, id-only list, date order, invalid id, and own or another connected agent's session | Render markup or allow selection of a session in use |
| Actions | Start with selected id and no first message. All connected states, disconnect and session becoming occupied during confirmation, blocked waits, double press, both `already_running` messages | Send on selection, after cancel, during a wait or after the session becomes occupied; send twice |
| Outcome | `ok`, failure, no reply, reconnection with a stale, absent or different session id, the 60-second limit, history replacement with the draft retained | Call `ok` or reconnection alone completion; end the wait on a host refusal with no match to the request |
| Page, in Chrome | 360 and 1440 px, both languages, keyboard only, reader, long row, confirmation and focus after close | Let a long id widen the dialog |

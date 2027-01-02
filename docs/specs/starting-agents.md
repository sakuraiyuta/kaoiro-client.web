---
title: Starting agents
description: Starting, stopping, restarting and restoring one agent.
status: accepted
last_updated: 2027-01-02
related_adrs: [5]
related_specs: [connection, desk, first-release]
---

# Starting agents

Built, including [Restart](#restart).

Work on a desk needs its agents. They are started, stopped and restored at the desk, one agent
at a time, with the requests the server has.

What can be taken back is limited, and the dialogs say so. An agent that was started can be
stopped, but its entry stays on the server, and what it did on its first message stays done.
One that was stopped can be restored with its last saved session; work that was broken off and
what was not saved do not come back.

The contracts are in the kaoiro repository at `c62a6f8d31691d9213b64bcf9fd66f54433ca7db`:
[runner control](https://github.com/sakuraiyuta/kaoiro/blob/c62a6f8d31691d9213b64bcf9fd66f54433ca7db/docs/reference/protocol/runner-control.md).
Only operators see any of this.

To choose a different session when starting or for an existing agent, see
[Continuing an older session](continuing-sessions.md).
An agent starts with the host's default for [delivery during a turn](delivery-policy.md).

## Not included

- Starting several agents like those of another desk, see [copying a team](copying-a-team.md).
- [Restoring agents together](restoring-agents.md) after one confirmation.
- Deleting an agent and renaming it, see [changing agents](changing-agents.md), and changing its
  permission, see [agent permissions](agent-permissions.md).
- How messages are delivered while an agent works. The default of the host applies.

## Start an agent

"Start an agent" is at every desk and at the waiting room. It opens a dialog:

| Field | Choices | At first |
|-------|---------|----------|
| Host | Those connected now. Shown only if there are several | The only one, else none |
| Persona | Those the host allows, with their face | None |
| Name | Free text | Empty: the name of the persona |
| Directory | Those the host allows | The one remembered last in this browser for this host, if it is still allowed, or the only one; else none |
| Engine | Those the host can start | The only one, else none |
| Model | Those the host lists for the engine | "Default of the engine" |
| Effort | Those the host lists for the model | The [kept one](dashboard-gaps.md#2-the-first-effort-of-a-start) of the persona if the model lists it, else "Default of the engine" |
| Permission | See below | See below |
| First message | Free text | Empty: the agent waits |
| Desk | All desks and the waiting room | Where the dialog was opened |

The Details button beside the chosen persona opens [its details](persona-details.md).

- "Start" is possible when every field without a first value is chosen, the model and the effort
  [can be sent](#the-models-of-an-engine), the connection is live and the host is connected.
- An engine that this client does not know is offered only if the host lists it as one it can
  run and with version 1 of the operations that says it can be started.
- **A choice never changes to another one by itself**, but for the [kept effort](dashboard-gaps.md#2-the-first-effort-of-a-start) that arrives while the person has not picked one. If the person changes a field, those that
  depend on it start again with their first value, in sight. If a new list from the server
  no longer has what was chosen, that field becomes empty with a word about it, and has to be
  chosen again before anything can be sent. This goes for the permission as well. If it cannot
  be chosen any more at all, the page shows what applies instead, and nothing can be sent before
  the person says to go on with that. A model and an effort are not emptied, see
  [the models of an engine](#the-models-of-an-engine).
- The host is asked for if there was not exactly one when the dialog opened, also if only one
  is there now.

### The models of an engine

A host that was just started may list only a stand-in for the models of an engine, and learns
the real ones when it is asked (`refresh_engine_catalog`).

**Whether a model can be sent is told by the list that is there now, and by nothing else.** While
the host and the engine are listed, a chosen model that is not listed for them stays in sight
whatever the reason, with words about it, and nothing can be sent with it. If a later list has
it, it can be sent without being chosen again. The page never says that a model is gone, since no
result proves that. The same goes for an effort that is not listed for its model; while the model
itself is not listed, nothing is said about the effort. The default of the engine needs no list.

**Asking is separate from that.** The models arrive with `hosts`. The result (`catalog_result`)
only ends "reading" and may bring a reason; it changes no choice.

- A host is asked for Claude Code, for Codex, and for an engine that this client does not know if
  its operations say `refresh_engine_catalog`. For any other engine there is no request, no
  button and no word about reading.
- It is asked by itself, without `force`, once the host and the engine are chosen and the
  connection is live: **one time for each host and engine in a dialog on a connection**. No
  change of a list makes it ask again.
- "Read the models again", below the model, asks with `force`. It cannot be pressed while the own
  request about this host and engine waits, or while the connection is not live.
- Only the result with the `request_id` of the own request counts, on the connection it was sent
  on and while the dialog is open. It is about the host and the engine that were asked, also if
  others are chosen by then.
- A refusal, no reply to the request, no result 45 seconds after it was sent, and the end of the
  connection are failures. The reason is shown until the host is asked again. None of them makes
  a new connection, because no start and nothing that was saved has to be looked up again.
- While it waits, and after a failure, the start is possible with what is listed and with the
  default of the engine.

| Said | English | Japanese |
|------|---------|----------|
| The button | Read the models again | モデルの一覧を再取得 |
| While it waits | Reading the models… | モデルの一覧を取得中… |
| A failure | The models could not be read. (reason) The list shown may be out of date. | モデルの一覧を取得できませんでした。(理由) 表示中の一覧は古い可能性があります。 |
| A model or an effort that is not listed | This host does not list “(value)” now. | 「(値)」は、このホストの今の一覧にありません。 |
| `auth_failed` | The sign-in of the engine on the host is not valid. | ホスト側のエンジンのログインが有効ではありません。 |
| `spawn_failed` | The engine could not be started on the host. | ホスト側でエンジンを起動できませんでした。 |
| `cli_error` | The engine reported an error. | エンジンがエラーを返しました。 |
| `invalid_output` | The answer of the engine could not be understood. | エンジンの応答を読み取れませんでした。 |
| `unsupported_engine` | The host cannot read the models of this engine. | このエンジンのモデルの一覧は、ホスト側で取得できません。 |
| `upstream_unavailable` | The engine has only its built-in list. It may be signed out or offline. | エンジンに内蔵の一覧しか得られませんでした。未ログインかオフラインの可能性があります。 |

`timeout`, no result in time, the end of the connection and the refusals of the server have the
words they have everywhere.

### Permission

What an agent may do is asked for here, so it is always in sight and never folded away. For the
sandbox and for the approval, each on its own, the page tells three cases apart:

| What the host says about it (`launch_permission_axes`) | Case | Shown |
|------|------|------|
| `true` | The operator chooses | A field |
| `false` | It is fixed on the host | "Fixed", with the value if the table below has one, else "fixed; this page does not know to what" |
| Nothing about it, or an engine that kaoiro does not bring | Not known | "Not known what applies" |

| Engine | Field | At first | Known fixed value |
|--------|-------|----------|-------------------|
| Claude Code | One of six modes, in place of the two | "Asks before it acts" (`default`) | — |
| Any other, sandbox | The three levels, and the network for the middle one | Writing in its directory, no network | — |
| Any other, approval | `untrusted`, `on-request`, `never` | `on-request` | Only if the sandbox is chosen here: Codex `never`, it does not ask when it starts; Grok `on-request` |

- **A sandbox that is not chosen here, whether fixed or not known, has a warning**: the agent
  may be able to do everything on the host.
- What a field shows is always sent, also when it was not touched. Nothing is sent for what has
  no field.
- `bypassPermissions` and `danger-full-access` carry a warning in words next to the field. They
  need no second dialog.
- The [explanation by the permission heading](standing-explanations.md#inventory) describes what is
  asked for. The lines
  about an agent in its conversation (model, context, id) get one more: the permission as the
  agent reports it now, or that it has not reported any. Codex reports it from its first turn
  on. For a sandbox this names the network as well (used, not used, not reported), and says if
  the report calls itself advisory: then only the engine itself keeps to it.
- Without an observed permission, a pending setting with known requested values is shown in that
  line as the last reported setting waiting for the next work. Only the supplied values are named;
  they are not asserted to be in force. An observed permission takes precedence. Other setting
  states and missing requested values keep the existing report. A current `effective` report
  takes priority over an outer permission report. Viewers do not see the line. At narrow widths,
  the permission section of Settings shows the setting once.

## What is known after a request

Three things arrive on their own and in any order. The page shows each as what it is and does
not conclude one from the other: a report is taken in whatever the reply was and whether the
agent is connected. **As long as the agent does not come and go, or move back and forth, in the
meantime, the order makes no difference** to what is shown and offered in the end. If it does,
the note may have ended or may still stand; what it says is true in both cases.

| What | Says |
|------|------|
| The reply to the own request | Passed on to the host, refused, or no reply |
| `spawn_result` of an agent | What the host reported last about starting this agent, whoever asked for it |
| The state of the agent | Whether it is connected now |

For each individual request there is a note next to the agent and above the page. It is kept for the
login, says what was asked and what is known, and never sends anything again. The person can
always close it.

- **A note ends for good once what was asked for has happened, whoever caused it**: for a
  restore when the agent is connected, for a stop when it is not. Otherwise it stays. The state
  before the request does not count: only one that arrived after it, or the first full list of
  a later connection. What becomes of the agent afterwards is told by its seat, not by the note.
- **For a start that is two things**: the agent was connected once, and it is at the desk that
  was asked for, by the reply or by the list of the server. They need not be true at the same
  moment. While only the second is missing the note stays, says that it was connected, and says
  where it is: by the list of the server, or, while the agent is not in it, where the reply
  put it.
- **A refusal is the outcome of the request.** Its note stays until the person closes it, also if
  the agent is connected later, since somebody else brought it back then.
- **A deletion is the last word.** Once the server says that the agent was deleted, its note says
  that, and after a refusal why it was refused, and nothing else any more: no report, no place
  and no offer, whatever arrives before or after it. It stays until the person closes it. A
  stop ends its note then, because the agent is not connected.
- **Stopping the process of an agent that is not connected is the exception.** That the agent is
  still not connected says nothing, neither now nor in a later connection. This note ends only
  when the agent is connected again or the person closes it.
- A report of the host is worded as such, with its time: "The host reported: the directory does
  not exist". It is about the agent and never said to be about the own request, also not for a
  new agent: somebody else may have tried to restore it already. After a
  [restart](#after-a-restart-was-asked-for) it is told without its time. Once the reply says that the request was passed
  on, the note of a start or of a restore that shows a report says "The host was asked." (ホストに依頼しました。) and no
  longer that nothing is known yet.
- Reports and states are kept by the id of the agent for the connection, so that one that
  arrives before the reply is not lost. After a new connection there are no earlier reports;
  a note whose end was not seen says that the result is not known. A report that a note
  already shows stays there with its time, but nothing is offered because of it any more.
- What a note offers besides closing it:

  | Offer | Only if all of this is so now |
  |-------|-------------------------------|
  | Start again with the same fields, and [delete](changing-agents.md#delete) the entry | It is a start, the host reported a failure on this connection, the agent was not connected since the start and was not deleted. If the connection was lost since the start: the lists of the server have it |
  | Stop the process | The host reported `already_running` on this connection, it is connected, the agent exists and is not connected, no request about it waits or is without a reply, and no [wait after a restart](#the-wait-after-a-restart) runs |

- A minute after the reply without a change, the note adds that nothing was heard and that it
  may still come, or, if the host said that it started the agent, that it is still not
  connected. A host says "started" once it has a process. If that ends again at once, nothing
  more may be reported: measured for a new agent whose directory is allowed but missing on
  the disk.

### After a start

| Known | Said |
|-------|------|
| The reply with an id | "Asked the host to start it." If the reply names another desk than was asked for, or none, the note says that and where the server lists the agent now. The client does not move it |
| Refused | "Not started", with the reason, in the dialog. The fields stay |
| Refused, and the reason is not one of those that the server gives only before it writes | The same, and that the server may have kept an entry without a process. It would be listed at the desk or in the waiting room as not connected |
| The host reported a failure | The reason, that the entry stays on the server, a button to open the dialog again with the same fields, and one to [delete](changing-agents.md#delete) the entry |
| No reply | "It is not known whether it was started." The dialog closes. The note keeps the persona, the name and the desk, and says that a new agent may appear there. It is not matched to one by its name |

Only these codes, compared as a whole, are known to come before it writes: `forbidden`,
`missing_host_id`, `invalid_host_id`, `unknown_host`, `invalid_persona`, `unknown_persona`,
`invalid_name`, `invalid_cwd`, `cwd_not_allowed`, `invalid_engine`, `engine_not_supported`,
`unsupported_permission_switch`, `invalid_approval`, `invalid value: sandbox`,
`invalid value: network_access`, `invalid value: approval`, `invalid_payload`,
`payload_too_large`, `already_running`. Every other one gets the longer sentence, among them
`unknown_room` and `policy_unknown`, which can come before and after, and codes that this
client does not know.

A failed one is not offered to be restored first: for some engines the server keeps only the
directory of an agent that never ran, so it would come up with another model than was chosen.
The button starts a new one.

## Stop

- In the [settings dialog's separate actions](agent-settings.md#cancelling-and-separate-actions),
  while the agent and its host are connected.
- The confirmation says: work under way is broken off; the last saved session can be restored,
  and what was said last may be missing in it; the host asks the process to end and does not
  force it.
- `ok` means passed on. That the agent is no longer connected ends the note. If it stays
  connected, the note says after a minute that the process may not have ended.

## Restart

It ends the process of a connected agent and starts it again with the same id, in one
request. The bundled dashboard is the model (kaoiro `1027267c`, `restartAgent` in `App.svelte`), and
the contract is
[operator restart of one agent](https://github.com/sakuraiyuta/kaoiro/blob/1027267cb08b417b7ebe5af274205a48263e8781/docs/reference/protocol/runner-control.md#operator-restart-of-one-agent).
It is for an agent whose process has to begin anew while its conversation goes on. A [new
session](first-release.md#rules-for-the-parts) forgets the conversation, and ending and restoring
takes two requests.

**Where.** In the [separate actions of Settings](agent-settings.md#cancelling-and-separate-actions), in
a row of its own directly above the row with End, below the heading that both share. Only for
operators. It is not on a seat, not in a list and not for several agents at once.

**When it can be pressed.** The connection is live, the agent is connected and listed, its host is in
the list of hosts, no session reset of it runs, [no request about it](#what-is-known-after-a-request)
waits or is without a reply, and no [wait](#the-wait-after-a-restart) runs. Otherwise the button stays,
disabled, with the reason in a line below it. It stays also when the agent disconnects while Settings
is open, so that the order of the buttons is the same. Their place on the screen is not kept: the window
gets lower, and Restore can come to stand where Restart was. The host is asked for because the server
says `ok` also if no host is there to do it, and then refuses messages to the running agent for up to a
minute.

**The confirmation** is compact, Careful with ■ and the band "Interrupts the work". It says, always
and in sight:

- the state of the agent now,
- that work under way and instructions that wait in its queue are lost,
- that the session goes on if the host can continue it,
- that model and effort can go back to the values it was started with,
- that approvals [remembered for the session](session-tool-approvals.md) end,
- that Restore is the way if it does not come back.

It closes by the rules [in every case](#in-every-case): when the agent disconnects or is deleted, the
host goes, or a session reset begins. A change between two connected states only changes the word for
the state. Clicking outside never closes it.

**The request** is `restart` with `host_id` and `agent_id`, once, as a
[change](connection.md#requests). Nothing is sent while the connection is not live, and nothing later.

### After a restart was asked for

`ok` means only that the host was told. That the agent goes away and comes back is what shows a
restart, so the note follows the state of the agent from the moment of sending on:

| Known | The note says |
|-------|---------------|
| No reply yet | It is asked for. A going and a coming are remembered and not told |
| `ok`, and the agent was not seen to go | The host was told. It is waited for the agent to go and come back |
| `ok`, and it was seen not connected after the sending | It went offline and is waited for |
| `ok`, and then it was seen connected | **The note ends**, whoever caused it. The three can come in any order |
| The host reported a new failure for this agent (`spawn_result` with `ok: false`), at any of these times | The line of that time stays, and below it "The host reported about this agent:" with the reason. Nothing else changes |
| 60 seconds after `ok`, never seen to go | No restart was seen; it may run on as before. For up to a minute the server may have refused messages to it |
| 60 seconds after `ok`, and it is away | It has not come back. Restore can be tried |
| Refused | The reason; nothing happened. `agent_busy` means here that a restart or a change of its session was already accepted |
| No reply, or the connection ended before the reply | It may have been asked for. The page connects again. Nothing is sent again. The note stays also when the agent goes and comes, before or after: that can be the work of somebody else |
| The connection ended after `ok` and before the end was seen | How it ended is not known; the seat says whether the agent is connected. This goes before the lines about a going and about a minute: the agent can have come, and gone again, unseen. The wait keeps its minute |

The rules for [notes](#what-is-known-after-a-request) hold for the rest: a refusal and an unknown
outcome stay until the person closes them, and a deletion is the last word. Only a state that arrived
after the sending counts. Connected alone never ends the note, because a restart that did not happen
looks the same.

**A failure is not tied to this restart.** This page cannot tell which request a report answers. If another
window restores the agent while its new process starts, the host reports `already_running`, and that
says nothing against the restart. So the note does not say that the restart failed, does not advise
Restore because of it, and **never offers to stop the process**. The [notes](#what-is-known-after-a-request)
of the other requests offer it as before, but none does while the wait of a restart of that agent runs.
Ending the agent from Settings stays possible.

### The wait after a restart

Between the going and the coming back the agent is not connected, and every place would offer Restore.
Pressed then, it meets the process that is just starting, the host reports `already_running`, and the
note would offer to stop that very process. So a restart that was accepted uses the
[wait of a restore](#waiting-for-a-restore), the same one for each agent, with its rules for closing a
note, a reconnect, the login and a reload, and with other ends. From the sending, Restore and Restart
of this agent cannot be pressed anywhere in this page, also not in a group.

- After `ok` it ends with the first of these: the agent was seen to go and come back, it was deleted,
  or 60 seconds have passed since `ok`. **A failure that the host reports does not end it.** Closing
  the note and a new connection of the page change neither the wait nor its minute.
- What was seen between the sending and `ok` counts: after a going and coming, or a deletion, `ok` adds
  no wait.
- "Seen to go" needs a state that says so. While a cut list leaves the agent out, or the page has no
  connection, it is not known whether it is connected. That is no going, and an agent that is there
  again afterwards did not come back.
- Without a reply, both stay blocked until the person closes the note about it, as for every request.
- A refusal adds no wait. End, Delete and sending a message keep their own rules.

What is typed or drafted in Settings stays. Files that are being uploaded follow
[attachments](attachments.md) as with any loss of the agent.

### Words of a restart

| Use | English | Japanese |
|-----|---------|----------|
| Button, also in the dialog | Restart the agent | エージェントを再起動 |
| Heading | Restart {name}? | {name} を再起動しますか? |
| State | It is now: {state}. | 現在の状態: {state} |
| Lost | Work under way is broken off, and instructions that are waiting are lost. | 進行中の作業は中断され、待機中の指示は失われます。 |
| Kept | The session goes on if the host can continue it. Model and effort can go back to the values it was started with. | セッションは、ホスト側で続けられる場合は続きます。モデルと推論レベルは、起動時の値に戻ることがあります。 |
| Approvals | Approvals remembered for this session end. | このセッションで「次から聞かない」にした許可は、なくなります。 |
| Fallback | If it does not come back, use Restore. | 再接続されない場合は、「復元」を使ってください。 |
| Title of the note | Restart of {name} | {name} の再起動 |
| Told | The host was asked. Waiting for the agent to disconnect and connect again. | ホストに依頼しました。エージェントがいったん切れて、再び接続するのを待っています。 |
| Away | It is disconnected. Waiting for it to connect again. | 接続が切れました。再び接続するのを待っています。 |
| A failure that the host reported | The host reported about this agent: {reason} | このエージェントについて、ホストから報告がありました: {reason} |
| Not seen | No restart was seen within a minute. The agent may be running as before. The server may have refused messages to it in the meantime. | 1 分経っても再起動を確認できません。エージェントは元のまま動いているかもしれません。その間のメッセージは、サーバーに断られた可能性があります。 |
| Not back | It has not connected again within a minute. You can try Restore. | 1 分経っても再び接続していません。「復元」を試せます。 |
| `agent_busy` | A restart or a session change of this agent was already accepted. | このエージェントの再起動か、セッションの変更を、すでに受け付けています。 |
| Reason while the wait runs | Restart requested. You can ask again when the agent is back, or 60 seconds after the request was accepted. | 再起動を依頼しました。エージェントが再び接続するか、受付から 60 秒経つと、もう一度依頼できます。 |
| Reason, not connected | Not connected. | 未接続です。 |

For the host the words are those that exist (`launch.noHost`, `launch.hostUnknown`). Of a running reset
and a lost connection the window speaks already, so the button says nothing more. The reason is tied to the button with `aria-describedby`. The notes are told by the status they have today.

### Differences of a restart from the bundled dashboard

| | Bundled dashboard | This client | Why |
|---|---|---|---|
| Host that is away | Can be pressed; `ok`, and nothing happens | Disabled, with the reason | The server cannot tell the person, this page can |
| After `ok` | Nothing is said | The note follows the agent until it is back | `ok` is no proof |
| Restore during a restart | Offered | Waits | It could end in stopping the new process |
| No reply | A line, and a warning in the next confirmation | The note has to be closed first | The one rule for all requests about an agent |
| Remembered approvals | Not mentioned | Said in the confirmation | They end |

### Checks for a restart

| Case | Expect | Negative control |
|------|--------|------------------|
| Every condition of the button alone turned off, as an operator and a viewer; a cut and a missing list of hosts | No request, and the reason. A viewer sees nothing | Leave out the condition of the host, or of the reset |
| Confirm, double press, press within 500 ms; cancel; each change that closes the confirmation, and a change from thinking to idle | One request with both ids, or none. The word for the state follows | Close on every new state, or send from a confirmation whose agent is gone |
| Going and coming in every order with the reply, also both before it. Connected all the time. The same with no reply | The note ends only after `ok`, away and back, and says that it is asked for until the reply. Without a reply it stays, and no second request goes out until it is closed | End it as soon as the agent is connected after `ok`; end it without a reply; tell what was seen before the reply |
| A failure that was there before; a new one before and after `ok`, with the agent connected and away | Only the new one is told, as a report about the agent. The wait and its minute go on | Take the old report; end the wait with it |
| Restart accepted, the agent goes, another window restores, the host reports `already_running`; the same before `ok`. Then the agent comes, or does not for 60 seconds. Also with a refused stop after `ok` | No button to stop, in the note or beside it, and none at the note of the stop. Restore is blocked until the end of the wait | Offer to stop for every `already_running` |
| The agent drops out of a cut list and is there again; the page loses its connection and gets it back with the agent connected | Neither ends the note or the wait | Count unknown as gone |
| Close the note after `ok`; close the note of a request without a reply | The first keeps the wait to its minute. Only the second allows another request | End the wait with the note; keep the block after closing the unknown one |
| 59,999 and 60,000 ms after a late `ok`, connected and away | The two sentences, and the end of the wait | Count from the sending |
| Restore under a plate, beside a name, in the conversation, in Settings and in both group lists, while the agent is away after `ok`, also after a failure | None sends during the wait, each sends after it. A second agent is free | Leave out the restart in the shared wait |
| Refusal `agent_busy`, another refusal, no reply, a connection lost before and after `ok`, also after the agent went, and then got back or not | The words, after a loss never those about a minute; one new connection after no reply; no second request | Send again on the new connection |
| Disconnect while a finger holds Restart; settings at 360 and 1440 pixels, both languages | Nothing is restored or restarted on release. Both rows keep their places | Remove the row when the agent disconnects |

With a real runner, before it lands: an idle and a working agent of Claude Code and of Codex, a process
that does not end when asked, a host that goes just before the confirmation, and a restart whose
recovery is refused. Record what the note said.

## Restore

For two or more offline agents, use [Restore offline agents](restoring-agents.md)
below the seats. To choose across desks, use it on the list of desks
(under “Actions and order” on a phone). Uncheck anyone to leave out,
check the count and confirm once. Open the count above the page to
read the notes. Closing the list of problems leaves pending requests
in the count.

- [Under a name plate](places.md#buttons-under-a-name-plate) and in
  [Settings](agent-settings.md#after-stopping-an-agent), keep Restore in
  place while the agent is offline. Its tooltip (`title`) and accessible
  description give the same information, with no host sentence in the row.
  Apply the [wait after acceptance](#waiting-for-a-restore) first.
  Otherwise, for a listed host, `canAsk` requires a live connection and
  no pending or unconfirmed request for that agent in
  [the launch notes](#what-is-known-after-a-request).
  Whenever Restore is unavailable, keep the same button with
  `aria-disabled="true"` instead of `disabled`. Keep focus and the Tab
  stop, use the usual dashed edge and grey text, and ignore activation
  by pointer or keyboard. Delete keeps its native disabled state.

  | Host list | Restore | Tooltip and description |
  |-----------|---------|-------------------------|
  | Contains the host, even in a cut list | Enabled only while `canAsk` allows it | `launch.restoreHint`: continue the last saved session or start a new one if none was saved |
  | Complete, host absent | Disabled | `launch.noHost`: host disconnected |
  | Missing, or cut before the host | Disabled | `launch.hostUnknown`: host status unknown |

- Only an explicit press sends a single restore request for this id.
  In the conversation and beside an offline agent known only by name,
  show the host reason in place of the button
  when the host is absent or unknown, except while awaiting a restore
  reply or connection or holding an unconfirmed restore as described below.
  With the host present and no such wait, show the
  session hint beside the button in the conversation and as a tooltip
  beside a name.
- `ok` means passed on. Reasons of a refusal are said in words, among them that the agent is
  connected already (`not_disconnected`) and that the server does not know where it ran
  (`no_session`).
- **The host may report `already_running`**: it still has a process for this agent, one is being
  started, or another agent has the same session. Only then "stop the process" is offered next
  to the report, with a confirmation that says all three and what stopping breaks off. Whether
  it ended cannot be seen here, because the agent was not connected before either; the note
  says so and that restoring can be tried again after some seconds. That button is in the note,
  and it takes the place of the note of the first restore.

### Waiting for a restore

Prevent a second restore while the first may still bring the agent
back. Use one wait per agent id in this page's operator login. Check
it in `Launches.ask` before sending `restore` and in every control:
under the plate, beside a name without a seat, below the conversation,
in Settings and in [both group lists](restoring-agents.md#previous-requests).
Closing a launch note does not cancel the wait. Starting again from a
failed start creates a new agent. Leave that action, Stop, Delete and
the [press checks](moving-around.md#pressing-a-button) alone.

Keep the existing rules until the reply. A refusal adds no wait.
An unconfirmed request still blocks another until its note is closed.
On `ok`, wait until the **first** of these events:

- The page sees this agent connected or deleted.
- The page receives a new host failure for this id (`spawn_result`
  with `ok: false`). Compare with the report present at **send**, as
  for launch notes. Count a new arrival even with the same reason
  and time. The report identifies an agent, not which request caused it.
  A report that the process started does not establish a connection.
- 60 seconds pass from receipt of `ok`. Use the same minute as the
  note's `quiet` timer, even if the note is dismissed or replaced.
  Limit the wait because a process can exit without another report.

If the connection, deletion or new failure was seen between sending
and acceptance, block another request until the reply as usual and
skip the wait on `ok`. Later reports cannot restart it. Neither an
absent host, a cut list, a move nor a client reconnect ends or restarts it.
Expiry only restores the usual checks. Never resend automatically or
let an earlier timer release a later request. Discard the wait with
the login or operator role and on reload. Do not store or share it
across tabs. No server change is required.

While awaiting the restore reply or connection, keep each individual
Restore button and its focus wherever the agent is still listed and
known to be offline. Use `aria-disabled="true"` and ignore pointer and
keyboard activation. Keep that focusable button for an unconfirmed
reply too. Use the same grey text and dashed border as at the seat.
Once accepted, replace the usual hint with the
reason below for the duration of the wait, even if the host goes away.
Show it beside the button in the conversation and in the tooltip
elsewhere. Give the button the same accessible description. Keep the
usual rules for a disabled Settings fieldset.

| English | Japanese |
| --- | --- |
| Restore requested. If the agent does not connect, you can ask again 60 seconds after the request was accepted. | 復元を依頼しました。接続されない場合は、受付から 60 秒後にもう一度依頼できます。 |

### Checks for the wait

Count outgoing `restore` calls by id. Control the time of the reply.

| Case | Expect | Negative control |
| --- | --- | --- |
| Restore from each place in turn. After acceptance try all other places, including another group. Try a second id with the same name | One request for the first id. The second can still be restored | Release on acceptance, check only the first button or block both ids |
| Keep focus through the reply. Try click, Enter and Space. Check the reason in both languages at 360 and 1440 px | Same button, focus and name. The reason can be read. No second request | Disable the focused button natively or show only the session hint |
| Dismiss the note, replace a group row, lose and regain the host, then reconnect the client with the agent still offline | The wait outlives the visible note and keeps its deadline | Release on dismissal, a skipped row or reconnect |
| Begin with a failure already on file. Receive a success, then a fresh failure. Also try a fresh failure before the reply | Only the new failure ends the wait. A new press can send after the reply | Reuse an old failure, count a process as connected or miss an early failure |
| Connect and disconnect again. Separately delete the agent. Try both orders with the reply | No remaining wait. No offer after deletion | Require the full minute after connection |
| Delay the reply. Try at 59,999 and 60,000 ms after acceptance. Also retry after an early failure and cross the first deadline | Only a fresh press at or after expiry can send in the silent case. A second wait has its own deadline | Time from send, never expire, restart on reconnect or release the second wait too early |
| Refusal, missing reply, new login, reload or another tab | Usual refusal and missing reply rules. No wait carried into another login or page | Give every reply a minute or persist the wait |

## In every case

- A request is sent once. While one waits for its reply, no other is possible for this agent in
  this page. After "no reply" the next one is possible once the person closed the note.
- **What a list does not tell is not known, and that is not the same as "no".** A list that has
  not arrived, as at the beginning of a new connection, or that was cut before what is looked
  for, takes no choice away and closes no confirmation. As long as it is not known whether the
  chosen host is there, the dialog of a start shows all of its fields with what was chosen. A
  request can be sent only while all that it needs is known: for a start each choice, for an end
  that the agent is there, whether it is connected, and its host. At which desk an agent is does
  not matter for ending it, so only a move that is known closes that question.
- **A deletion is the last word on its connection.** Whatever arrives about that agent
  afterwards does not bring it back: it is in no list and at no desk, and nothing is offered for
  it. What it said to another agent belongs to the conversation of that one as well and is shown
  there, also if it arrives later.
- That nobody is at a desk is said only if the list of the desks has nobody there.
- If the agent connects, loses its connection, moves or is deleted while a confirmation is open,
  or its host disappears, the confirmation closes with a word about it. A new connection alone
  is no such change, except for "stop the process", which is offered only for a report of the
  same connection. Losing the host leaves a
  [Delete confirmation](changing-agents.md#delete) open.
  Nothing is offered for one that was deleted.
- An agent that is not connected keeps the name it was given. What the server says about it has
  no name then. It is known from the directory, or from when the agent was connected.
- The server sends the directory with a new connection and after a renaming. An agent that was
  started and never connected is therefore listed at its desk from the next connection on.
- If the host disappears, notes stay. Controls that need the host go
  except for [Restore](#restore) under a name plate, in Settings or
  [while awaiting a restore reply or connection](#waiting-for-a-restore).
  It stays in place but cannot be used.

## In the state of the connection

- `hosts` is a full list that replaces the one before. Before it arrived the page says that
  the hosts are not known; if it was cut, that there may be more. An agent whose host is not in
  a cut list has a host that is "not known". No request that needs it can be sent.
- The last `spawn_result` of each agent is kept with the time of its arrival.
- [Connection](connection.md) says that nothing happened after a refusal. A start is the one
  exception, as described above; the table there gets a link to here.

## Words

"Start", "stop", "restart", "restore"; in Japanese 起動, 停止, 再起動, 復元. A session reset stays "new session".
To stop the work of an agent (an interrupt) keeps its longer name "stop what it is doing", and
the confirmation of "stop" names the difference.

## Checked

With a stand-in server, for the models:

- a first list with only a stand-in, and the real one after it; a list that goes back to the
  stand-in while the host stays;
- a chosen model that is not listed, only its effort not listed, and both listed later: while the
  host is asked, after `ok` without a new list, after each failure, and for an engine that is not
  asked;
- a result after another choice, for another request, of an earlier connection, and after the
  dialog closed; none for 45 seconds;
- how often a host is asked: with new lists, a host that goes and comes back, a return to an
  engine that was chosen before, a new connection, and the button;
- a viewer, who sees and sends nothing of it.

### With a real runner

After the implementation and before it lands, on a server and a runner made for this: a start
with each kind of permission field and what the agent then reports, a failure of the host, a
stop, a stop of a process that lost its connection, a restore with and without a saved session,
`already_running`, a runner that was just started and has not read its models, and a viewer who
sees none of it.

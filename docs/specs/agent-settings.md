---
title: Agent settings
description: Drafting and applying changes to one agent from its conversation.
status: draft
last_updated: 2026-12-29
related_specs: [agent-permissions, permission-recovery, places, phone-layout, starting-agents]
---

# Agent settings

An operator opens Settings from one conversation. On a wide window the button is
beside Rename, and on a [phone](phone-layout.md#conversation) it is beside the
log filters. The dialog sits above the conversation, scrolls independently, and
names the agent in its heading. It opens at the heading. A
[recovery row](permission-recovery.md#where-to-act) opens the same dialog at
the permission heading. Closing it returns focus by the
[usual rules](moving-around.md#where-the-focus-goes), including after a change
to the window width.

## The draft

The dialog collects the desk, model, effort and [permission](agent-permissions.md).
Each row shows what is known now, a choice where one is available, and its result
after Apply. A read-only or unknown value is labelled as such. The heading of the
conversation or a note beside its log still shows later reports such as a pending
switch, failure or reset, including when Settings is closed.

For model and effort use the agent's advertised catalog, including the existing
alias and resolved-model matching rules. Offer levels for the chosen model when
the catalog names them and the engine can switch effort. When the choices are
unknown, show why and wait for a report. A level chosen for an earlier model stays
in view but needs an explicit choice for the new model, even if the name of the
level is the same. An untouched effort follows what the agent reports. Changing
only the model sends no effort value. If the agent has no level in force by design,
it has no level control.

- Untouched rows follow reports. Edited rows keep the draft beside the latest
  reported value. If the value on which a choice was made changes externally,
  ask the operator to check and explicitly confirm or revise that choice before
  sending it. A desk, model or effort choice that is already current needs no
  request. [Permission fields](agent-permissions.md#what-can-be-changed) start
  empty and keep their own completeness rules.
- The attempted target is this agent and session on the current connection.
  A lost connection preserves the unsent draft and disables Apply with a reason.
  Once state is available again, check the target and values before enabling it.
  A session replacement makes the old draft read-only until the dialog is closed.
  If the agent is deleted, close the dialog with the conversation and show a note
  on the page if there was a draft or an unfinished Apply.
- A desk choice shows the destination and the existing preview of how many
  conversations may close, in the dialog. Preview is read-only and advisory.
  Its answer belongs to the choice, current rooms snapshot and connection.
  Changing any of them invalidates the old preview, including a late reply.
  Wait for a usable preview before Apply. If it becomes stale during Apply,
  leave the move unsent for review. The server counts again when it moves.
- An unrestricted permission displays the existing warning next to the choice
  and gives Apply the careful treatment. The move preview and permission warning
  share this dialog. The operator can cancel or change the draft before either
  request is sent.

## Applying

Apply is enabled when at least one setting has an eligible change, the draft is
valid and all its prerequisites are available. Unedited groups need no choice.
Freeze the draft and keep the dialog open while sending. Submit one request at a
time in this order, skipping unchanged groups.

| Order | Setting | Request |
| --- | --- | --- |
| 1 | Model | `set_model` |
| 2 | Effort | `set_effort`, for the model on which the choice was made |
| 3 | Permission | One `set_permission` patch, or `set_permission_mode` |
| 4 | Desk | `move_agent`, after earlier requests because a move can close conversations |

A reply is needed before advancing. Model and effort replies say that the server
passed on the request. The permission reply has the
[usual meaning](agent-permissions.md#what-is-said-about-the-own-request).
A successful move reports the saved membership change and how many conversations it closed.

If the batch includes a model and its effort, also wait for a state report made
after the model request, on this connection and session. The report must show
the requested model in force with no model switch pending, and still offer the
chosen level. Require a complete settings report in which the current effort is
compatible with that model or the engine reports no explicit effort. A pending
model, an early reset notice, a sparse report or a new model still paired with an
incompatible old effort is insufficient. A reported switch or effort-reset failure
or a change of the target stops the batch. Use at most the
normal request timeout for this extra wait. If no confirming report arrives,
mark the model as accepted and the effort and later groups as unsent. The dialog
becomes usable again. After the model is reported in force, the operator can
finish the remaining draft with Apply. An engine that needs another turn to
confirm the model may require closing Settings and choosing the effort later.
An effort-only change also needs the model it was chosen for in force and no
different pending model. The same compatibility check applies if an earlier
Apply is still waiting for that model or its reset.

Check the live target and applicable choices before each request, including the
move preview and the permission limits. Check against state the client has
received. Requests are separate server operations, and another client's change
can intervene between those checks and processing.

| Outcome | What happens |
| --- | --- |
| All requested groups accepted | Close Settings. Later agent reports still show pending changes and failures outside it. |
| Server refuses a request | Stop. Show the reason, keep the refused and unsent choices in the draft, and show the earlier accepted groups apart from it. |
| Outcome unconfirmed | Stop. Show the existing [unconfirmed note](connection.md#requests) and mark that group separately from the unsent choices. Remove it from Apply until current state is available and the operator makes a fresh choice. Never repeat it automatically. |
| A prerequisite changes before a request | Stop before that request. Explain which group needs review and keep it and the later choices unsent. |

Earlier accepted groups are cleared from the draft as their replies arrive.
Nothing rolls them back. A result row remains visible while reviewing a partial
Apply. A second Apply sends only eligible changes still in the draft. Later
reports describe observed state, with the existing notices and without claiming
that a reply proves application or reopening a closed dialog.

## Cancelling and separate actions

Cancel, Close and Escape discard unsent choices without sending a change.
Clicking outside can close only when the draft is empty and no operation is
under way. While Apply is running, dismissal and separate actions are disabled.

Give new session, clear session and [stop the agent](starting-agents.md#stop)
their own group below the settings. They keep their own confirmation and are
independent of Apply. The conversation's interrupt button stays above the
composer. On a phone the dialog also contains Rename. The
[reapply control](permission-recovery.md#reapplying) remains beside permission
recovery and keeps its own request and result. While it is sending, Apply waits.
These actions send none of the settings draft.

## Words

Reuse the existing labels for each field, Apply, Cancel, Close, the move count,
its advisory note, and the permission warning.

| Use | English | Japanese |
| --- | --- | --- |
| Open | Settings | 設定 |
| Heading | Settings for {name} | {name} の設定 |
| Current reported value | Current: {value} | 現在の値: {value} |
| New value not offered | Effort choices for this model are not available yet. | このモデルの推論レベルはまだ選べません。 |
| Accepted request | Accepted | 受け付け済み |
| Unsent group | Not sent | 未送信 |
| Model pending after acceptance | Apply the remaining settings after the agent reports the new model. | エージェントから新しいモデルの報告が届いたら、残りの設定を反映してください。 |
| Changed externally | The value changed. Check your choice again. | 現在の値が変わりました。選択を確認してください。 |
| Connection not live | Settings can be applied when the connection returns. | 再接続すると設定を反映できます。 |
| Session replaced | The session changed. Close Settings and open it again. | セッションが変わりました。設定を閉じて開き直してください。 |
| Deleted with a draft | The agent was deleted. Unsent settings were discarded. | エージェントが削除され、未送信の設定は破棄されました。 |

## Checks

| Case | Expect | Detects |
| --- | --- | --- |
| Change several groups, leave one untouched, press Apply twice | One request for each changed group, in order, and close after acceptance | Duplicate request or an untouched setting sent |
| Change model and effort; receive the acceptance, early reset, and a report with the new model but old incompatible effort | Effort waits for a complete compatible report and valid levels | Old-model validation or a late reset that overwrites effort |
| Model waits for another turn, fails, or changes externally | Show what was accepted and what remains unsent; release the dialog; later state never starts a request by itself | Locked dialog, sending effort for the wrong model, or an automatic restart |
| Refuse permission after accepting model; time out on a different run | Display both results; stop before moving; a fresh Apply cannot duplicate the accepted or unresolved request | Lost partial result, duplicate change or unintended move |
| Pick a desk, replace the choice or change rooms while preview is pending | Old preview is ignored; current counts and permission warning are visible before Apply | Stale confirmation or nested dialog for a move |
| Edit while state changes; disconnect, change session, or delete the agent | Preserve focus and editable draft while valid; retain unsent choices during reconnect; no sends to a replacement or deleted session | Draft overwritten, focus stolen, wrong target or silent loss on deletion |
| Open from a recovery row and reapply or invoke a separate action | Permission heading focused; existing request and confirmation rules work; draft is not sent | Recovery or destructive control folded into Apply |
| Cancel, Escape, Close or outside click, including during Apply | Explicit dismissal discards the unsent draft; outside click closes a clean idle dialog; busy dialog stays open | Draft sent, lost on an outside click, or state discarded during Apply |
| Mouse, keyboard and touch, 360 px and a wide window, in both languages and colour schemes | Button reachable, visible focus, and scrolling dialog with statuses outside | Phone layout, focus, or inaccessible results |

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
the catalog names them and the engine can switch effort. On a change of model,
keep the chosen level if the new model offers it. If the catalog shows that it
does not, clear the level and explain why. If the choices are unknown, keep the
selection visible and wait for the catalog before sending it. An untouched effort
follows what the agent reports. Changing only the model sends no effort value.
If the agent has no level control by design, show no level control.

- Untouched rows follow reports. Edited rows keep the draft beside the latest
  reported value. A desk or model choice that is already current needs no request.
  The same is true for an effort that is already current on the chosen model.
  [Permission fields](agent-permissions.md#what-can-be-changed) start empty and
  keep their own completeness rules.
- Settings address this agent. During a lost connection or session reset, keep
  the draft and disable Apply with a reason. Once the agent's available choices
  are known again, the operator can continue the same draft. On deletion, use
  the [usual deletion behaviour](changing-agents.md#in-every-case).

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

If the batch includes a model and its effort, wait after submitting the model for
a report made after that request on the same connection and session. Once the
server has accepted the model request, the effort can proceed when either of
these conditions holds and the target model's catalog still offers the chosen
level:

- The latest report names the requested model as `pending_model`.
- The target is the reported current model, with no pending model. The reported
  effort is compatible with it, or the report has no explicit effort.

An early reset notice or the server's receipt alone does not qualify. Check the
latest report immediately before sending the level. A reported model or effort
reset failure, or a session change during this wait, stops the batch and leaves
the effort and later groups unsent. If neither condition is met within the
normal request timeout, leave them unsent and enable review of the remaining
draft. Apply can continue once a qualifying report is available. An effort-only
change uses the model it was chosen for, including a reported pending model.
The same catalog and current-state checks apply.

Check the live agent and applicable choices before each request, including the
move preview and permission limits. The effort request carries the level alone.
A model can fail or be replaced after the client sees it pending, or a turn can
start before the effort reaches the agent. The level can then take effect later,
including under a different model if the agent accepts it. Show later failure
reports by the ordinary rules. A report never causes an automatic send or retry.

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
| Choices unknown | Effort choices for this model are not available yet. | このモデルの推論レベルはまだ選べません。 |
| Selection cleared | The selected effort is not offered for this model. | 選んだ推論レベルは、このモデルでは使えません。 |
| Accepted request | Accepted | 受け付け済み |
| Unsent group | Not sent | 未送信 |
| Waiting for a model report | Apply the remaining settings after the agent reports the new model as pending or current. | 新しいモデルの予約または適用の報告が届いたら、残りの設定を反映してください。 |
| Connection not live | Settings can be applied when the connection returns. | 再接続すると設定を反映できます。 |
| Reset under way | Settings can be applied after the session reset. | セッションのリセット後に設定を反映できます。 |

## Checks

| Case | Expect | Detects |
| --- | --- | --- |
| Change several groups, leave one untouched, press Apply twice | One request for each changed group, in order, and close after acceptance | Duplicate request or an untouched setting sent |
| Apply model and effort while idle; receive a matching pending model with the level offered | Send the level once before a turn is required | Regression to waiting for the model to take effect |
| Apply model and effort; receive a different pending model, incompatible old effort, early reset or an acceptance alone | Wait; a compatible report of the target with no pending model allows the level | Old-model validation or sending before the target is known |
| Choose a level first, then change model | Keep it if offered, clear it with a reason if incompatible, and hold it if the catalog is unknown | Unnecessary clearing or an invalid level sent |
| Timeout, failure or session change during the model wait | Show what was accepted and leave the rest unsent; release the dialog and let a later Apply continue | Locked dialog or automatic continuation on a stale report |
| Refuse permission after accepting model; time out on a different run | Display both results; stop before moving; a fresh Apply cannot duplicate the accepted or unresolved request | Lost partial result, duplicate change or unintended move |
| Pick a desk, replace the choice or change rooms while preview is pending | Old preview is ignored; current counts and permission warning are visible before Apply | Stale confirmation or nested dialog for a move |
| Edit while reports change, reconnect or reset the session | Latest values beside edits and focus preserved; keep the draft while Apply is unavailable, then continue | Draft overwritten, focus stolen or Apply blocked after reset |
| Open from a recovery row and reapply or invoke a separate action | Permission heading focused; existing request and confirmation rules work; draft is not sent | Recovery or destructive control folded into Apply |
| Cancel, Escape, Close or outside click, including during Apply | Explicit dismissal discards the unsent draft; outside click closes a clean idle dialog; busy dialog stays open | Draft sent, lost on an outside click, or state discarded during Apply |
| Mouse, keyboard and touch, 360 px and a wide window, in both languages and colour schemes | Button reachable, visible focus, and scrolling dialog with statuses outside | Phone layout, focus, or inaccessible results |

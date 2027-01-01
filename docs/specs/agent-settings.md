---
title: Agent settings
description: Drafting and applying changes to one agent from its conversation.
status: draft
last_updated: 2027-01-01
related_specs: [agent-permissions, changing-agents, connection, look, moving-around, permission-recovery, places, phone-layout, starting-agents]
---

# Agent settings

An operator opens Settings from one conversation. The button sits beside Rename
on a wide window and beside the filters on a [phone](phone-layout.md#conversation),
including for an offline agent. On a wide window, if the conversation
offers Delete, show Settings even before the list of desks arrives.
Keep the phone button even when nothing can be set. Both buttons use
the same `data-control` within that conversation. The dialog names the agent,
scrolls independently and starts at the heading. A
[recovery row](permission-recovery.md#where-to-act) opens the dialog with
the permission heading at its top, so that Reapply is in sight below it.
On close use the
[usual focus rules](moving-around.md#where-the-focus-goes).

## The draft

Desk, model, effort and [permission](agent-permissions.md) start at No change.
Every choice can return to No change. Beside it show the latest reported value.
For model and effort use the pending value if present and the current one otherwise,
and show an unknown value as such. A matching desk, model or effort adds no change.
A complete permission draft is sent even when it matches the last reported
values. This lets an operator replace an earlier request that is still pending.
Edited items keep their draft beside new reports. When every permission field
is back at No change, the group is empty. A nonempty permission draft still
uses its own [field and completeness rules](agent-permissions.md#what-can-be-changed).

A drafted choice that is not offered any more stays visible by its name and
cannot be sent. A desk that is not in the list is an unknown desk, and a model
keeps the name it was chosen by. No internal ID is shown for a desk. If somebody
else moves the agent to the drafted desk, that draft returns to No change.

For model and effort use the advertised catalog and its alias and
`resolved_model` matching rules. Keep a chosen level if the newly selected
model offers it. Clear it with a message if incompatible; when its choices
are unknown, keep the level visible and wait for the catalog.

The effort targets the model selected in this dialog. With no selection, it
targets a model accepted or unconfirmed from this opening of the dialog whose
switch is not yet reported. Otherwise it targets the reported model (pending
if present). Going back to No change and receiving a model change from
elsewhere follow the same rules for keeping or clearing a level as selecting
a model. Selecting the reported model can change the target without sending
a model request.

An effort for a newly requested model waits until the report shows that
model and its catalog offers the level. With no pending model, the report must
also show a compatible effort or have no explicit effort. Choosing the
reported model instead lets Apply use that model. Closing the dialog drops
the draft, the model target, the sequence boundary and the result rows.

A lost connection or session reset keeps the draft and disables Apply with a
reason. Apply is available again when the choices are known. Deletion follows
the [usual behaviour](changing-agents.md#in-every-case).

A move preview shows the destination and how many conversations may close.
It is advisory and belongs to the choice, the rooms snapshot by reference
and the live connection. Ask again automatically when the rooms snapshot or
connection changes. On failure show the reason; the operator can choose a
desk again or choose No change. While the connection is lost nothing is asked,
and only the reason that Apply is disabled is shown. Apply needs a current preview for a drafted
move. If that preview is invalidated during Apply, keep the move unsent for
a later Apply even if the new preview arrives first.

An unrestricted permission uses the existing warning text beside the choice
and the `.careful` class on Apply. Show both warnings and previews inline.

The notes about this agent, including unconfirmed changes and launch notes,
and the pending, failed, effort-reset and session-switch reports, have one
presentation. Show it inside the dialog while open and in its usual place
in the conversation while closed.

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

After sending a model, use only a `state_change` from the same connection and
session, with a `seq` greater than the state seen before sending. Keep this
boundary for later Apply presses in that scope. A new object, a sparse report
or an older switch error does not count. Give the draft rule at most the normal
request timeout to become true. A new model or effort-reset failure, a changed
session or connection, or the timeout stops the batch.

Before each request check the latest relevant state, including the effort
target, move preview and permission limits. The effort request carries only
a level. A turn may start or a pending model may fail or change between the
check and delivery, so a level can take effect later or under another model
if the agent accepts it. Show later failures by the usual report rules.

| Outcome | What happens |
| --- | --- |
| All requested groups accepted | Close Settings. If the permission was sent during a recovery block, keep Settings open with the result and the instruction to send again if cancelled. |
| Reply arrives on a different connection or session | Stop the batch. Keep the draft and ignore that reply for the draft and result rows. An accepted move still tells how many conversations it closed, also after the conversation was left. |
| Refused | Stop, show the reason and keep the refused and unsent choices. |
| Unconfirmed | Stop, remove the unconfirmed group from the draft, and show its result and the [usual note](connection.md#requests). |
| A prerequisite is lost before a request | Stop and keep that group and the rest unsent. |

Clear accepted groups from the draft as their replies arrive. Show the results
of the latest submission only, with the requested permission mode when present.
A result or state report never resends a request. While sending, focus stays
inside Settings. If Apply stops with Settings open, focus the results before
Cancel and Apply in tab order. Focus them after Reapply as well. If there are
result rows, scroll them into view together with Cancel and Apply. Where the
height does not hold both, the rows come first. An accepted session switch also
moves the focus to the results area. When its confirmation is cancelled or the
switch is refused, the [usual rule](moving-around.md#where-the-focus-goes)
returns the focus to the button that opened it.

## Cancelling and separate actions

The [explanation marks](standing-explanations.md#inventory) sit beside the permission heading and
after available move counts. Cancel, Close and Escape discard unsent choices. Clicking outside closes only
with an empty draft, no result rows and no operation under way. During Apply
or [Reapply](permission-recovery.md#reapplying), block dismissal and other
actions. Keep the permission revision by the same recovery rule for both
operations.

[Delivery during a turn](delivery-policy.md) appears above Session and saves immediately.

[Session events](session-history.md#reading-events) opens above the session
actions, even if neither action is available. [Clear earlier logs](session-history.md#clearing-earlier-logs)
opens a confirmation below the session actions. Both leave the draft in place.

Keep new session and clear session with their confirmations in a separate
group below the draft. Their two buttons stand
[one to a row](look.md#inside-a-wide-window). The interrupt button stays above the composer. On a
phone, Settings also contains Rename. Reapply remains beside permission
recovery. These actions and those below send none of the draft.

[Restart](starting-agents.md#restart) has a row of its own in this group, between the
session and the last row. It keeps its place in this order while the agent is offline. With it comes a second
heading like "Session", "Agent" (「エージェント」), above Restart and the last row: neither of them is
an action on the session.

[Continue an older session](continuing-sessions.md) has its own row beside Restart. It opens a
list for the agent's recorded host, directory and engine. The operator confirms the switch
when the agent is connected.

### After stopping an agent

Let the operator delete an agent where they stopped it, without searching
the conversation for the next step
([issue 26](https://github.com/sakuraiyuta/kaoiro-client.web/issues/26)).
Use the last row of the separate group for every engine. Keep the controls
below the conversation and in launch notes. Use the existing requests and
permissions throughout.

- While connected, offer [End the agent](starting-agents.md#stop) on the
  left only if the host is connected. Losing the host or accepting the
  stop request does not mean the agent has stopped.
- For an agent listed and known to be disconnected, put Restore on the
  left and [Delete](changing-agents.md#delete) on the right, in Tab order.
  Match the short labels, accessible names and [colours](look.md#actions)
  of the [seat buttons](places.md#buttons-under-a-name-plate). Target
  this conversation's agent id. A missing entry in a cut agent list
  leaves the connection unknown. Offer neither action in that case.
- Follow the [Restore table](starting-agents.md#restore). Keep unavailable
  Restore in the Tab order with `aria-disabled="true"`, its explanation
  and focus intact. Ignore activation while unavailable. Delete needs no
  host and keeps its native disabled state. During Apply or Reapply,
  the disabled fieldset blocks End, Restore and Delete, including a
  Restore that would otherwise stay in the Tab order.
- Switch in place when the agent disconnects or reconnects. Keep Settings
  and its draft open. Use two columns that share the
  [width of the row](look.md#inside-a-wide-window),
  reserving the right column for Delete even while connected. Wrap each
  label within its column, even at twice the text size. Delete stays
  outside the old bounds of End. Up to 640 pixels the
  two stand one below the other instead, each as wide as the group: End
  alone, and after a disconnection Restore with Delete below it. What is
  above them can shrink then, so on the first picture after the
  disconnection Delete begins no higher **on the screen** than End ended:
  first by scrolling, and as far as that is not enough by free space above
  the group. The space goes when the agent connects again. Follow the [button press
  rule](moving-around.md#pressing-a-button) when the buttons change.
  Lifting a finger over End after reconnection may open its confirmation.
  Neither End nor Restore sends a request on that release.
- A disconnection can shrink Settings between two presses on “End the
  agent”. Keep the second press from closing Settings and exposing the
  conversation. Ignore a backdrop press starting less than 500 ms after
  a primary press began on that End button in this opening of Settings.
  Measure both starts, even for a long second press. An ignored backdrop
  press does not extend the gap. From 500 ms on, apply the usual
  [outside click rules](moving-around.md#closing-by-a-click-outside).
  A press that carries out a confirmation has a separate
  [rule for repeats](moving-around.md#a-second-press-in-the-same-place)
  when Settings comes back into view. If a confirmation disappears
  before release, Cancel, Close and Apply in Settings also check
  [where the press began](moving-around.md#pressing-a-button).
  Escape works as usual.
- Leave focus on a surviving control. If the focused button or the opener
  of a closing confirmation is gone or cannot take focus, focus the
  Settings heading while Settings is on top. A change of state never
  moves focus to Delete.

Open the usual Delete confirmation above Settings with Cancel focused.
The [wait before confirming](moving-around.md#pressing-a-button) applies to Delete.
Cancel or Escape closes just the confirmation and returns focus to its
opener if usable. Keep the existing rules for changes during confirmation.
Only an explicit confirmation can send the request. Keep Settings and the
draft while waiting, on refusal and when the outcome is unknown. Show the
usual refusal note inside Settings and keep Delete disabled after
`unknown_agent` until a later connection lists the agent again.
When deletion closes the conversation, close Settings with it and discard
the draft, even if another operator deleted the agent. Follow the
[focus rule](moving-around.md#where-the-focus-goes) after closing.

## Words

Reuse the field labels, Cancel, Close, the move count, its advisory note and
the permission warning.

| Use | English | Japanese |
| --- | --- | --- |
| Open | Settings | 設定 |
| Heading | Settings for {name} | {name} の設定 |
| Empty choice | No change | 変更しない |
| Current reported value | Current: {value} | 現在の値: {value} |
| Submit | Apply | 反映 |
| Choices unknown | The effort levels available for this model are not known yet. | このモデルで使える推論レベルがまだ分かりません。 |
| Selection cleared | The selected effort is not offered for this model. | 選んだ推論レベルは、このモデルでは使えません。 |
| Accepted request | Accepted | 受け付け済み |
| Unsent group | Not sent | 未送信 |
| Model report timed out | The switch to the new model cannot be confirmed yet. Wait a little, then press Apply again. If the model does not switch, select a model again. | 新しいモデルへの切り替えをまだ確認できません。少し待ってから、もう一度「反映」を押してください。切り替わらない時は、モデルを選び直してください。 |
| Connection not live | Settings can be applied when the connection returns. | 再接続すると設定を反映できます。 |
| Reset under way | Settings can be applied when the session switch is finished. | セッションの切り替えが終わると、設定を反映できます。 |

## Checks

### Stopping, restoring and deleting

Use Chrome at 360, 390, 1280 and 1440 px in both languages and colour
schemes, with state reports every 500 ms. Include touch and keyboard.
Use [controlled timestamps](moving-around.md#checks-for-button-presses)
for the exact boundary.

| Case | Expect | Negative control |
| --- | --- | --- |
| Known offline agent before the desk list, then a viewer or an unknown agent state | Operator can open Settings on both layouts and still use the conversation controls after closing it | No pair for a viewer or an uncertain state |
| Accept End, then report disconnection with focus on End or in a draft field | Switch only on the report. Heading takes lost focus, field keeps its focus | No dismissal, lost draft or focus on Delete |
| Use an agent with model fields in a tall window (1440 × 900). Press End and disconnect before confirming. Verify that the first press now lies outside Settings, then press there at 499 ms and release after 500 ms. Separately press outside at 200 and 500 ms from End | No send. Settings stays open before the boundary. At 500 ms it closes only if otherwise dismissible | Count a second press still inside Settings as a pass, check release time, restart the gap on a miss or ignore an unsaved draft |
| Try Escape during the gap. Click outside immediately after a press in another field, another dialog and a reopened Settings | Ordinary dismissal rules apply | Suppress all outside clicks or carry the gap to another opening |
| At 360, 640 and 641 px in English and Japanese, also with double the text size, scrolled to the top and to the end, switch from End to Restore and Delete. Compare the rectangles on the screen before it and on the first picture after it | Labels fit. Delete does not meet the former End button | Only stack the buttons and leave the scroll position to the browser |
| Lose a host while focused on Restore, then try a missing or cut host list | Same focus and matching description. Delete still asks. Listed host permits one explicit restore when ready | No restore while blocked or on host return |
| Cancel Delete or press Escape with a draft, then reopen and reconnect the agent | Cancel has initial focus and returns to Delete. Reconnection closes the confirmation and returns to the heading | No deletion, draft submission or focus on a replacement action |
| Try a duplicate while waiting, then refuse with `forbidden` or `unknown_agent`, or lose the reply | One request for the named id. Settings shows the note and keeps the draft. Of the two refusals, only `unknown_agent` blocks retry | No dismissal on refusal or uncertainty alone |
| Delete the agent here or elsewhere with a draft open | Settings closes with the conversation and drops the draft | No draft submitted or left open |
| Try End while connected, then Restore and Delete after disconnection during Apply or Reapply | The fieldset blocks all three actions | No additional request or confirmation |

### Settings changes

| Case | Expect | Detects |
| --- | --- | --- |
| Apply model B and effort; the model is accepted but its report times out, or the request is unconfirmed. Apply again while the agent still reports A, even though A offers the level | Effort stays unsent until B is reported or the operator selects A without resending the model | Effort sent for the wrong model after the model request leaves the draft |
| Draft a desk with a failed preview and a partial permission, then set those choices to No change | Only the remaining valid group is sent | A failed or partial group traps the draft or sends stale fields |
| Apply an ordinary permission or Reapply; try to close during Reapply, then reopen while the agent still reports an older revision | Cannot dismiss Reapply in flight; older revision cannot be reapplied in the same session and connection | Dismissal in flight or a lost accepted revision |
| Request permission with the same values as the in-force report while a different change waits | The new patch is sent; after acceptance during a recovery block, Settings stays open with the resend advice | A pending change cannot be replaced, or the advice disappears |
| Keep Settings open through an unconfirmed request and a failed switch; also open with a launch note or a session switch pending | Agent notes and reports appear once in the visible dialog, including usable links, then return to the conversation on close | Cause or link hidden behind the dialog, or duplicate notices |
| Change several groups, leave one untouched, press Apply twice | Changed groups are sent once, in order; all accepted closes the dialog | Duplicate requests or unchanged group sent |
| Apply model and effort while idle; receive a fresh matching pending model with the level offered | Send the level once before a turn is required | Regression to waiting for model application |
| Apply model and effort; receive the old sequence, a new name or a sparse report, then a fresh compatible report | Wait for the fresh state; an old switch error does not stop Apply | Identifying a report by object identity or using stale state |
| Choose a level first, then change model | Keep it if offered, clear it if incompatible and hold it if unknown | Unneeded clearing or an invalid level sent |
| Connection or session changes during the model wait | Stop with unsent groups; a later Apply uses the new live state | Continuation on a stale report |
| Refuse one group after accepting another; separately lose the reply for a mode | Show only the latest submission, including the requested mode; outside click retains those results | Lost partial result, duplicate change or an accidental dismissal |
| Change the selected desk, rooms snapshot or connection while previewing or sending | Fetch fresh counts and ignore late results; a preview invalidated during Apply leaves the move unsent | A stale confirmation authorizes a move |
| Refuse the last of several groups in a low window or on a phone | The row with the reason is in view | A reason below the edge of the window |
| Cancel a session confirmation, press Escape in it, or have the switch refused or accepted | Focus on the button that opened it, and on the results area only when accepted | Focus on an empty area |
| Accept a move after the session changed or the conversation was left | The number of closed conversations is told once | A count that nothing else shows is lost |
| Somebody else moves the agent to the drafted desk; the drafted desk is deleted; the agent goes away with a model drafted; the connection is lost with a move drafted | No change; an unknown desk; the name of the model; no notice that counts are being asked for | An internal ID, or a notice of a request that is not made |
| Use mouse, keyboard and touch at 360 px and a wide window, in both languages and schemes | Readable dialog; recovery opens at permission; phone opens even offline; focus returns across width changes | Inaccessible choices, lost focus or missing offline facts |

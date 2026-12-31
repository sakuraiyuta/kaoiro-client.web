---
title: Waiting cards in a conversation
description: Open an agent's existing waiting cards where its conversation is read.
status: draft
last_updated: 2027-01-01
---

# Waiting cards in a conversation

Let the operator open an agent's waiting card without leaving its conversation.

## What opens

Use the same waiting entries as the two waiting lists, in their order after
filtering for this agent and for these kinds.

| Waiting entry | Opens |
| --- | --- |
| Tool permission | The same permission card, including any session offer |
| Question from a tool that holds the turn open | The same tool question card |
| Operator question awaiting the operator, whether it stops the agent or is for later | The same [operator question dialog](later-questions.md#the-dialog) |

An unreadable request, permission recovery, an action mark, an error and a
question waiting for the agent's reply get no entry here. Permission recovery
continues through [Settings](permission-recovery.md). A viewer sees the agent's
state. The controls, question text and permission details are operator-only.

Opening selects the same card in the existing workspace or question store.
It makes no request, adds no history entry and does not open a card on arrival.
Only the card has answer controls. Drafts, eligibility, session approval and
outcomes are shared with the waiting lists. In both kinds of card, omit the
link to the conversation if it is already open and keep Close on the right.

## Allowing a request without seeing what it would do

This section belongs to the permission card wherever it is opened.

The input of a request can be too long to be sent (`truncated: true`), or missing. The
[contract](https://github.com/sakuraiyuta/kaoiro/blob/1027267cb08b417b7ebe5af274205a48263e8781/docs/reference/protocol/permission-requests.md#truncated-requests)
says that such an input must never be taken for what the tool would get, that a client says so,
keeps Deny, and offers Allow only after the operator states, for this request, that they accept to
allow it unseen. The statement starts empty for each request and is not sent.

**A request is _unseen_** if any of these is true, whatever the others say:

| | Form | From where |
|---|------|------------|
| a | `truncated` is there and is not `false` | Every engine, when the input is too long |
| b | `input` is absent or no object | A wrapper that dropped it |
| c | `input` has `kaoiro_input_unavailable` or `kaoiro_input_omitted` at its top level | Antigravity. The first comes without `truncated`, also from the present wrapper; the second did in older ones |
| d | `tool_call_id` is the only field of `input` | Muse and Grok, when the input was not reported. It comes without `truncated` |
| e | The tool is `codex:file_change` or `codex:subagent:file_change`, and `changes` is no list with an entry, or `changes_unavailable` is there | Codex, when the wrapper has no record of the change |
| f | The tool is `codex:command_execution` or `codex:subagent:command_execution`, and there is neither text in `command` nor in `network.host`. With `kind` `writeStdin`, a `command` that does not begin with `write_stdin --session-id` and go on after the number | Codex, for a request that names neither, or that does not say what it writes to a running command |
| g | The engine of the agent is `opencode`, and `input` has no field | OpenCode, when the input was not reported |

A call without arguments also has form d or g and cannot be told apart, so it asks for the statement
too. In e and f, the names of the tools count: the same fields in the input of another tool mean
nothing. Codex asks for the use of a network with `network` in place of the command, so that
one is complete. It asks for writing to a running command with that text at the end of `command`. The other fields (`reason`, `cwd`, `kind`, `grant_root`, `item_id`, `approval_id`) say
why or where, and not what. `command_actions` is a reading of the command and never comes without it.
From any other engine, an empty object is a complete input: it has no arguments. So is one with `kaoiro_input_mismatch` next
to `kaoiro_input`: it shows what would run.

**Where requests are made.** These are all the places in the wrappers of kaoiro at
[d21fd8c](https://github.com/sakuraiyuta/kaoiro/tree/d21fd8cd/wrapper) that ask the operator, with
what can be missing. Look through them again when a new engine or a new kind of request comes.

| Place under `wrapper/` | What can be missing | Form |
|---|---|---|
| `agent-common/src/permission.ts`, `decide`: every request passes here | The input, when it is over the limit | a |
| `claude-code/src/host.ts`, `#canUseTool` | Nothing more. The input is passed on as it came | |
| `codex/src/app_server_approval.ts`, `dialogInput`, file change | The changes: no record of the item, or an empty one | e |
| The same, command | The command and the network: the request may leave out both. The text for a running command: Codex 0.180.0 puts it into `command`, by its source (`codex-rs/core/src/tools/approvals.rs`; no request of a running Codex was captured), and the wrapper checks nothing | f |
| `antigravity/src/permission_relay.ts`, `relayInput` | An input that is no object, or that does not fit with its marks | c |
| `muse/src/permission_display.ts`, `permissionDisplay` | An input that was not reported, is out of date or contradicts itself; one that was too large | d; a |
| `grok/src/host.ts`, the answer to `session/request_permission` | An input that is no object | d |
| `opencode/src/host.ts`, `#permission` | An input that is no object | g |
| `agent-common/src/approval_gate.ts`: the tools of kaoiro itself, on every engine that has them | Nothing more. The input was checked before, and an empty one is whole | |

When an engine gives a call no title, its wrapper names the tool "grok tool", "muse tool",
"antigravity tool" or "OpenCode tool". If the input is there, such a request is not unseen.

**Limit.** The client knows only these forms. A part of an input that an older wrapper left there
without any mark looks like a whole one and is shown as one.

One function decides whether a request is unseen, from the request as it arrived. The card, the test
whether it can be allowed, and the store all use its answer. None of them has a test of its own.

The card of an unseen request has, in this order:

1. What is wrong: the input is too long to be shown (a, or `kaoiro_input_omitted`), or it did not
   arrive (every other form). In bold. It
   is never behind a fold or a mark.
2. If something arrived all the same, that input, under a heading that says it is not what the tool
   would get. The usual heading "What it would do" is not used.
3. The field for a message, where the engine takes one.
4. The checkbox with the statement.
5. Allow and Deny, as on every permission card: both Plain, neither pushed.

- Deny can be used at any time under the ordinary rules, with and without the statement.
- Allow is disabled until the box is checked. Checking changes its label, so that the press itself
  says what is allowed. Checking sends nothing.
- **Three places refuse it on their own:** the button, the function of the store that sends a
  decision, and the test whether a card can be allowed. The store gets the statement as an argument
  and sends no `allow: true` for an unseen request without it. No other control of the client
  allows a request: neither a list nor a notification.
- The statement is no draft, and it is kept apart from the choice to remember. The box is empty each
  time the card is opened, each time it becomes answerable again after a refusal or a missing reply, after a reconnect, and when the content of
  the request changes, also when it changes back to what was checked before. The content is `input` and
  `truncated` as they arrived, not what the card makes of them. The store compares the same. During sending and after
  `ok` the box and the label show what went out, disabled.
- A second press where the button that opened the card was does not check the box
  ([a second press in the same place](moving-around.md#a-second-press-in-the-same-place)).
- The choice to [remember an approval](session-tool-approvals.md) is never there for an unseen
  request, also not after the statement. An answer allows this one call.
- The decision that is sent is the ordinary one: `allow: true` and no `remember`. Nothing in it tells
  that it was unseen.
- The card has no link to the bundled dashboard, which shows no more of it.
- A request without a request id or a tool name stays one that cannot be shown here. It has no card
  and no Allow.

| Use | English | Japanese |
| --- | --- | --- |
| Too long | This request is too long to be shown. You cannot see here what the tool would do. | この依頼は長すぎるため、表示できません。ツールが何をするかは、ここでは確認できません。 |
| Did not arrive | What the tool would do did not arrive. You cannot see it here. | 実行内容が届いていません。ツールが何をするかは、ここでは確認できません。 |
| Heading of what arrived | What arrived. This is not what the tool would get | 届いた内容 (実際の実行内容とは異なります) |
| Checkbox | Allow it, knowing that I have not seen it | 中身を見ていない事を承知で、許可する |
| Allow, checked | Allow this once without seeing it | 内容を見ずに今回だけ許可 |
| Allow, not checked; Deny | Allow this once; Deny | 今回だけ許可; 許可しない |

The box is a native checkbox. Its `aria-describedby` points to the first line of the card, so a
screen reader gets the reason with the statement. The whole label is the target. Where the
pointer is coarse, it is at least 40 pixels high, like every label of a checkbox. It wraps at 360 pixels. The order of Tab is the message, the box, Allow, Deny. The first focus
stays on the title.

## Placement and words

At 360 px and in a wide window, use the row immediately above the composer,
where Stop the current work goes. There is no reserved space. Keep Stop at the
left end and the button that opens waiting cards at the right end, whether one
or both are present. When a single permission replaces Stop and when Stop
returns, preserve the row height and the composer's position. The row can grow if it also shows the result of
asking the agent to stop. When reading earlier entries, keep the entry being
read at the same offset from the top of the log. When following the end,
keep the newest entry in view. State labels continue to wrap in the header. When the
conversation itself needs to scroll, this can also move the composer on the
screen.

A question for later can appear alongside Stop. Keep both buttons in the
same row. Stop and the full answer labels may wrap. The short English
"Answer" stays on one line. When a question arrives
during idle and there is room to shrink the log, its new row takes space
from the bottom, with the same rules for reading and following the end. For
a disconnected agent, the row is above the note and any Restore button.

| Control or title | English | Japanese |
| --- | --- | --- |
| One tool permission | Answer the permission request | 許可に答える |
| One question | Answer the question | 質問に答える |
| Two or more entries | {n} waiting | 対応待ち {n} 件 |
| List title | Waiting from {name} | {名前} の対応待ち |

On a narrow window in English, the button for one request reads "Answer" and
uses less horizontal padding to clear Stop's former position. Its full name
is kept for screen readers. Show the count without truncation and
keep a target at least 40 px high. Use the Forward button from [look](look.md).
If any offered entry stops the agent,
draw the red square without text and append the waiting list's word for
Stopped (停止中) to the accessible name. For a question for later use the
waiting list's attention mark.

One entry opens its card directly. Two or more open the existing dialog
component with a list in waiting-list order. Name each request the same way
as in the waiting list and give it a button that only opens its card. This
dialog opens at its heading, with Close and dismissal by Escape or a click
outside. Choosing a card closes the list first. A live change to one entry
leaves the list open. A confirmed change to zero closes it. Loss of connection
retains the last list. While a new question list is pending, keep its last entries
visible in the chooser and let them be opened again once the new list arrives.

## While a card is open

The card opens above the conversation and starts at its title. The conversation
log and composer keep their places. The conversation and page behind the card
take no clicks while it is open. The page uses the same scroll behaviour as
behind other dialogs. Escape dismisses only the top dialog. A click outside
follows the card's [existing dismissal rule](moving-around.md#closing-by-a-click-outside).

After an answer the card stays open with its existing result. If focus was on
an action that becomes disabled or is removed, follow the
[focus rule](moving-around.md#where-the-focus-goes) for the top dialog. This also
applies to cards opened from a waiting list and to the operator question
dialog. Closing the card or list returns focus to the conversation button
if present, including a replacement for the original button, or to the
conversation heading if it is gone.

If a live update settles the request elsewhere, the entry goes away and the
open card shows its existing ended state with sending unavailable. An unseen
or changed request follows the existing rules for that card. If the link is
lost, keep the last view and draft with the existing offline notice and no
sending. The new live state decides whether the request can still be answered.
Nothing is sent again on reconnect.

Loss of the operator role closes and clears the list and both kinds of card,
from either entry point. Regaining it opens nothing. Leaving the conversation
or deleting its agent closes any list or card opened from that conversation.

## Bundled dashboard

Comparison with kaoiro's bundled dashboard at
[develop e2e7229](https://github.com/sakuraiyuta/kaoiro/commit/e2e72299fdaa318283d1cdce56a73c0c2e510e9b).

| | Bundled dashboard | This client |
| --- | --- | --- |
| Tool permission and tool question | Answer in an expanded panel between the log and composer. It can be collapsed | Open the shared card with a button |
| Permission with truncated input | A checkbox enables Allow. The input that arrived stands under "input" | [The same](#allowing-a-request-without-seeing-what-it-would-do), and the label of Allow changes. What arrived has a heading that says what it is not |
| Permission without its input that is not marked as truncated | Allow is available at once | Treated like a truncated one in the [forms that are known](#allowing-a-request-without-seeing-what-it-would-do) |
| Operator question for later or that stops the agent | Answer in the shared drawer outside the conversation | The same existing question dialog can also be opened from the agent's conversation |
| Viewer and recovery | Waiting state only for a viewer. Recovery has its own guidance | Waiting state only for a viewer. Recovery is in Settings |

## Checked

| Area | Acceptance checks | Negative control |
| --- | --- | --- |
| Entries and role | Open each kind from both places. Include simultaneous kinds, another agent and each excluded kind. Open as a viewer, then lose and regain the operator role with a list or card open | Show a control to a viewer, mix in another agent or reopen a stale card |
| Same path | Draft in one place and reopen from the other. Compare request body and count, including a session offer, a duplicate press, a refusal and an unconfirmed send | Send from the entry button or change the action sent by either entry point |
| Unseen request | `truncated` true with no input, with an input and with a notice in it. Without `truncated`: no input; an input that is no object; `kaoiro_input_unavailable` with and without `tool_call_id`; `kaoiro_input_omitted`; `tool_call_id` alone; `false` and `null` as the values of the two marks. Codex, for the agent and its helper: no changes, `null`, an empty list, `changes_unavailable`; no command, with and without `network`. OpenCode with an empty object. For each: the words, Deny at once, Allow before and after the box, body and number of requests, no `remember` also if an offer comes with it. Call the store without the statement. Close and open again, refuse, no reply, reconnect within one update, change only `truncated`, also from one value to another that means the same; one text as `input` to another; content A then B then A under one id, lose and regain the role: the box is empty each time. A complete request has no box: `tool_call_id` with another field, an empty object, `kaoiro_input` with `kaoiro_input_mismatch`, changes, a command, a network, the fields of Codex under another tool. The box is described by the reason | Enable Allow without the box; check only in the button and call the store; keep the box over a reopening; show what arrived as "What it would do"; treat a missing input as complete; leave out each form alone; compare what the card shows and not what arrived; leave out the description of the box |
| Focus | Open the card at 360 and 1440 pixels: the ring around the heading covers no line below it | Leave the lines where the ring reaches |
| Layout | At 360 × 575 and 1440 × 900, including a conversation resized to 400 px, use both languages and a two-digit count. Check the log when reading earlier entries and when following its end, with a composer draft through working → permission-waiting → working. Check Stop and the waiting button alone and together. Read Answer in a 360 px English list | Place Stop and the waiting button at the same edge, split Answer, move the composer in the one-for-one switch, or lose the reading offset |
| List and focus | Open with two or more entries. Check two → one → zero, a reconnect before questions arrive, and losing the role. Use Tab, Shift+Tab, outside clicks and Escape. Check focus on opening, when an answer disables or removes the focused action, and when closing with, without or after replacing the opener | Treat a pending list as empty, let Escape dismiss two dialogs, or leave focus on the page body after sending |
| Live changes and navigation | Settle elsewhere, replace content, lose the link and rejoin with the same or a settled request. Compare against the waiting-list card. Leave by browser Back or delete the agent with the conversation card open | Send for a settled request or keep the conversation card open after leaving |

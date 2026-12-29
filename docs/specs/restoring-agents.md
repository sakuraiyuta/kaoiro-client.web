---
title: Restoring agents together
description: One confirmation for the offline agents of one desk or all desks.
status: draft
last_updated: 2026-12-30
related_specs: [starting-agents, places, connection]
---

# Restoring agents together

After a host goes down, the operator can bring its agents back without
visiting each one. Keep [Restore for one agent](starting-agents.md#restore)
unchanged. There is no group deletion, session reset, change to the
server or automatic restore when a host returns.

## Where and who

Use the same [button](places.md#controls-of-a-desk) for both scopes.
Show it only to an operator with at least two known offline agents in
scope, including agents whose hosts are away. Enable it only while live.

- At a desk count its members. On the list count across desks, including
  the lobby as the last group. No separate button for the lobby.
- Follow page order, desk by desk, disconnected seats first, then agents
  known only by name. Require a known room and membership. Count each id
  once. Require `connected(...) === false` for both kinds. Omit deleted
  agents and those missing from a cut state list. Keep the warning about
  incomplete lists. The server decides whether a session can be restored.

## One confirmation

Focus the [dialog title](places.md#dialogs-of-these-controls), which says
the scope. Name the desk or group the rows by desk on the list. Use the
usual desk labels. Label each checkbox with the agent's name, adding the
id for equal names. Keep the initial ids, grouping and order. No new rows.
Show the effect of Restore (`launch.restoreHint`) before confirmation.
No standing explanation beside the button.

Check all available rows at first. Show the reason beside each disabled
row. Remember each choice while the host or the client is disconnected
or the lists are unknown. Disable unavailable rows and leave them out of
the count. When available, they regain their previous choice. A row
unavailable from the start needs an explicit check.

Require an active connection and at least one checked, available row.
A fold or width change keeps the dialog and choices. Cancel or Escape
before confirmation sends nothing. A [click outside](moving-around.md#closing-by-a-click-outside)
does nothing.

### Previous requests

- While a failed **start** note remains, disable the row to preserve
  [the choice to start again](starting-agents.md#after-a-start). This
  takes precedence over the expiry of the wait below.
- Follow `canAsk` while a reply is pending or its outcome is unconfirmed.
  For the latter say that the note must be closed before choosing again.
- For this group action only, also exclude an agent whose start or
  restore was passed on to the host. This wait ends as soon as a minute
  has passed since the reply (`quiet`), the client loses its connection
  (`lost`), the host reports failure or the operator closes the note.
  A host disappearing alone does not set `lost`. A host reporting a start
  does not establish a connection.

## Sending

Confirm once. Freeze only the checked, available ids. Disable a second
submission and say what closing will stop. Bind the run to the channel,
page and login at confirmation. Before each send check these, the
operator role and the row against the current lists.
On the list of desks, a move within scope
changes neither selection nor eligibility. At a single desk, a request can
still reach an agent elsewhere if the page has yet to learn of the move.

Call `Launches.ask("restore", id, hostOf(id))` once for each eligible id
in order. Have it return the server outcome, distinguishing a call that
sent nothing. Await the reply before the next call. Host work may overlap.
Only `restore` with `agent_id` is needed. No conversation query or retry.

| Change | While choosing | While sending |
| --- | --- | --- |
| Agent connects | Uncheck and disable | Skip it and continue |
| Agent deleted, or moved away in a single-desk run | Uncheck and disable | Skip with the reason and continue |
| State or membership unknown, host unavailable, or a previous request blocks the row | Disable and explain. Distinguish an absent host from a list missing or cut short | Skip with the reason and continue |
| A row becomes available | Restore its choice | Never add a row to the selection or revisit one skipped |
| Ordinary refusal such as `no_session`, or host failure | Follow the rules above | Continue with the next agent |
| Client connection lost or replaced | Keep the dialog and choices. Wait for fresh lists before sending | Stop, even if reconnected before the reply |
| Close, Escape, page left, role lost or login ended | End the confirmation | Stop before the next request, even after a late reply |
| No reply or `forbidden` | n/a | Stop. An unconfirmed change replaces the connection |

Close after the last reply or a stop. Never wait for the host, recall
a sent request or resume a stopped run.

## One paper per run

Above the page show **one paper per run** while anything remains. Count
requests awaiting a reply or connection on the first line. Below it
show one row per problem
in the original order, with name and reason. Keep these out of the count:

- refusal, host failure, deletion, silence after a minute, loss of
  connection or an unconfirmed reply,
- unavailable at confirmation, skipped later or left unsent by a stop.
  Give the reason at the time. Omit agents deliberately left out.

Omit agents already connected and drop rows once connection is known,
including skipped agents and later connections after refusal. This rule
is for this paper only. A refusal of an individual restore still stands.

The count opens the individual
[notes](starting-agents.md#what-is-known-after-a-request) if any, even
at zero. Keep the remedy for `already_running` there. Keep reply, report and
connection distinct, even for an early report or one from another request.
One Close button on the paper dismisses its unsent rows and all its notes except
those still awaiting a server reply. A new request replacing a note belongs
only to its own run. Losing the role or login clears the notes.

Announce the end of sending once in a status region already present before
the dialog closes. Do not announce each row or count change separately.

## Words

Use the first line for both buttons and the next two for the titles.
Reuse the effect, host, deletion, refusal and close messages.

| English | Japanese |
| --- | --- |
| Restore offline agents | 未接続のエージェントをまとめて復元 |
| Restore offline agents at this desk | この机の未接続のエージェントをまとめて復元 |
| Restore offline agents across all desks | すべての机の未接続のエージェントをまとめて復元 |
| Restore selected agents | 選んだエージェントを復元 |
| This agent is connected. | 接続済みです。 |
| No longer at this desk. | この机から移りました。 |
| Cannot confirm the desk or connection. | 机か接続状態を確認できません。 |
| Still waiting for a previous request. | 前の依頼の結果待ちです。 |
| The outcome of the previous request is unknown. Close its note to select this agent. | 前の依頼の結果が分かりません。お知らせを閉じると選べます。 |
| This agent failed to start. Check the start note. | 起動できませんでした。起動のお知らせを確認してください。 |
| Sending. Closing stops the remaining requests. | 送信中です。閉じると残りの依頼は送りません。 |
| Finished sending requests. | 依頼の送信が終わりました。 |
| Sending stopped. | 送信を中止しました。 |
| Restore requests in progress (N) | 復元の依頼中 (N 人) |
| Agents not yet asked to return | まだ復元を依頼していないエージェント |

## Checks

- Both scopes, lobby, equal names, both kinds of agent, cut lists, unknown
  hosts, zero to two agents, none available, viewer, cancel and outside
  click. Check focus, labels and folding in both layouts and languages.
- Lose and regain a host and the client connection while choosing. Keep
  checks and exclusions. A newly reachable row starts unchecked. No new
  agent joins when it goes offline. Check moves in both scopes, failed
  starts, unanswered requests and each way the extra wait ends.
- Hold the first reply, change the next row as in the table, then release
  it. Assert the exact ordered calls. Check double press, ordinary refusal,
  `forbidden`, no reply, leaving and returning, role loss and late replies.
  Close mid-run: no next call, unsent names with reasons, sent notes kept.
- Reverse report and reply order. Check late failure and individual
  remedies. Connection removes skipped and refused rows from the paper
  but leaves an individual refusal. Run twice, also while old notes
  remain. Restoring the lead keeps the lead.
- Ask for 46 agents, lose the host, wait a minute and regain it. All are
  selectable again. For silence and for client disconnection, check one
  paper, visible reasons and one Close. Keep replies still pending. Check
  one announcement and the presence of its region before closing.
- Negative controls, each detected separately: send an unchecked id,
  omit the await, the host, channel or closed-dialog check, ignore
  `forbidden`, remove `quiet` from the expiry rule, treat acceptance as
  connection, or add a live region per row.
- Before landing, run once with two or three agents on a disposable real
  server. The host may be a stand-in. Send nothing to production.

The estimated source change is about 230 lines including both languages.

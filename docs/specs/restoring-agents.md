---
title: Restoring agents together
description: One confirmation for the offline agents of one desk or all desks.
status: accepted
last_updated: 2027-01-02
related_specs: [starting-agents, places, connection]
---

# Restoring agents together

After a host goes down, the operator can bring its agents back without
visiting each one. Group and individual restores share the
[same wait](starting-agents.md#waiting-for-a-restore). There is no
group deletion, session reset, change to the server or automatic
restore when a host returns.

## Where and who

Use the same [button](places.md#controls-of-a-desk) for both scopes.
Show it only to an operator with at least two known offline agents in
scope, including agents whose hosts are away. Enable it only while live.

- At a desk count its members. On the list count across desks, including
  the lobby as the last group. No separate button for the lobby.
- Follow page order, desk by desk, disconnected seats first, then agents
  known only by name. Require a [known desk](connection.md#state). Count each id
  once. Require `connected(...) === false` for both kinds. Omit deleted
  agents and those missing from a cut state list. Keep the warning about
  incomplete lists. The server decides whether a session can be restored.

## One confirmation

Focus the [dialog title](places.md#dialogs-of-these-controls), which says
the scope. Name the desk or group the rows by desk on the list. Use the
usual desk labels. Label each checkbox with the agent's present name, adding
the id for equal names, also when they become equal while the dialog is
open. While no list has the agent, use its name from the opening, always
with the id. A new name changes only the label: a choice stays with its
id, and the confirmation goes on, since a restored agent can be ended
again. Keep the initial ids, grouping and order. No new rows.
Show the effect of Restore (`launch.restoreHint`) before confirmation.
No standing explanation beside the button.

Initially choose everyone except agents with an open start note who
have never connected. A check means both chosen and available now,
except that rows already asked in this run stay checked until sending ends.
Show other unavailable rows unchecked with the reason. They cannot be changed
but keep their choice and keyboard focus. Even a host absent at opening
can bring back the check when it connects. Remember explicit exclusions.
Show the number of checks on the confirmation button. Dim the checkbox
for an unavailable agent unless its focus ring is visible. Keep the
reason legible.

Require an active connection and at least one checked, available row.
A fold or width change keeps the dialog and choices. Cancel or Escape
before confirmation sends nothing. A [click outside](moving-around.md#closing-by-a-click-outside)
does nothing.

### Previous requests

- While a **start** note remains for an agent that has never connected,
  disable the row to preserve
  [the choice to start again](starting-agents.md#after-a-start).
- Follow `canAsk` while a reply is pending or its outcome is unconfirmed.
  For the latter say that the note must be closed before choosing again.
- An agent whose [restart](starting-agents.md#the-wait-after-a-restart) was accepted waits in
  the same way, with the words for a restart.
- For a restore accepted before this run, follow the
  [same wait and words](starting-agents.md#waiting-for-a-restore)
  as for one agent. Keep the row and its choice, exclude it from the
  count and recheck before sending. Keep “Asked.” for this run's own
  requests. A skipped row on the paper still gives the reason at the
  time. Closing that paper cannot make the agent available sooner.
  When skipping a restore still awaiting connection, move its open note
  to the new paper. Show a later host failure there.

## Sending

Confirm once. Freeze only the checked, available ids. Disable a second
submission and say what closing will stop. Keep the confirmed count on
the button throughout sending. Mark each row as asked as soon as its
request goes out, including while waiting for its reply. Keep the reason
on rows blocked by an earlier request. Bind the run to the channel,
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
| Agent connects | Disable the row | Skip it and continue |
| Agent deleted, or moved away in a single-desk run | Disable the row | Skip with the reason and continue |
| State or desk unknown, host unavailable, or a previous request blocks the row | Disable and explain. Distinguish an absent host from a list missing or cut short | Skip with the reason and continue |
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
show one row per problem in the original order, with name and reason.
Use present names. Include the id for equal names on the paper, in the
problem rows and in the notes that the count opens. Name an agent that no
list has now as it was known for this run, always with the id.
Keep these out of the count:

- refusal, host failure, deletion, silence after a minute, loss of
  connection or an unconfirmed reply,
- chosen but unavailable at confirmation, skipped later or left unsent by a stop.
  Give the reason at the time. Omit agents deliberately left out.

Omit agents already connected and drop rows once connection is known,
including skipped agents and later connections after refusal. Remove the
group's refusal note too. A refusal of an individual restore still stands.

The count opens the individual
[notes](starting-agents.md#what-is-known-after-a-request) if any, even
at zero. Keep the remedy for `already_running` there. Keep reply, report and
connection distinct, even for an early report or one from another request.
One Close button dismisses only the problem rows and their notes.
Keep everyone in the count so that later failures can still be shown.
Each agent has only its latest row. A new run handling that agent or a
new individual request removes its old row, even one left unsent.
Remove a paper with neither pending requests nor problems. With problems
but none pending, use the group title instead of a zero count.
Losing the role or login clears the notes.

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
| Restore 1 selected agent / Restore N selected agents | 選んだ N 人のエージェントを復元 |
| This agent is connected. | 接続済みです。 |
| No longer at this desk. | この机から移りました。 |
| Cannot confirm the desk or connection. | 机か接続状態を確認できません。 |
| Still waiting for a previous request. | 前の依頼の結果待ちです。 |
| The outcome of the previous request is unknown. Close this dialog and then the note to select this agent. | 前の依頼の結果が分かりません。この画面を閉じ、お知らせを閉じると選べます。 |
| A note about its start is still open. | 起動のお知らせが残っています。 |
| Asked. | 依頼しました。 |
| Sending. Closing stops the remaining requests. | 送信中です。閉じると残りの依頼は送りません。 |
| Finished sending requests. | 依頼の送信が終わりました。 |
| Sending stopped. | 送信を中止しました。 |
| Restore requests in progress (N) | 復元の依頼中 (N 人) |
| Restoring agents together | まとめて復元 |
| Not asked: sending was stopped. | 送信を中止したため、依頼していません。 |

## Checks

- Both scopes, lobby, equal names, both kinds of agent, cut lists, unknown
  hosts, zero to two agents, none available, viewer, cancel and outside
  click. Check focus, labels and folding in both layouts and languages.
- Lose and regain a host and the client connection while choosing. Keep
  choices and focus when the focused row loses its host. Check the
  count and ids when an initially absent host returns before or after
  confirmation. No new agent joins when it goes offline. Check moves in
  both scopes, failed starts, unanswered requests and each way the
  restore wait ends. A newly started agent that connected and then
  disconnected is immediately selectable even with a start note.
- Rename a chosen and an excluded agent, exchange two names and make two
  equal, while choosing and while sending, in both scopes. Labels and ids
  follow. Choices and the ids of the calls stay. Rename and then delete an
  agent in the queue, and one on the paper, while another agent takes its
  old name: each is shown with its id. Make two pending agents equal and
  let one fail: both ids in the opened notes, the same id in the problem
  row. The note of an individual request stays as it is.
- Hold the first reply, change the next row as in the table, then release
  it. Check the confirmed count and which rows say “Asked.” while sending.
  Assert the exact ordered calls. Check double press, ordinary refusal,
  `forbidden`, no reply, leaving and returning, role loss and late replies.
  Close mid-run: no next call, unsent names with reasons, sent notes kept.
- Reverse report and reply order. Check late failure and individual
  remedies. Connection removes skipped and refused rows from the paper
  but leaves an individual refusal. Run twice, also while old notes
  remain. Check that a late failure after skipping a pending individual
  or group restore appears on the new paper. Replace unsent rows by a
  group and by a single restore.
  Restoring the lead keeps the lead.
- Ask for 46 agents, lose the host, wait a minute and regain it. All are
  selectable again. In a separate run, accept all at the same instant
  and reconnect the client at 59,999 ms with all agents still offline.
  None is selectable until the original minute ends, even after closing
  the problems. For silence and for client disconnection, check one
  paper, visible reasons and one Close. Keep pending requests, then
  report a late failure. Check the empty paper disappears. Check
  one announcement and the presence of its region before closing.
- Negative controls, each detected separately: keep the names of the
  opening, compare those for equal names, omit the id of a deleted agent
  or in the opened notes, send an unchecked id,
  omit the await, the host, channel or closed-dialog check, ignore
  `forbidden`, remove the one-minute limit, treat acceptance as
  connection, or add a live region per row.
- Before landing, run once with two or three agents on a disposable real
  server. The host may be a stand-in. Send nothing to production.

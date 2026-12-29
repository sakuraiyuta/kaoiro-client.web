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

- Put the button below the seats before the individual controls, outside
  their fold even on a phone. On the list put it by the heading of the
  desks, inside “Actions and order” up to 640 pixels.
- Only for an operator with at least two known offline agents in scope,
  counting those whose hosts are away. At a desk count only its members.
  On the list include the lobby as the last group. No separate button
  for the lobby. Enable opening only on a live connection.
- Use the order on the page, desk by desk, disconnected seats first,
  then those known only by name. Use `connected(...) === false` for both.
  Count each id once. Require a known room and membership.
  Omit deleted agents and anyone whose state
  is unknown (including a name missing from a cut agent list). A cut list
  can still establish individual rows. Keep the incomplete-list warning.
  Do not require a session id. The server decides what can be restored.

## One confirmation

Open a [page dialog](places.md#dialogs-of-these-controls) with focus on
its title. Name the desk or group the rows under desk names on the list.
Use the usual desk labels and distinguish equal agent names with their ids.
Keep the ids, desks and order from opening. Do not add new arrivals.
Check each available row at first. A row needs a connected host and
no outstanding request as defined below. Label each checkbox with the
name and show why a disabled row cannot be chosen.
Keep the effect of Restore (`launch.restoreHint`) visible before confirming.
No standing explanation beside the button.

The operator can leave anyone out. Require at least one checked, available
row. Cancel or Escape sends nothing before confirmation. Clicking outside
does nothing. A fold or width change keeps the dialog and the choices.

## Sending

Confirm once. Freeze the selection, disable a second submission and show
that closing stops the remaining requests. In order, check each chosen
row against the current lists just before its turn. Call
`Launches.ask("restore", id, hostOf(id))` once and await the server reply
before the next call. Only `restore` with `agent_id` is needed. No query
for conversations and no second confirmation. If a move has yet to reach
the page, a request can still reach the agent at its new desk.

| Change | While choosing | While sending |
| --- | --- | --- |
| Connected, deleted, moved even within the list, or state or membership no longer known | Uncheck and disable with the reason | Skip with the reason and continue |
| Host missing from a complete list, or unknown (no list or omitted from a cut list) | Uncheck and disable. Say whether disconnected or unknown | Skip with that reason and continue |
| Outstanding request (below) | Uncheck and disable with the reason | Skip with that reason and continue |
| A row becomes available again | Allow an explicit check only | Never add a choice or revisit a skipped row |
| One refusal such as `no_session`, or a host reports failure | Keep the reason on the existing note | Continue without retrying |
| Dialog closed, page left, connection lost or replaced, operator role lost or login ended | End this confirmation | Stop before the next request, even after a late reply |
| No reply, or `forbidden` | n/a | Stop. An unconfirmed change replaces the connection |

Use `canAsk` to exclude requests still waiting for a reply or without a
confirmed reply. Also exclude a start or restore passed on to the host
while the agent has yet to connect. A host failure or dismissal ends
that extra wait. A host reporting a start alone does not.

Bind the run to the opening channel, page and login. Check these and
the operator role before each send. Stop on Close or Escape even
during a request. Never recall a sent request or resume the run.

## What stays

Close after the last reply or a stop. Never wait for the host. Use the
[existing notes](starting-agents.md#what-is-known-after-a-request)
for sent requests. Keep the distinction between reply, host report and
connection, including reports before the reply and from another request.
An agent connecting settles a restore, a refusal stays, and `already_running`
keeps its individual remedy. Losing the role or login clears the notes.

Above the page, group pending restores from these runs under one count
that opens to their notes. Show refusals, failures, deletions, loss of
connection, missing replies and silence after a minute outside the fold,
with names and reasons. Keep each agent's own note and dismissal.
Keep one dismissible list per run for rows unavailable at confirmation,
those skipped later and those left unsent by a stop. Give each name
and the reason at the time.
Omit people deliberately left out. The same login and role limits apply.
Announce the end of sending once. No separate results dialog, live region
per group member or announcement for each change of count.

## Words

Use the button text as the title. Reuse the effect, host, deletion,
refusal and close messages.

| English | Japanese |
| --- | --- |
| Restore offline agents at this desk | この机の未接続の人をまとめて復元 |
| Restore offline agents across all desks | すべての机の未接続の人をまとめて復元 |
| Restore selected agents | 選んだエージェントを復元 |
| This agent is connected. | 接続済みです。 |
| No longer at this desk. | この机から移りました。 |
| Cannot confirm the desk or connection. | 机か接続状態を確認できません。 |
| Still waiting for a previous request. | 前の依頼の結果待ちです。 |
| Sending. Closing stops the remaining requests. | 送信中です。閉じると残りの依頼は送りません。 |
| Finished sending requests. | 依頼の送信が終わりました。 |
| Sending stopped. | 送信を中止しました。 |
| Restore requests in progress (N) | 復元の依頼中 (N 人) |
| Restore requests not sent | 復元を依頼しなかった人 |

## Checks

- Both scopes, lobby, mixed and duplicate names, cut lists, unknown hosts,
  zero, one and two offline agents, none available, a viewer and cancel.
- Hold the first reply, change the next row as in each table entry, then
  release it. Assert the exact ordered calls, including after a refusal.
  Double press, leave and return, reconnect and deliver a late answer.
- Reverse reply and report order. Check refusal, late failure, no reply,
  connection and dismissal. With 46 agents check the count, visible
  reasons, live regions and keyboard focus in both layouts and languages.
- Negative controls: include an unchecked id, remove the await, omit the
  current-row or channel check, treat acceptance as connection, and put
  back a live region per row. Each must fail its corresponding check.

The estimated source change is about 235 lines for the controls and
dialog, sending, compact notes and both languages.

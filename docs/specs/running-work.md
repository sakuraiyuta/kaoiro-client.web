---
title: Running work
description: The child tasks an agent reports as running, on its seat and in its conversation.
status: draft
last_updated: 2027-01-01
related_specs: [connection, places, phone-layout, look]
---

# Running work

An operator sees the work reported under an agent as points of light above its face and as a list
in its conversation. An operator includes an admin; a viewer gets neither the
points nor the list. The server does not send viewers this content.

The model is the bundled dashboard at kaoiro `1027267c`: `TaskRing.svelte`,
`RunningTasks.svelte` and `runningTasks.ts`. The
[task contract](https://github.com/sakuraiyuta/kaoiro/blob/1027267cb08b417b7ebe5af274205a48263e8781/docs/reference/protocol/tasks.md)
describes what each engine can report. This is reported work, not a process inventory: a missing
report does not prove that nothing runs, and a missing completion can leave a report until the
wrapper disconnects. A server channel killed directly can leave a stale report after reconnect.

**Not included:** task commands, a task tree, progress as a percentage, and control of a child.
This does not change the parent agent's state or whether it waits for a person.

## What is counted

From the server's `task_snapshot` and subsequent live `task` envelopes, keep the latest active
report by parent `agent_id` and `task_id`: `started` or `updated` adds or replaces it;
`completed` removes it. Ignore the retired `tasklist` / `tasklist` pair and an envelope whose
outer and inner agent ids do not agree. In a snapshot, the map keys must agree with both ids.
Treat server and agent text as text, not markup.

For both places omit `skip_transcript: true`. The points also omit `local_bash`, `monitor_ws`,
`monitor_mcp`, `mcp_task` and `dream`. Every other task type, including an unknown type, counts
as one point. A workflow counts as one root, not its descendants. The list also includes these
omitted types: `local_agent` is a subagent, `local_workflow` a workflow, `local_bash` a command,
and another value is other work. The start is the report's `ts`, minus a finite non-negative
`usage.duration_ms` for an update. Unreadable starts sort first, then oldest first. Retain the
start of a visible row on update. Show commands after ten seconds and recheck once at that
mark for each pending command. Show an unreadable or future start right away; use zero elapsed
for a future start. Once shown, keep the command until completion or disconnection. The page's
minute clock suffices for elapsed labels.

## Where and when

At a desk, put the points in the space above the seat's face, without covering the state or a
waiting card. The same indication is at the face in the conversation. One point represents one
counted root. For more than eight, show eight points and the full number beside them.

In the agent's conversation put a fold "Running work ({n})", closed at first, between the
conversation controls and the transcript. Its count is the number of listed rows, which can differ from the points. Hide the fold if no row
is shown, and keep the person's open / closed choice while it is absent. It is one of the
[folds](places.md#folds): closed when the conversation opens, and open again after a
[reload](places.md#after-a-reload) that comes back to the conversation.

The heading has a ground of its own, light yellow, over the whole width of the conversation, so
that work that runs is noticed while its list is closed. The operator chose the colour on
2027-01-02 ([issue 106](https://github.com/sakuraiyuta/kaoiro-client.web/issues/106)). It has its
own name in `base.css`, `--running`, with a value for light (`#fcefc0`) and for dark
(`#453b17`), and does not take the name of the warnings, so that either can change alone. The
heading has no shape of a mark. Text on it keeps 4.5 to 1.

Each row has its kind,
description or "No description", optional subagent type or workflow name, and how long it has
run when a time can be read. A subagent may also show its last tool name. A description is the
agent's own text and may contain sensitive information; it is not a command line supplied by
this client. Wrap descriptions up to three lines; the list has no control to read the rest.
Keep the parent's conversation and actions intact.

A parent reported disconnected has no points or rows: drop its remembered tasks. A later live
report can add them again. When this client's connection ends, discard task state and hide its
points and list rather than presenting the last count as current. Each new connection starts
with no points or list until a snapshot map arrives. The snapshot replaces the set. Drop and
count malformed agent sections and rows individually. Drop and count a malformed snapshot
container as one event and keep the previous set. Apply
later reports in arrival order on that connection. A server restart follows the same rule.
Losing the operator role clears the data immediately.

The neutral points move gently up and down in sequence, leaving waiting indicators visible.
Points that appear later join the same wave.
Their space and the count beside them stay fixed. With reduced motion, the points stay still.
The grouped indicator has one accessible name with the full count. At a seat it follows
the conversation link in reading order. Individual dots are hidden
from assistive technology. The fold is a keyboard-operable disclosure and its list has real list
semantics. Changes do not repeatedly read the entire list aloud. The list shares the
space above the message field with the transcript. The open list keeps at least 97 px,
enough for the heading and a short row at standard text size. The open list gives up
its extra height before the transcript. Their shared box keeps a 120 px minimum and
does not scroll. The transcript may shrink to zero with the list open or closed, and
keeps its own 120 px minimum when there is no list. Scroll in the open list or the
transcript to reach the rest of its contents.
Opening, closing or replacing the list
keeps the reading position in the transcript while the reader is away from the end.
At 360 px rows wrap without
horizontal scrolling and the points do not overlap the controls; at 1440 px the same content and
count remain available. Keep the full count inside the conversation header. The
number beside eight points sits lower without moving the points.

## Words

| Use | English | Japanese |
|-----|---------|----------|
| Indicator | 1 child task reported running; {n} child tasks reported running | 実行中と報告された子タスク {n} 件 |
| Fold | Running work ({n}) | 実行中の作業 ({n}) |
| Kinds | Subagent; Workflow; Command; Other | サブエージェント; ワークフロー; コマンド; その他 |
| Missing description | No description | 説明なし |

## Differences from the bundled dashboard

| | Bundled dashboard | This client | Why |
|---|---|---|---|
| Many roots | One dot for each | At most eight dots and the full number | Keep the face and controls legible at 360 px |
| Description | Two lines with a tooltip | Wrap up to three lines | A touch screen has no tooltip |
| Lost connection | Purges on the session's teardown | Hides the count immediately | A retained page must not present old work as live |
| The list at first | Open | Closed, with a ground of its own | The operator wants less room taken, and running work still noticed |

## Checked

| Area | Cases | Negative control |
|------|-------|------------------|
| State | Start, update, complete, duplicate start, two agents with the same task id, disconnected parent, reconnect, server restart, old connection event, no snapshot, malformed container and malformed rows among valid rows | Keep the old set across connections, let a task replace the parent state, or discard the whole snapshot for one bad row |
| Selection | Every excluded type, unknown type, `skip_transcript`, retired pair; commands at 9.999 s and 10 s with unchanged input; updated snapshot rows, future or unreadable starts | Count `local_bash`, hide an unknown type, omit the duration from the start, or remove the recheck |
| Roles and data | Operator, admin, viewer, role loss; mismatched ids, untrusted description and long text | Show retained tasks to a viewer; render description as markup |
| Shared box, in Chrome | At all four viewport sizes, with an empty or five-line draft and the list open or closed, the heading stays operable and the transcript can scroll to its last line. The box has no scroll range. Compare eight and nine points in the conversation. | Restore the closed transcript's minimum or move the points when the count appears |
| The fold, in Chrome | Closed at first in light and dark, the ground over the whole width; open and reload; close the conversation and open it again | Start open, use the warning colour by its name, or lose the choice on a reload |
| Page, in Chrome | 0, 1, 8 and 9 roots; both languages; 1440×900, 1280×600, 720×450 and 360×420; composer height, reading position, portrait focus, keyboard and viewer | Restore the portrait replacement, hide the full count, forget the transcript adjustment or let the list push the composer out |
| Point motion, in Chrome | Seat and conversation at 360 and 1440 px, light and dark, 1, 8 and 9 roots; fixed layout and still dots with reduced motion | Animate with reduced motion |

Estimate: 220–300 lines in `src/` and 220–320 in tests. Implement the task state and lifecycle
first, then the seat and conversation display; each part is checked before the next.

---
title: Reports on the desk
description: What a desk shows of the reports that its agents make - where the lead stands, the course, the rows of the others - and the last reports of a closed matter.
status: draft
last_updated: 2026-12-29
related_adrs: [5]
related_specs: [state-sheets, team-work, desk, places, look]
---

# Reports on the desk

[State sheets](state-sheets.md) says how the client gets the reports of the agents and what it keeps. This document
says what is on the screen. The model is the bundled dashboard, which has one list of the reports of all rooms behind
a button. The operator decided on 2026-12-29 what is different here:

1. the reports of a room stand at its desk; there is no list of all rooms,
2. the report of the lead stands large as "Where it stands", with the course as a band, or as a list on a narrow
   window,
3. the reports of the others are added to the rows of [team work](team-work.md),
4. for a closed matter the last reports can be read.

As in the dashboard, an agent that has left the room is marked, it is said that the agents wrote it themselves, only
operators see it, and no report changes a number, an order or a mark of what waits.

A report and a status line are two texts of an agent that can be of different times and say different things. **Both
are shown, each with its own time**, and neither replaces a part of the other.

## The lead

The paper of the lead keeps its place. If the reports of the room are *ready* and the lead has one, the paper begins
with it:

| Part | Shown as ([look](look.md#text)) |
|------|----------|
| Heading | "Where it stands", heading on a paper |
| Who and when | "NAME (lead), reported at TIME", and the note of today that the agents wrote it and nobody checked it, source |
| What was reached | Statement |
| Next step, if there is one | "Next:" and the text, text |
| Course, if it has steps | [The course](#the-course) |

Below it follows what the paper has today: the heading "Report of NAME" gets the words "Status line of NAME", because
"report" now means the other text. The note is on the paper once. Without a report, or without a lead, the paper is as
today but for these words.

## The others

A row of the paper with the others has its status line as today. Below it, if this agent has a report: "Reported at
TIME", what was reached, the next step and the course, all in the size of text. A thin line stands between the two.

After the rows of the agents with a seat come the rows of those who have a report and no seat, by name and then by id:
the name from the report, and the report alone. Such an agent has the mark "Not at this desk any more" if the client
knows where the agents are and it is not at this desk; else it has no mark. The mark is a label without a colour.

An agent that is not the chosen lead any more has its row like the others, and so has one that is still chosen but has no
seat. A report is never without a place. If nobody else has a
seat, the paper is there as soon as one such row is.

## When there are no rows

One line, at the top of the paper of the lead, in the size of a source. Only for a person to whom the server offers
sheets, and only for this room:

| State of the room | Line |
|-------------------|------|
| Not confirmed | "The reports are being read." |
| Not available | "The reports cannot be read at the moment." |
| Ready without a row, or without a row of the lead | None |

While the connection is lost there are no reports ([the life of what is
kept](state-sheets.md#the-life-of-what-is-kept)) and no line: the page says already that the connection is lost.

## The course

An ordered list of up to seven steps with a name, a state and sometimes a note.

| State | Words | Shape and look |
|-------|-------|----------------|
| `done` | Done | ✓, grey |
| `active` | In progress | ▶, bold green as "at work" |
| `planned` | Planned | □, grey |

- **For the lead, wide**: a band of equal parts beside each other over the whole width of the paper, a line between
  two parts and one bar on top that is full for "done", half as dark for "in progress" and empty with an edge for
  "planned". In a part: shape and word, the name, the note. If a part would be narrower than 110 pixels, it is the
  list instead.
- **For the lead, narrow** ([phone layout](phone-layout.md)): a list, one step below the other: shape and word, beside
  them the name, below it the note.
- **For the others**: the steps one after the other in lines that wrap: shape, name, and the note in brackets. The
  word of the state is there for a screen reader.
- More than one step can be in progress, and the order is that of the agent. The client computes nothing from it: no
  percentage and no "3 of 7".
- The state is never told by the colour alone.

## The text of a report

It is plain text. Line breaks stay, long words break, nothing in it becomes a link, and marks of Markdown are shown as
they were written. The name of an agent and of a step is set apart from its surroundings, so that a text from right to
left does not turn them around.

## A closed matter

In both lists of closed matters, that of a team and that of all, each matter has the button "Last reports", if the
server offers sheets. A press asks with `read_closed_sheet` and `matter_id`; nothing is asked for before. The rows
stand below the matter, by name, as those of the others without a status line and without the mark about the desk. The
button then says "Close the reports".

| Answer | Shown |
|--------|-------|
| Rows for this matter | The rows |
| No rows | "There are no reports for this matter." |
| `sheet_unavailable`, another refusal, no answer, or an answer that has not the shape or another target | "The reports could not be read." A press on the button asks again |

- A malformed row is left out and counted, as in a sheet.
- It starts no new connection. An answer counts only for the list that asked for it: one that comes after the list was
  started again, or on another connection, changes nothing.
- What was read goes with the list: when it starts again, when the connection is lost, and when it is closed.

## New words

| English | Japanese |
|---------|----------|
| Where it stands | いまどこ |
| NAME (lead), reported at TIME | NAME (まとめ役) が TIME に報告 |
| Reported at TIME | TIME に報告 |
| Status line of NAME | NAME の作業状況 |
| Course | 道のり |
| Done, In progress, Planned | 済み、進行中、これから |
| Not at this desk any more | この机を離れました |
| The reports are being read. | 報告を読み込んでいます。 |
| The reports cannot be read at the moment. | 現在、報告を読み込めません。 |
| Last reports | 最後の報告を表示 |
| Close the reports | 報告を閉じる |
| There are no reports for this matter. | この案件の報告はありません。 |
| The reports could not be read. | 報告を読み込めませんでした。 |

"Next:" is the word of today.

## Checked

- Each line of each table. A viewer, and a server without sheets: the desk is as before but for "Status line of NAME".
- The lead with and without a report, next step and course; another lead chosen while it is open; no lead.
- Others with a report, with a seat and without, moved to another desk, deleted, known only by name; the client does
  not know where the agents are.
- A report that changes while the page is open; a new matter; the loss of the connection and the next one.
- The status line and the report of one agent with different times and a different next step: both are there. "Show
  all" of a status line leaves the report as it is.
- A report that says it waits for the operator changes no row, order or number of what waits.
- A course of one and of seven steps, all done, two in progress, names and notes of the largest size, at 360, 640,
  641, 900, 901 and 1440 pixels, with and without something that waits, in both languages, light and dark: nothing
  overlaps, no sideways scrolling, and the contrasts of [look](look.md#colours).
- Texts with `<b>`, a link, a table, a line of 768 bytes without a space, and from right to left: shown as written, no
  link.
- What a screen reader gets of the course: a list with the word of the state for each step.
- The measures of [phone layout](phone-layout.md#measure) still hold.
- A closed matter: each line of its table; two matters open at once; a press while the answer is on its way; the list
  started again, the connection lost, and the role lost meanwhile.

## Not included

- A list of the reports of all rooms, and reports on the list of desks.
- Marks of what changed since the last look, changes of direction, concerns, results and evidence.
- What stops the lead, in red, next to where it stands: it needs a tie between a question and a report, which the
  server does not have.
- The lead that every device shows: [kaoiro issue 2093](https://github.com/sakuraiyuta/kaoiro/issues/2093).
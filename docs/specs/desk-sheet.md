---
title: Reports on the desk
description: What a desk shows of the reports that its agents make - where the lead stands, the course, the rows of the others - and the last reports of a closed matter.
status: accepted
last_updated: 2026-12-30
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

Only the reports of the present sheet of this room are at the desk, and only while it is
[*ready*](state-sheets.md#what-is-kept). The waiting room has no desk, so its reports are not shown, though they are
kept. A room that was deleted has no desk either; the last reports of its matters can be read in the list of all closed
matters.

A report and a status line are two texts of an agent that can be of different times and say different things. Each has its own time.
Open the lead's status line or the paper of the others to read both together.

[Panels](panels.md#where-to-read-it) follow the report of each author
and can stand alone. For a confirmed lead with a seat, the panel comes
before the status line. Panels in the waiting room appear below its seats
on the list of desks.
The placement rules below describe the reports themselves.

## Where each report goes

A **seat** is what the desk shows today: an agent of this room of which the client has a state, also "not connected".
Each report of the sheet is at exactly one place, the first that fits:

1. its agent is the [confirmed lead](desk-lead.md#what-the-room-says)
   and has a seat: the paper of the lead,
2. its agent has a seat: the row of this agent in the paper with the others,
3. else a row of its own after those, by the name in the report and then by id. Even one such
   row gives the paper a heading and a button to show the row.

A missing seat does not say that the agent left. For a row of the third kind the first line that fits says it:

| What the client knows | Mark |
|-----------------------|------|
| The agent is in another room, or it was deleted on this connection | "Not at this desk any more" |
| Its room is not known, but the list of agents and the list of names have both arrived complete, and neither has it | "Not at this desk any more" |
| It is in this room and only its state is missing; or its room is not known, and a list is missing, is incomplete or has it | None |

The first line holds also if a list is incomplete, and for a deleted agent also while the list of rooms still has it in
this room. "Its room is not known" means that the list of rooms does not have the agent: the server lists every agent
that it shows, also those in the waiting room. The mark is a label without a colour.

**Names.** With a seat, the name is that of the seat, as everywhere on the desk, also if the agent had another one when
it reported. Without a seat, and in a closed matter, it is the name in the report.

## The lead

The paper of the lead keeps its place. If it has a report, it begins with it:

| Part | Shown as ([look](look.md#text)) |
|------|----------|
| Heading | "Where it stands", heading on a paper |
| Who and when | "NAME (lead), reported at TIME", source |
| What was reached | Statement |
| Next step, if there is one | "Next:" and the text, text |
| Course, if it has steps | [The course](#the-course) |

For a lead with a seat, "Status line of NAME" follows the report and any panel.
While "Where it stands" is shown, this heading opens and closes just
[the status line](team-work.md#the-leads-status-line). The report, course
and panel stay visible. The choice of lead and the message field stay in place.
The [explanation mark](standing-explanations.md#inventory) sits beside
“Where it stands”, separate from the status fold. Without a report, the
status line and its mark are visible at the status heading. On the list of
desks the heading is "Lead · NAME".
The [rules for the lead](desk-lead.md#choose-or-clear) apply there. That page shows no report.

## The others

Open [the paper with the others](team-work.md#the-paper-with-the-others) to read these rows.
A row with a seat begins with its status line. Below it, if there is a report: "Reported at TIME", what was reached,
the next step and the course, all in the size of text. A thin line stands between the two. A row without a seat has the
report alone; the status line of the agent is not shown there, because it can be about another desk.

The note of this paper and that of the lead say of the status line only that it can be about the desk before: a report
belongs to this room and its matter.

## Reply to a report

The operator can address a reply to the author and identify the report they read.

Put one Plain button below each eligible report, before its panel or status fold.
The other agents' buttons are inside the existing fold. Keep the button with its
row as the report changes, at every width, with the same keyboard and touch access.
Offer it only to an operator at a live desk, for a row of its ready sheet whose
author has a connected seat and confirmed membership there. That includes the current
sheet of a desk without an open matter. Unknown membership, a disconnected seat,
rows without a seat, and last reports of closed matters offer no reply.

Pressing the button opens and focuses the existing composer for the author: the desk
input for the confirmed lead or the author's conversation for another agent. During
a writing pause the lead's reply button is off until the operator uses the existing
Write button for that lead. Check the row and route again when opening. The reply
action applies to the row displayed at activation.
A newer row that arrives before the composer opens makes the operator choose again.
No press sends a message. If the input already has text (including spaces), files,
another report reference or a send on its way, open that same input and tell the
operator to finish the draft there first. In that case only, pressing again for the
reference already in the input just focuses it. The action replaces nothing.

### What the composer sends

Show the reference as a plain-text line immediately above the field, separate from
the operator's editable text. Prepend that exact line and a newline to the body of
the existing instruction. For example:

| English | Japanese |
| ------- | -------- |
| Reply to report by "Aoi" · 2026-12-30T02:15:01.123456Z · revision 4 | "Aoi" の報告への返信 · 2026-12-30T02:15:01.123456Z · 第4版 |

Use the author's name and exact UTC time from the row, even after a rename.
Use a quoted name, escaping quotes, backslashes, control characters, line separators
and bidirectional text controls so the name stays inside one line. The one-line
reference may wrap on screen. There is no action on a row without a usable name
and UTC time. The line stays in the language in which the reply was opened so the
preview always matches what is sent. Only the reference and the operator's own
message are sent. The client's reference uses no room or matter id in the text and
does not copy any of the report's contents. The server stores no prior revision
for this action and the instruction carries no new field.

The line cannot be edited by typing or pasting in the field. The operator can
remove it with "Remove report reference" and continue with the same text and files
as an ordinary message to the same author. A reference alone cannot be sent.
The final text, including the line and newline, is subject to the existing
instruction limit. A reply may include files by the existing
[attachment rules](attachments.md#sending).
The reference belongs to that agent's draft on both writing surfaces for the life
of the draft. The usual result and recovery rules apply to the text and files.
When a refused send offers its contents back, putting it back must also restore
its reference and require the same checks as a draft. It cannot replace a newer
draft or reference.

### Before sending

Keep the original desk, sheet target, agent id, revision and time with the reference.
Use these values to check the reply, including from the agent's conversation.
Apply the same checks to Send and the keyboard shortcut:

| What the client knows | What happens |
| --------------------- | ------------ |
| Same desk, target, author and row, with a live connection and the author eligible | Ordinary Send |
| A newer row of this author on that target | Keep the reference and draft. Show the update by the field without moving focus. Ask for a separate confirmation to send about the original report, naming both revisions in the prompt |
| The connection or the source sheet is temporarily unavailable | Keep the reference and draft, with report sending off until a fresh room list and ready sheet confirm the same desk, target and eligible author. Recheck the row then |
| The desk is removed, the sheet target changes, the matter closes, or the author leaves the desk | Keep the draft and reference with the author and block this reply. State why. The operator can remove its reference to send an ordinary message. Returning later does not revive this reply |
| The sheet is ready for the same target, but no row matches the reference or establishes a newer revision | Keep the draft and reference. Sending the reply stays off while that row cannot be checked |

Changing which desk the operator views keeps the reply bound to its original desk.
Changing the lead does not change the author or bypass the desk input's
[writing pause](desk-lead.md#writing-at-a-desk). The draft stays available in the
original author's conversation. Existing rules on agent deletion still apply.

Confirmation is for one send and the newer row it names. Cancel keeps the draft.
If another update comes before confirmation, it requires fresh confirmation.
Check the same conditions immediately before dispatch, including after file upload.
If a change at that point would require a new confirmation or block the reply, end
the attempt without dispatch and keep the draft and files. The operator can decide
again. A report cannot be replaced by a panel, an update from another author or
a status line. The checks use only the state the client has received.

### Reply words

| English | Japanese |
| ------- | -------- |
| Reply to this report | この報告に返信 |
| Finish the message already in this field first. | 先にこの欄の書きかけのメッセージを処理してください。 |
| Remove report reference | 報告の参照を外す |
| A newer report is available. This reply still refers to revision OLD. | 新しい報告があります。この返信は第OLD版へのものです。 |
| Revision NEW is available. Send this reply about revision OLD? | 第NEW版が届いています。第OLD版への返信を送りますか。 |
| Send reply about revision OLD | 第OLD版への返信を送る |
| The report cannot be checked yet. | まだ報告を確認できません。 |
| The matter for this reply has closed. | 返信先の報告の案件は終了しました。 |
| The author of this report has left the desk. | 報告を書いたエージェントはこの机を離れました。 |
| The report is no longer on this desk. | この報告は現在この机にありません。 |

### Reply checks

| Exercise | Outcome to check |
| -------- | ---------------- |
| Activate both reply routes, including a lead with a paused input | The field belongs to the clicked author. The preview line is visible before sending and the instruction begins with it followed by a newline. Use the row's name after a rename, test both languages and a name with line breaks. No report text, extra field or send on opening |
| An existing draft, files, an active send, and a reference from another row | The existing content and recipient survive. Removing the reference keeps the body and files. Sending a reference alone does nothing |
| A newer row arrives while typing, during confirmation and during file upload | The old line, draft and caret stay. Neither Send nor the shortcut dispatches before confirmation. Confirming a superseded prompt dispatches nothing. A change before dispatch stops the upload attempt. A status or panel update, or a report from another author, never asks for confirmation |
| Reconnect, switch desks, switch leads, move the author out and back, close the matter and open another | Same-target reconnection is checked against fresh data. Lead changes keep the original author's draft, with the desk's writing pause checked for both plain messages and report replies. A move or closure blocks dispatch from either composer, including with the same revision on another target |
| Inspect Chrome with live agent-state updates every 0.5 seconds | At 360, 390, 1280 and 1440 pixels, in both languages and themes, the control stays with the report, works by keyboard or touch, and does not shift the focused field or add horizontal scrolling. Viewers, rows without a seat and closed reports offer no reply |

The desk supplies the entry point and reuses both composers. Conversation cards,
a waiting-room entry point, a revision archive and server changes are outside this
feature.

## When there are no rows

One line, at the top of the paper of the lead, in the size of a source. Only for a person to whom the server offers
sheets, and only for this room:

| State of the room | Line |
|-------------------|------|
| Not confirmed | "The reports are not confirmed yet." |
| Not available | "The reports cannot be read at the moment." |
| Ready without a row, or without a row of the lead | None |

"Not confirmed" does not mean that something is on its way: with matters that are unavailable, or after an answer for
another target, nothing is asked for until that changes. So the line promises nothing.

When this room had an answer, also one without rows, and it goes because the connection is lost or the room is asked for
again, the paper of the lead and that of the others keep the height they had, so that what is below stays in place. A
paper that was there only for reports stays with nothing in it. If the fold of the others is closed and there are others
to list, their paper has no kept height. An empty paper keeps its height even while the fold is closed. This is one
wait, however often the connection is lost meanwhile: the height is not taken again. It ends with the next answer, after
5 seconds of a live connection in all, at another desk, and when the room can no longer be asked for. Where nothing is
asked for, as with matters that are unavailable, no height is kept.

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
  two parts and one bar on top that is full for "done", full in a weaker green for "in progress" and empty for
  "planned", each with the edge of a bar. The weaker green is a colour of its own in the style sheet, for light and
  dark: it stands out less from the paper than the green of "done", and still has the
  [contrast](look.md#colours) of a bar against it. In a part: shape and word, the name, the note. The width of a part
  is the inner width of the band itself, less the lines and gaps, divided by the number of steps. If a part would be
  narrower than 110 pixels, show the list instead. The lead's report uses the
  [full width of the board](places.md#pages) whether or not anything waits.
  A scrollbar that comes or goes with the band does not change that width,
  so the page comes to rest.
- **For the lead, narrow** ([phone layout](phone-layout.md)): a list, one step below the other: shape and word, beside
  them the name, below it the note.
- **For the others**: the steps one after the other in lines that wrap: shape, name, and the note in brackets. The
  word of the state is there for a screen reader.
- More than one step can be in progress, and the order is that of the agent. The client computes nothing from it: no
  percentage and no "3 of 7".
- The state is never told by the colour alone. The shape is not read out, and the word is read once.

## The text of a report

It is plain text. Line breaks stay, long words break, nothing in it becomes a link, and marks of Markdown are shown as
they were written. The name of an agent and of a step is set apart from its surroundings, so that a text from right to
left does not turn them around.

## A closed matter

In both lists of closed matters, that of a team and that of all, each matter has the button "Last reports", if the
server offers sheets. It opens a part below the matter, and the button then says "Close the reports". Nothing is asked
for before. **Each opening is one reading**: it asks once, with `read_closed_sheet` and `matter_id`, and only its answer
counts for this part. The same reply can carry [panels](panels.md#where-to-read-it),
even when none of the report rows are good.

| The reading | Shown in the part |
|-------------|-------|
| No answer yet | "The reports are being read." |
| Rows for this matter, at least one of them good | The good rows by name, as those of the others without a seat but without the mark, and once the note that the agents wrote it and nobody checked it |
| An answer for this matter whose list of rows is empty | "No separate reports." with panels, "There are no reports for this matter." otherwise |
| Rows, but none of them good; no list; another target or another room than that of the matter; a refusal, whatever its reason; no answer in time | "The reports could not be read." |

- An answer is for this matter if its `target` is the id and its `room_id` the room of the matter in the list. A
  malformed row is left out, as in the list of the closed matters.
- The button closes the part at any time, also before the answer. To ask again, it is closed and opened. So one part
  never has two readings, and two matters can be open beside each other.
- **A reading ends, and what it brought goes**, when the part is closed, when the list starts again, and at once when
  the connection is not live any more or the server does not offer sheets any more. What comes for a reading that
  ended, rows or a failure, changes nothing. "Show more" adds matters and ends no reading.
  Folding something around the list only hides the part and ends no reading either.
- A failure starts no new connection.
- `forbidden` is a failure like any other. To end the connection of a person whose role has changed is the part of the
  server, for this page as for all others, and the end of the connection takes all reports away, those at the desk and
  those in every open part. This client does not look for that change by itself.

## New words

| English | Japanese |
|---------|----------|
| Where it stands | いまどこ |
| NAME (lead), reported at TIME | NAME (まとめ役) が TIME に報告 |
| Reported at TIME | TIME に報告 |
| Status line of NAME, for "What NAME says" (NAME の報告) | NAME の作業状況 |
| Written by the agents themselves and not checked. After a move, a status line can be about the desk before. | エージェント自身が書いた内容で、確認はされていません。机を移った直後は、作業状況が前の机でのものであることがあります。 |
| Written by the agents themselves and not checked. | エージェント自身が書いた内容で、確認はされていません。 |
| Course | 道のり |
| Done, In progress, Planned | 済み、進行中、これから |
| Not at this desk any more | この机を離れました |
| The reports are not confirmed yet. | 報告をまだ確認できていません。 |
| The reports are being read. | 報告を読み込んでいます。 |
| The reports cannot be read at the moment. | 現在、報告を読み込めません。 |
| Last reports | 最後の報告を表示 |
| Close the reports | 報告を閉じる |
| There are no reports for this matter. | この案件の報告はありません。 |
| The reports could not be read. | 報告を読み込めませんでした。 |

"Next:" is the word of today.

## Checked

- Each line of each table. A viewer sees no lead paper. Without sheets an operator still sees the lead paper
  and, for a seated lead, "Status line of NAME".
- The lead with and without a report, next step and course; another lead chosen while it is open; no lead.
- One agent with a report through these: a seat, a seat that is not connected, no seat but in the room and in the list
  of names, its room not known but in the list of names, another room, deleted while the list of rooms still has it
  here; as the lead and not. The report is at exactly one place each time, and of these only the last two have the mark.
- An agent whose room is not known and that no list has: the mark with two complete lists, none with one of them
  incomplete or missing. An agent in another room with an incomplete list: the mark.
- An agent whose name changed after its report, with a seat and without.
- "Not confirmed" while an answer is on its way, and while the matters are unavailable, so that nothing is asked; "not
  available"; ready and empty; ready with a report of another agent but none of the lead.
- The kept height of both papers, after a report, after a panel alone and after an answer without rows: through other
  events until the answer; for as long as the connection is lost; for 5 seconds of a live connection in all, also with a
  second loss between them; a paper that only an agent without a seat had; not at another desk; not when the matters
  become unavailable, also while the reports are read.
- A report in the waiting room is not shown.
- A report that changes while the page is open; a new matter; the loss of the connection and the next one.
- The status line and the report of one agent with different times and a different next step:
  open the line to read both. "Read all of it" leaves the report as it is.
- A report that says it waits for the operator changes no row, order or number of what waits.
- A course of one and of seven steps, all done, two in progress, names and notes of the largest size, at 360, 640,
  641, 900, 901 and 1440 pixels, with and without something that waits, in both languages, light and dark: nothing
  overlaps, no sideways scrolling, and the contrasts of [look](look.md#colours), measured in the browser. A part of 109,
  110 and 111 pixels. At a fixed window width, adding or removing a waiting
  request leaves the course in the same form (band or list).
- A band that is taller than the list, in a window where only the band needs a scrollbar that takes width: one of the
  two stays.
- Texts with `<b>`, a link, a table, a line of 768 bytes without a space, and from right to left: shown as written, no
  link.
- What a screen reader gets of the course: a list with the word of the state for each step.
- The measures of [phone layout](phone-layout.md#measure) still hold.
- A closed matter: each line of its table, and each cause in the last line once alone; some rows good and some not.
- The connection ends with one part open, another one being read, and reports at the desk: all of them are gone.
- Closed while the answer is on its way and opened again: the first answer, rows or failure, changes nothing. The same
  for the list started again, the connection lost before the next one is there, and the role lost. "Show more" with
  a part open; two parts open; the matter of a deleted room in the list of all.

## Not included

- A list of the reports of all rooms, reports on the list of desks, and those of the waiting room.
- Marks of what changed since the last look, changes of direction, concerns, results and evidence.
- What stops the lead, in red, next to where it stands: it needs a tie between a question and a report, which the
  server does not have.
- How the lead is chosen across devices: see [one lead per room](desk-lead.md).

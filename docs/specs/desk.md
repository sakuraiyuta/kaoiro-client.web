---
title: Desk
description: The main screen for one matter, the list of desks, the state sheet, delegation, and how the operator talks to a single agent.
status: draft
last_updated: 2026-12-26
related_adrs: [3, 4, 5]
---

# Desk

The desk is the main screen for one matter
([ADR-0005](../adr/0005-matter-desk-as-main-screen.md)). The operator accepted
the desk, the list of desks and the direct conversations on a mock-up. The other
rules here were agreed between three agents while the operator was away and
**wait for the operator's confirmation**. Numbers are starting values.

## What a matter is

- One goal, one lead, one desk. The goal has an end: a desk states in one
  sentence when it is closed. An ongoing activity without an end is not a
  matter; a period or a milestone of it is.
- Units of work inside a matter are rows on the desk, not desks of their own.
- Split a matter when its next milestone cannot be named in one line, or when a
  part of it closes on its own.

## List of desks

- Desks where work is stopped come first, then desks with open questions, then
  desks with changes. Stopped and other questions are counted separately.
- One list shows the open questions of all desks: stopped work first, then by
  due date, then questions that wait for an agent's reply to a counter-question.
  The operator can answer them one after another without entering a desk.
- A desk shows when work is stopped at another desk.

## The far side

- The lead has a fixed seat. The other seats keep their order, so that a place
  stands for a person.
- When not everyone fits, the rest are behind one seat that opens a list of all.
  One fixed seat is used to bring forward an agent who waits for the operator.
  Seats do not move while the operator is looking.
- A question lies as a paper in front of the agent who asked. The face and the
  name plate always open the conversation, the paper opens the question.
- Agents are told apart by agent id. The same persona can sit at several desks.
- Only abnormal states are marked: disconnected, error, rate limit, context
  nearly full, waiting for a tool permission. A tool permission does not look
  like a question card ([approval-boundary](../open-questions/approval-boundary.md)).

## The state sheet

The sheet shows the present, not the history. Agents replace the content of a
slot; they do not append. An update that exceeds a slot is returned to the agent.

| Slot | Content | Starting limit | Written by |
|------|---------|----------------|------------|
| Where it stands | What was reached, the next step, stopped work | 2 sentences | Lead |
| Course | Steps to the goal, or rows of parallel units with who, stage and evidence | 7 steps or 8 rows | Lead; an agent writes the row of its own unit |
| Changes of direction | Before, after, reason | Unseen ones | Lead |
| Concerns | Open ones | 3 | Any agent of the desk |
| Results | Latest version of each result, as a thumbnail | — | The agent who made it |

- **One report, two uses.** An agent sends one typed report. It replaces the
  slots, and it stays unchanged in the record with the version of the sheet it
  produced. A reply to a report refers to that version. The work report card of
  the [roadmap](../plans/roadmap.md) is this report; it is shown as a card only
  where there is no sheet.
- **Marks of change come from the system.** They are computed from the versions
  of the sheet, not set by the agent.
- **Stopped work comes from the system.** It is derived from known states: an
  open waiting question, a tool permission, an error, a rate limit, waiting for
  another agent. After an answer the work is "answered, not yet resumed" until
  the agent reports that it resumed.
- **Evidence for what is said to be done.** Three levels: reported only, with
  evidence (commit, CI run, file), confirmed by another agent. They appear only
  on what was reached, finished units and results. The level is derived from the
  fields of the report, and the third one from the report of the other agent. A
  new version does not inherit a confirmation.
- **Age of the sheet.** The system shows the time of the last update and the
  number of exchanges since then, and says when the sheet may be out of date.
- "Seen" covers only the version that was shown.
- Results made by an agent are shown in a frame that marks them as a copy, so
  that they cannot pass for a question or a permission prompt.

## Pointing

The operator can point at a place on the sheet or in a result, write a comment
there, and hand over several comments at once.

## Delegating decisions

- A separate step after an answer, never part of answering.
- The agent proposes examples of what it would decide and what it would still
  ask. The operator confirms examples, not a name for a range.
- The default is the narrowest: this desk, until the matter ends. There is no
  delegation across desks.
- Never delegable: publishing, deleting, spending, sending to the outside, and
  changing the goal or a due date. A delegation grants no tool permission.
- Each decision made under a delegation is listed among the decisions with its
  own mark. "Ask me next time" on such a decision narrows the delegation.
- The client cannot enforce a delegation. It is an answer given in advance, and
  the list of decisions is the way to check it.

## Talking to a single agent

Decided by the operator on 2026-12-26.

- The input on the desk goes to the lead, and the addressee is always visible.
- Selecting any agent opens a direct conversation with that agent. The lead does
  not relay it.
- For an agent at a desk the operator says whether the message is about the
  matter. If it is, it is added to the record of the desk, and the lead is told
  unless the operator turns that off. If not, it stays out of the record.
- Agents without a desk are listed in a waiting room. A conversation there can
  be turned into a new matter, with the conversation as its first record.

The same panel holds the functions for one agent: interrupt, model, effort,
session, and the full log, which opens as a page of its own. A session reset says
what is lost and that the desk keeps its sheet and record.

## States to design

| State | What the operator sees |
|-------|------------------------|
| Connection lost | The time of the shown content. Answers and messages stay as drafts and are not sent |
| Answer sent | Sending, failed, delivered but not read by the agent |
| Card changed while answering | The draft stays; an answer to an old revision is not sent |
| Due date of a non-waiting question passed | Whether the provisional choice became final |
| Empty | No desk yet, no sheet yet, no question, nobody at the desk — each worded differently, and none of them used for a failed load |
| Matter finished | Closed desks stay readable |

## Look

- Three colours with one meaning each: yellow marks a change since the last
  look; red marks what waits for the operator, and the red pen while it is used;
  green is the desk. The main button is not red.
- The persona sits behind the edge of the desk. Light falls on those who wait.
- No meaning rests on colour alone. Text reaches a contrast of 4.5.
- The first view on a phone contains where the matter stands and the stopped
  work.

## Not decided

- Agents who help at several desks, such as reviewers, and a lead with several
  goals ([matter-and-room](../open-questions/matter-and-room.md)).
- Notification while the client is not open, and several devices or operators.
- One drawing standard for personas behind a desk (size of the head, eye level,
  no furniture in the image).

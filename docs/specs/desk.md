---
title: Desk
description: The main screen for one matter, the list of desks, the state sheet, delegation, and how the operator talks to a single agent.
status: draft
last_updated: 2026-12-29
related_adrs: [3, 4, 5]
---

# Desk

The desk is the main screen for one matter
([ADR-0005](../adr/0005-matter-desk-as-main-screen.md)). The operator accepted
the desk, the list of desks and the direct conversations on a mock-up. Everything
else here was drafted by one agent and discussed with two others while the
operator was away, and **waits for the operator's confirmation**. Numbers are
starting values.

## What a matter is

Decided by the operator on 2026-12-26: a desk belongs to a team, and a matter is
closed by hand.

- A desk belongs to a **team**: a room whose agents often stay together for a long
  time, with one lead. This is how the operator works today.
- The team works on one **matter** after another. The desk shows the current one.
- The operator closes a matter by hand when it suits, or never. The desk works
  without a boundary, because the state sheet shows the present and does not
  grow. The lead may suggest a boundary; nothing closes by itself.
- Closing a matter keeps its last sheet, decisions and record readable, and
  starts an empty sheet for the same team. From there the operator can go on to
  close the conversations of the room and reset the sessions of its agents
  ([resetting a desk](resetting-a-desk.md)).
- Units of work inside a matter are rows on the desk, not desks of their own.
- Closing a matter leaves its open questions answerable. See
  [the matter of a question](ordered-answers.md#matter-at-the-time-of-asking).
- Two matters fit better than one when it mixes independent goals and no common next milestone can
  be named in one line. A finished unit of work is not a reason to split.
- A question can have a recorded matter. Tying a question or result to
  several units is a separate target.
  A question that stops three units is still one question to answer.

## List of desks

- Desks where work is stopped for the operator come first, then desks with open questions, then
  desks with changes. Stopped and other questions are counted separately.
- One list shows the open questions of all desks: stopped work first, then by
  due date, then questions that wait for an agent's reply to a counter-question.
  The operator can answer them one after another without entering a desk.
- A desk shows when work is stopped at another desk.

## The far side

- The lead has a fixed seat. The other seats keep their order, so that a place
  stands for a person, unless the operator orders them by the latest answer
  ([moving around](moving-around.md)).
- When not everyone fits, a wide window shows [one row of seats](places.md#seats-of-a-desk) at first.
  Ordered by the latest answer, seats move when one arrives. Ordered by name, no answer
  moves them, only a new name or another member.
- A question lies as a paper in front of the agent who asked. The face and the
  name plate always open the conversation, the paper opens the question.
- Agents are told apart by agent id. Two agents with the same persona can sit at
  different desks; they are separate agents with separate sessions and memory.
- Only abnormal states are marked: disconnected, error, rate limit, context
  nearly full, waiting for a tool permission. A tool permission does not look
  like a question card ([approval-boundary](../open-questions/approval-boundary.md)).

## The state sheet

The first part of it is built: where the lead stands, the course and the reports of the others
([reports on the desk](desk-sheet.md)). The rest of this section is not built.

The sheet shows the present, not the history. Agents replace the content of a
slot; they do not append. An update that exceeds a slot is returned to the agent.

| Slot | Content | Starting limit | Written by |
|------|---------|----------------|------------|
| Where it stands | What was reached and the next step. The system adds stopped work below it | 2 sentences | Lead |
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
- **Stopped work comes from the system**, never from the text of an agent. Two
  kinds are kept apart:
  - *Stopped for the operator*: an open waiting question, a tool permission, or
    an error or limit that only the operator can clear. Only this kind is to be
    filled red and to move a desk to the front of the list.
  - *Waiting for others*: another agent, a CI run, a limit that ends by itself.
    It is shown as a normal state of the unit.

  This classification is not built. What is red
  and what is counted today follows [look](look.md#states) and what today's list
  of what waits counts as stopped: an error is a fault there, and a limit by
  itself makes no row.

  After an answer the work is "answered, not yet resumed" until
  the agent reports that it resumed.
- **Evidence for what is said to be done.** Three levels: reported only, with a
  link to evidence but not checked, and confirmed by another agent. The second
  level means only that the agent gave a reference (commit, CI run, file); the
  label says that nobody has checked it. The system reads the result of a CI run
  itself instead of taking it from the agent. The levels appear only on what was
  reached, finished units and results, not on work in progress. The level is derived from the
  fields of the report, and the third one from the report of the other agent. A
  new version does not inherit a confirmation.
- **Age of the sheet.** The system shows the time of the last update and the
  number of exchanges since then, and says when the sheet may be out of date.
- "Seen" covers only the version that was shown.
- Results made by an agent are shown in a frame that marks them as a copy, so
  that they cannot pass for a question or a permission prompt.

## Pointing

The operator can point at a place on the sheet or in a result, write a comment
there, and hand over several comments at once. For a review requested by an agent,
see [Review card](review-card.md).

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

- The input on the desk goes to the lead.
- Selecting any agent opens a direct conversation with that agent. The lead does
  not relay it.
- For an agent at a desk the operator says whether the message is about the
  matter. If it is, it is added to the record of the desk, and the lead is told
  unless the operator turns that off. If not, it stays out of the record.
- Agents without a desk are listed in a waiting room. A conversation there can
  be turned into a new matter, with the conversation as its first record.

Not yet confirmed by the operator:

- The addressee of the input is always visible.
- The same panel holds the functions for one agent: interrupt, model, effort,
  session, and the full log, which opens as a page of its own. A session reset
  says what is lost and that the desk keeps its sheet and record.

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

- The colours, the sizes of text and the contrast are in [look](look.md).
- A change since the last look is not marked yet.
- The persona sits behind the edge of the desk. Light falls on those who wait.
- The first view on a phone contains where the matter stands and the stopped
  work.

## Not decided

- Several goals of one team at the same time, and reviewers from another team
  ([matter-and-room](../open-questions/matter-and-room.md)).
- Starting a whole team from a saved composition
  ([team-setup](../open-questions/team-setup.md)). [Copying a team](copying-a-team.md) starts
  one like another that exists.
- Notification while the client is not open (with it open, see
  [notifications](notifications.md)), and several devices or operators.
- One drawing standard for personas behind a desk (size of the head, eye level,
  no furniture in the image).

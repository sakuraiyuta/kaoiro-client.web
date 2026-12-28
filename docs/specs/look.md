---
title: Look
description: Colours for what is urgent and what is dangerous, five kinds of text, and where things are on the pages.
status: draft
last_updated: 2026-12-28
related_adrs: [5]
related_specs: [desk, moving-around, phone-layout, usage-limits]
---

# Look

The operator asked on 2026-12-28 for a colour that tells a dangerous action, for colours that follow the
importance of a state, and for sizes of text that separate the overview from the details, on the green of a
blackboard. Of two drafts the operator chose one, with two things of the other: the name of the desk next to its
dangerous buttons, and small text that is not that small. On a phone, the controls of a desk and the choices of
an order are folded away.

The page is a room seen from the desk of the operator: the wall with the people behind, the board in front with
papers on it.

**What does not change.** What a button does, how often it asks, which buttons there are and when they can be
pressed, the words of the client except those named here, and what is sent. Every button that moves keeps its
function.

## Actions

An action is in one of four levels. The level decides the look of the button on the page and of the button that
finally does it in a dialog.

| Level | Meaning | On the page | Last button of its dialog |
|-------|---------|-------------|---------------------------|
| Forward | Gets the work on | Filled green, bold | The same |
| Plain | To look, to change, can be undone | Paper with a grey edge | Filled green |
| Careful | Interrupts work, cannot be opened again, or allows more | Paper with an amber edge and text, with ■ or ◆ | Filled amber with dark text and the same shape |
| Gone | Cannot be undone; a memory, a desk or an agent is lost | Paper with a red edge and text, with × | Filled red with the same shape |

| Action | Level |
|--------|-------|
| Send, answer a question, the last button to start, restore, create, open or copy | Forward |
| "Answer" and "Details" in the list of what waits, for what is stopped | Forward |
| Open, rename, edit, save, move, restore, mark as done, close, cancel, not answer, log out | Plain |
| Allow once, do not allow | Plain, both. None is pushed |
| Stop the current work, stop an agent, stop its process | Careful, ■ |
| Close a matter | Careful, ◆ |
| Any button that would send "no restrictions" or "run everything without asking", while that is chosen | Careful, ◆ |
| Delete a desk, delete an agent, reset a desk, start a new session, with or without clearing the screen | Gone, × |

- The shape is drawn before the words, and is not read out. The words of the button say what it does.
- A dialog whose last button is "careful" or "gone" has a band in that colour on its top edge that says why:
  "Interrupts the work", "Cannot be opened again" or "Cannot be undone". The band is a part of its description for
  a screen reader.
- In such a dialog "Cancel" is at the start of the row and the last button at its end. On a narrow window they are
  below each other, the last button first, 20 pixels apart.
- A button of the level "gone" on a page is never the direct neighbour of one of another level: at least 32 pixels
  or a line are between them.
- A button that cannot be pressed has a dashed edge, no fill and grey text, whatever its level.

## States

| Level | Meaning | Look | What is in it |
|-------|---------|------|---------------|
| Stopped | Goes on only after an answer of the operator | Filled red, ■ | Waits for permission, waits for an answer, permission settings to be applied again |
| Fault | Broken or not arrived | Red edge and text, ▲ | Error, a limit that is used up, the connection is lost, a list from the server is cut |
| Attention | Asked for, or soon a problem | Light amber with an amber edge and text, ◆ | A request for action, context of 80 percent or more, a limit that is nearly used up, a state that is not known |
| Your turn | Not urgent, but next is the operator | Bold ink, ○ | Waits for instructions, done |
| At work | No need to look | Bold green, ▶ | Sending, thinking, running a tool |
| Quiet | Nothing happens, or nobody is there | Grey, – | Idle. Not connected, with a dashed edge and a grey face |

- A state is always said in words. The shape and the colour only repeat its level, and the shape is not read out.
- A list or a page uses these looks wherever it names the state of an agent, the kind of a thing that waits, a
  notice of the connection or a mark of a [limit](usage-limits.md) or of the context.
- On a seat, somebody who is stopped also has a red edge on the plate and the light behind the figure. The light is
  only for them, no more for an error.
- On the tile of a desk, the shapes of the first three levels are drawn at the face of the agent. The line below
  the name still says the states in words.
- Red that is filled on a page means "stopped" only. The dangerous buttons there have an edge, so that they do not
  compete with it.

## Text

| Kind | Size | For |
|------|------|-----|
| Subject | 26 px bold, on a narrow window 22 | The name of the desk or the agent, the heading of a dialog. One on a page |
| Statement | 20 px bold | What an agent that is stopped asks, a question, the name on a tile, the title of a matter, the headings on the board |
| Text | 16 px, bold for headings on a paper | Text, buttons, fields, other things that wait, the command that asks for permission |
| Label | 14 px bold | Names of fields, states, the band of a dialog |
| Source | 14 px, grey | Who, where and when, notes, ids, the reset of a limit |

Nothing is smaller, except the plate of a seat on a narrow window, which may use 13 pixels. The sizes are fixed
names in one place; no part of the page has a size of its own. Pictures made of a letter are not text here.

In a question card the question is the largest text and not the word "question". In a permission card the command
has the size of the text and wraps.

## Colours

The green of the board, the wall and the paper keep their role. New are an edge for buttons and fields, amber, a
green for text, and two reds: one to fill, one for edges and text. The values are in one file, for a light and a
dark display.

- Text has a contrast of at least 4.5 to 1 with what is behind it. The edge or the fill of a button, a field, a
  state or a bar has at least 3 to 1 with what is around it. Both hold for every pair that a page draws, light and
  dark, also for a hint in an empty field. Buttons that cannot be pressed keep it for their text.
- The edge of a button is not the colour of the thin lines inside a paper, which have no such duty.

## Pages

**The list of desks**, wide: at the left what waits, and below it the matters without a desk; at the right the
desks and the lobby. Without anything that waits and without such matters the right side takes the whole width.
Below 900 pixels of width it is one column: what waits, the desks, the lobby, the matters.

**What waits**: a face, the state with who, where and when, the statement, and its buttons directly below it.

**A desk**: the wall goes over the whole width and has the way back, the desks beside, the name of the desk and the
people. The seats go on in a new row if they do not fit, and each row but the last stands on a thin edge of the
board. At the end of the people is an empty seat to start an agent. On the board, wide: at the left the matter, the
lead, what the others are doing and the message to the lead; at the right what waits. Without anything that waits
the left side takes the whole width. Below 900 pixels it is one column, and what waits comes first.

On a narrow window the seats stay in one row that scrolls sideways, as today. So the row has the same height for
three agents and for ten, and what waits is on the first screen. A seat is wide enough for its marks in one line.

**The last row of a desk and of the lobby** has an edge around it and its name in it, for example "Actions for
ai-settings". At its start is the button to copy the team, at its end the button to reset and the one to delete the
desk. So the name of the desk is next to the buttons that end something, also when its head is out of sight.
A name of 64 characters wraps and moves no button out of the row's edge.

**An agent**, wide: below the head the use of the context and the [limits](usage-limits.md) as bars, two beside each
other, with a mark on the bar at 80 percent. On a narrow window they are the first thing in the settings, and the
head has one mark, as the usage limits say. In the settings the name of a field, its choice and its button are in
one row if they fit. New session, and stopping the agent, are in an edge of their own at the end of the settings.

## Folded on a narrow window

[Narrow](phone-layout.md) is a window of up to 640 pixels. There these controls are behind one button each. The
button is on the page and opens the controls below itself, in the page.

| Page | Button | Behind it |
|------|--------|-----------|
| A desk, at the end of the line of its name | "Actions and order" | Rename, start an agent, copy the team, the order of the agents; then, after a line, the name of the desk with reset and delete |
| The list of desks, at the end of the line of its heading | "Create and order" | Create a desk, the order of the desks, the order of the agents |
| The lobby, at the end of the line of its heading | "Start and reset" | Start an agent; then, after a line, reset |
| Below the seats, if agents are not connected | How many are not connected | Each of them with its name, restore and delete |

- What waits, the people, the matter, the work of the others, and a conversation are never folded.
- Each is closed when its page opens and stays as the person left it until the page is left. A new state from the
  server, a new connection and a change of the width of the window do not open or close it.
- The button says whether it is open, also to a screen reader. Its controls come next in the order of the Tab key.
  Escape inside does not close it, because it covers nothing.
- A dialog that was opened from inside stays open when the window gets wider or the connection is new, as today,
  and the focus goes back to its button when it closes.
- The outcome of an action is told where it is told today, not behind the button.
- The empty seat and the last row are not drawn there, since the folds hold their buttons.
- Somebody without the role for any of the controls behind a button does not get the button.
- The [heights](phone-layout.md#measure) of the phone layout still hold.

## Not included

- A choice of colours or sizes by the person, and new pictures.
- What the pages do not know today, for example for how long something has waited.
- The look of Markdown that an agent wrote, except its size.

## Checked

- Every action of the table and every state of the table: level, shape, words; that no shape is in the name of a
  button or a state for a screen reader.
- The contrast of every text and every edge that is drawn on the twelve pages of the draft, light and dark, at
  1440, 390 and 360 pixels, measured from the page in a browser. That the same measurement finds a text and an edge
  that are too weak.
- That no size of text exists outside the list, and none of the old names of colours.
- Heights of at least 40 pixels for what a finger presses, and no page that scrolls sideways.
- A desk with 0, 1, 3 and 10 agents; 20 things that wait; names of 64 characters; English and Japanese.
- The folds: closed at first, open after a new state, a new connection and a wider window; a dialog opened from
  inside survives both; the order of the Tab key; the focus after the dialog.
- That each button does what it did: the tests of the actions stay as they are, apart from the way to the button.
- The measures of the phone layout.

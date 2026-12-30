---
title: Look
description: Colours for what is dangerous and what is urgent, five kinds of text, and the contrast they have to keep.
status: accepted
last_updated: 2026-12-30
related_adrs: [5]
related_specs: [places, phone-layout, usage-limits, agent-permissions, assignments]
---

# Look

The operator asked on 2026-12-28 for a colour that tells a dangerous action, for colours that follow the
importance of a state, and for sizes of text that separate the overview from the details, on the green of a
blackboard. Of two drafts the operator chose one, and took small text that is not that small from the other.

This spec covers appearance and the words in the table at the end.
See [places](places.md) for positions and each action's spec for when it
appears and can be used, including [Restore](starting-agents.md#restore).

## Actions

Everything that has the shape of a button has one of four levels. Links in a text, the headings that open and
close a part, tabs, checkboxes and fields have none and keep the look of text or of a field.

| Level | On the page | As the button in a dialog that carries it out |
|-------|-------------|-----------------------------------------------|
| Forward | Filled green, bold | The same |
| Plain | Paper with a grey edge | The same |
| Careful | Paper with an amber edge and text, with its shape | Filled amber with dark text and its shape |
| Gone | Paper with a red edge and text, with × | Filled red with × |

Under a [name plate](places.md#buttons-under-a-name-plate) and in
[Settings](agent-settings.md#after-stopping-an-agent), Restore is Plain
with a green edge and green text on paper. Reserve filled green for the
way forward. Delete keeps its Gone cross and red edge until confirmation.
Both follow the disabled rule below.

The first line that fits decides:

| Button | Level |
|--------|-------|
| "Allow this once" and "Deny" of a permission card | Plain, both. Neither is pushed |
| Delete a desk, delete an agent, reset a desk, start a new session with or without clearing the screen: the button that opens the dialog and the one in it that carries it out | Gone |
| Stop the current work, end an agent, end its process: the same two, or the only one | Careful, ■ |
| Close a matter or a conversation between agents: the same two | Careful, ◆ |
| "Start", "Create and start", the button that starts one row of a copy again, and "Apply" or "Reapply" for an agent permission, while the client shows its warning about a choice that this button would send | Careful, ◆. "Create and start": if one of the agents has the warning. The button of a row: if this row has it |
| Get a code and open the approval page at the login; send a message; send the answer to a question; save or create in a form for a name, a title or a goal; "Move" in its dialog; "Start" in the dialog; "Create and start"; "Open the desk" after a copy | Forward |
| In the list of what waits: the button of a row that is [stopped](#states) | Forward |
| Every other button, so also to cancel, to go back, to decline, to close a result, and to drop what was not started and close | Plain |

There are two warnings today: that everything can be done on the host, and, where agents are started, that this may
be so. "Change" knows only the first. This spec adds no warning.

- A shape stands before the words, and is not read out. The cross that takes a file out of a message is a plain
  button and not this shape.
- A button that cannot be pressed has a dashed edge, no fill and grey text, whatever its level.
- The dialogs of the levels "careful" (■ and closing a matter) and "gone" have a band on the top edge in the colour of
  the button that carries it out, with the shape and a reason: "Interrupts the work", "Cannot be opened again" or "Cannot be
  undone". A screen reader gets the reason with the heading. A dialog that is careful only for a permission has no
  band; its warning stays where it is.
- In a dialog with a band, "Cancel" is at the start of the row and the button that carries it out at its end. On a
  [narrow](phone-layout.md) window they are below each other, "Cancel" last, at least 20 pixels apart. When only a
  button to close is left, for example after a reset, there is nothing to separate, and the band stays.
  This is the order on the screen only: the first focus and the order of Tab are as the page has them. The first focus
  is never on the button that carries it out.

## States

A fact about an agent, a thing that waits or the connection has one of six levels.

The [button for waiting cards in a conversation](conversation-cards.md#placement-and-words) uses Forward and the mark of what waits.

| Level | Look | Agent | In the list of what waits | Elsewhere |
|-------|------|-------|---------------------------|-----------|
| Stopped | Filled red, ■ | Waits for permission, waits for an answer | A question or permission, permission settings to be applied again, a request that cannot be shown: all that the client counts as stopped | — |
| Fault | Red edge and text, ▲ | Error | Ended with an error | The connection is lost. A limit that is used up. In a conversation: a turn that ended with an error, and a message that was not taken |
| Attention | Light amber, amber edge and text, ◆ | A state that is not known, or a word the client does not know | A request for action | The login ends soon. The two warnings about a choice of permission ([above](#actions)). Context of 80 percent or more. A limit that is nearly used up |
| Your turn | Bold ink, ○ | Waits for instructions, done | — | — |
| At work | Bold green, ▶ | Sending, thinking, running a tool | — | Connecting |
| Quiet | Grey, – | Idle. Not connected, with a dashed edge and a grey face | — | — |

- The words are those of today and say it all. Colour and shape repeat the level, and the shape is not read out.
- **Each fact has its own mark and its own level.** An agent that works, whose last turn ended with an error and
  whose limit is at 95 percent, has on its seat "running a tool" (at work) and "7 days: 95%" (attention), and in the
  list of what waits a row "ended with an error" (fault). Nothing sums them up.
- The seat of an agent whose own state is "stopped" also has a red edge on the plate and the light behind the
  figure. An error has no light any more.
- **The number of things that wait**, in the bar and on the tile of a desk, is said in two parts: what is stopped, with
  the look of that level, and all that waits, in bold ink. The words are those of today, cut at their comma. Without
  anything stopped there is only the second part.
- What is stopped has a red edge of 6 pixels: at the start of its row in the list, at the top of the plate of a seat,
  and at the top of the tile of its desk.
- A question or permission card has the mark "stopped" above its heading, and below it the line that the agent waits,
  while the agent waits for this answer and it can be given. Otherwise the card says what it says today, without the
  two ([words](question-card.md#words-on-the-cards)).
- On the tile of a desk the shape of the agent's own state is at its face if the level is stopped, fault or
  attention. Context and [limits](usage-limits.md#not-included) have no shape there. The line below says the states
  in words, as today.
- **A mark does not look like a button.** Both can have an edge in the same colour, so their form differs a little, as
  the operator asked on 2026-12-28: a button has an edge of 2 pixels and round corners of 8 pixels, a mark an edge
  of 1 pixel and corners of 3 pixels. A mark is lower than a button and does not change under the pointer. This holds
  for every level, also for the filled ones.
- The marks in a table of [assignments](assignments.md#colours-of-the-marks) are not of these levels. They tell what an
  agent wrote about a piece of work: a disc or a ring of 22 pixels with a sign in it, and the word beside it.
- Which limits are shown, when, and with what words, is said only in [usage limits](usage-limits.md); this spec gives
  the marks and bars their colours.
- Every other notice, for example that a list is cut, that a request has no known end, or that a setting is being
  applied, stays ordinary text.
- On a page, outside a dialog, a mark, the red edge of a row, a seat or a tile, and a button that are filled red mean
  "stopped" and nothing else. The filled part of a bar is none of these: a limit that is used up is drawn there in the
  red of a fault.

## Text

| Kind | Size | For |
|------|------|-----|
| Subject | 26 px bold, 22 on a narrow window | The heading of a desk, of the conversation with an agent, and of a dialog |
| Statement | 20 px bold | What a row of the list says if it is stopped, what the lead reached, a question, the name on a tile, the title of a matter, the headings on the board |
| Text | 16 px, bold for headings on a paper and names on a seat | Text, buttons, fields, the other rows of the list, the content of a permission |
| Label | 14 px bold | Names of fields, states and marks, the band, the name on a seat on a narrow window |
| Source | 14 px, grey | Who, where and when, notes, ids, the reset of a limit |

On a narrow window the state and the marks on a seat may have 13 pixels. Nothing else is smaller than 14. In
Markdown the text is 16 and its code 14 pixels. The code of the login has 32 pixels. Letters that stand for a picture
are not text here. The titles in the list of closed matters are text, in bold. The heading of what waits is a heading
on a paper.

In a question card the question is a statement and the word "question" a label.

## Colours

The green of the board, the wall and the paper keep their role. New are an edge for buttons and fields, amber, a green
for text, a weaker green for the bar of a step that is in progress, and two reds: one to fill, one for edges and text.
All of them, and the sizes of text, are names in one style sheet, colours with a value for the light and one for the
dark display. No other place has a value of its own. The board has thin lines for decoration; they are not part of the
table below.

| What is drawn | Against | At least |
|---------------|---------|----------|
| Text, also the hint in an empty field and the text of a button that cannot be pressed | What is behind it | 4.5 to 1 |
| The edge or the fill of a button that can be pressed, of a field, a checkbox and a mark with an edge | What is around it | 3 to 1 |
| The edge of a bar, and the filled part of a bar | What is around it, and its empty part | 3 to 1 |
| The disc or ring of a mark of assignments, and the sign in a disc | The paper, and the disc | 3 to 1 |
| The ring of the focus | What is around it | 3 to 1 |

The thin lines inside a paper are no edges of this kind. What lies under the shade of a dialog is not measured.

## New words

| English | Japanese |
|---------|----------|
| Interrupts the work | 作業が中断されます |
| Cannot be opened again | 開き直せません |
| Cannot be undone | 取り消せません |

## Checked

- Each line of the two tables that decide a level, at the real button or mark, with its shape. For the warnings:
  a start, a copy and a row started again, each with both warnings and with none; "Change" with its one warning and
  with none; a copy of which only one agent has the warning; and the change of the level when the choice changes.
- A question: the answer is forward, declining and closing are plain. A reset that has ended: closing is plain.
- That no name of a button or a state for a screen reader has a shape in it, and that the band is read with the
  heading.
- The example of the three facts, on the seat, in the list and on the tile.
- The edge and the corners of a button and of a mark, for each level that both have.
- The contrast table in a browser, from what is drawn: light and dark, at 1440 and 360 pixels, on the login, the
  list of desks, a desk with and without something stopped, a conversation with its settings closed and open, and
  the dialogs for a question, a permission, a start, a copy, a deletion, a reset, a closing and an ending; with a
  chosen, a focused and a disabled control. The same measurement finds a text, an edge and a bar that are too weak.
- That no style outside the one sheet has a size of text or a value of a colour.
- That the page never scrolls sideways at 360 pixels, and the [measures](phone-layout.md#measure) of a narrow window
  still hold, in English and Japanese.
- The tests of the actions pass unchanged, except where they name a colour or a size.

## Not included

- A choice of colours or sizes by the person, new pictures, and what the pages do not know today.

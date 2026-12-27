---
title: Moving around
description: How dialogs close, how desks and agents are ordered, and how to go from one desk to the next.
status: draft
last_updated: 2026-12-27
related_adrs: [5]
related_specs: [desk, first-release]
---

# Moving around

Wishes of the operator after the first use on 2026-12-27. Nothing here sends
anything to the server.

## Closing by a click outside

A click or tap beside a dialog closes it if nothing is lost by that. It does the same as
the close button.

| Dialog | Click outside |
|--------|---------------|
| Conversation with an agent | Closes. The unsent text is kept, as with the close button |
| Question, tool permission | Closes. It answers nothing, the draft is kept, and the list still shows the request |
| Name of a room, title and goal of a matter | Closes while the text is as it was at the start. After a change it stays |
| Confirmation of a move, a deletion, a session reset, closing a matter | Stays |
| Any of them while its request is under way | Stays |

The press and the release both have to be outside, so selecting text beyond the edge
does not close anything. A click that belongs to a dialog on top never closes the one
below it. Escape works as before.

## Order of desks and agents

Two choices, one for the desks and one for the agents. Each is kept in the browser, is the
same for every desk, and changes nothing for others.

| Choice | Desks | Agents |
|--------|-------|--------|
| What waits first | Default. Stopped work, then other open items, then as the server lists them | — |
| Name | By name | Default |
| Latest answer | The newest answer of any of its agents first | The newest answer first |

- An answer is the end of a turn: the newest `result` that the agent itself has in its
  transcript, also one that failed. Steps within a turn change nothing, so working agents
  do not swap places all the time.
- Those without a known answer come last, by name. That includes an agent whose last
  answer was cleared, or lies before the part of the transcript that the server sent.
- The lead stays first at its desk. The waiting list at the top keeps its own order:
  what is stopped has to be seen in any case.
- "Latest answer" is offered only to those who receive transcripts.
- The order of the agents applies to the seats of a desk, of the waiting room and of
  agents without a known room, to the tiles, and to the list of what the others say.
  Lists to choose an agent from stay ordered by name.
- An item that has the keyboard focus keeps it when its place changes.
- A stored value that is not known counts as the default.

The order in which rooms were created and agents were started is not offered. The server
does not tell it ([kaoiro issue 2048](https://github.com/sakuraiyuta/kaoiro/issues/2048)).

## From desk to desk

- A desk shows links to the one before and the one after it, with their names, in the
  order of the list of desks. The first has none before it, the last none after it.
- A swipe to the left opens the next desk, a swipe to the right the one before. The
  links do the same for mouse and keyboard.
- The new desk replaces the old one in the history, so that "back" leads to where the
  person was before the first desk. It starts at the top of the page.
- The waiting room has no desk and is not part of the row.

A swipe counts only if all of this is true. Otherwise the browser does what it always does.

- One finger, from start to end, for at most 0.8 seconds.
- At least 64 pixels sideways, and at least twice as far as up or down.
- It starts more than 24 pixels from the left and right edges of the window, which
  belong to the "back" gesture of some systems.
- It does not start in something that scrolls sideways itself, such as the row of seats
  or a code block that is wider than its place, nor in a text field.
- No dialog is open and no text is selected.

On touch screens the browser's own "back" by pulling the page sideways is off.

## Where a conversation opens

A conversation opens at its end, with the newest entry in view. It stays at the end while
entries arrive, while late content such as a formatted text changes its height, and while
the window changes its size. That ends when the person scrolls up, asks for earlier
entries or opens the details of a tool, and begins again when they scroll back to the end.

## Name of a desk

The button to rename a desk is next to its name. Deleting stays at the end of the page.

## Time left for a login code

The page never shows more minutes than the server gave.

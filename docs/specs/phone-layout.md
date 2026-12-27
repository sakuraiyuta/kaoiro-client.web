---
title: Phone layout
description: How the pages use the small window of a phone, with the heights they have to keep.
status: draft
last_updated: 2026-12-27
related_adrs: [5]
related_specs: [first-release, moving-around, desk]
---

# Phone layout

The operator sent pictures from a phone on 2026-12-27. Its window is 360 by 575 CSS
pixels, with the bars of the browser around it. In a conversation, about a third of the
height was left for the log, and with a long name less than a fifth.

"Narrow" below means a window of up to 640 pixels of width. Nothing here removes a
function, and a wider window changes only where the text says so.

## Measure

At 360 by 575, with the longest names and texts the server accepts left aside:

| Page | Has to hold |
|------|-------------|
| Conversation, agent idle, nothing typed | The log has at least 340 pixels |
| Conversation, agent working | The log has at least 300 pixels |
| Every page | The bar at the top has at most 60 pixels |
| List of desks, nothing waiting | The names of the first two desks are visible without scrolling |

Targets for a finger stay at least 40 pixels high. Nothing scrolls sideways but the row
of seats.

## Conversation

- **Head.** Face, name and state in one row; the close button at its end. Model, use of
  the context and id move into the settings. If the context is at 80 percent or more, it
  is said next to the state, as on the seat.
- **Settings and filter.** One row: the settings, closed, and the two filters with short
  names. Opened, the settings take the whole width below.
- **Writing.** The field and the send button share a row. The field has one line and
  grows with the text up to five; where the browser cannot do that it has two.
- **Hint inside the field**, at every width: the empty field says whom the message goes
  to, and how to send it with the keyboard. The second part is left out on devices whose
  main pointer is a finger. On a narrow window the label above the field is not shown any
  more; it is still read out.
- The line for the outcome takes no room while there is nothing to say.
- The button to stop the work has a row of its own, only while the agent works or the
  outcome of a stop is shown.

## Bar at the top

One row on a narrow window: the name of the application, what waits, and a button that
opens a menu with the language, the account and the logout. The state of the connection
and an expiring login are shown in a row below, only while there is something to say.
Escape, a click outside and a choice in the menu close it, and the focus goes back to its
button.

## List of desks

- The row of faces is 72 pixels high on a narrow window.
- If a desk has more agents than faces, the number of the others is shown after the faces,
  at every width.
- At every width the line below the name says who works, waits for the operator, has an
  error or is not connected, by name and state, and then how many others there are. All
  of them together are the agents of the desk, none twice.

## Words

The page calls the place of a team a desk, in both languages, also in the forms, notes
and errors where it was called a room. The waiting room keeps its name.

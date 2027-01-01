---
title: Phone layout
description: How the pages use the small window of a phone, with the heights they have to keep.
status: accepted
last_updated: 2027-01-01
related_adrs: [5]
related_specs: [first-release, moving-around, desk]
---

# Phone layout

The operator sent pictures from a phone on 2026-12-27. The page gets 360 by 575 CSS
pixels there, without the bars of the browser. In a conversation, about a third of that
was left for the log, and with a long name less than a fifth.

"Narrow" below means a window of up to 640 pixels of width. The [conversation width](moving-around.md#conversation-width) follows its own rule.
[Places](places.md) says where the parts of a conversation are. No function and no information is removed; the text says where it moves. The
controls of a desk and the choices of an order are [folded](places.md#folds).

## Measure

| Page | Has to hold |
|------|-------------|
| Conversation, agent idle | The log is at least 340 pixels high |
| Conversation, agent working, button to stop shown | The log is at least 300 pixels high |
| Every page, nothing to say about the connection or the login | The bar at the top is at most 60 pixels high |
| List of desks | The names of the first two desks are visible without scrolling |

The measured case: 360 by 575, no keyboard on the screen, text size of the browser not
changed, English and Japanese, connected, settings closed, empty field, names of up to ten
characters, no outcome shown. For the list: nothing waits, up to eight agents at a desk, no
lead chosen.

In every other case the numbers give way, not the content. Notices, a longer text,
a bigger font and a keyboard on the screen take the height they need. The log
then keeps at least 120 pixels, and the conversation as a whole scrolls if that does not
fit, so that every control can be reached.

With a keyboard on the screen this holds if the page gets smaller for it. The page asks the
browser for that (`interactive-widget=resizes-content`); Chrome on Android since version 108
and Safari since 27.3 are examples that follow it. If the page does not get smaller, the 120
pixels are not promised. A real phone is checked before the client is published: the height
of the log with the keyboard open, and that the field, the send button and the close button
can be reached.

Targets for a finger stay at least 40 pixels high, except links within a text. The page itself never scrolls sideways.
The row of seats does, and content that needs its form does so in itself, such as code and
the output of a tool.

## Seats

The [buttons under a plate](places.md#buttons-under-a-name-plate) scroll
with their seat, outside every fold. Keep the pair on one line with the
same padding and gap, each target at least 40 by 40 px. Widen a short seat
from 116 px as needed to fit both labels and the cross, up to 200 px at
the normal 16 px button text size. With enlarged text let the seat grow
to keep both actions legible.

## Conversation

- **Head.** Face, name and state in one row; the close button at its end. A use of the
  context of 80 percent or more is said next to the state, as on the seat, and so is the
  [mark for a usage limit](usage-limits.md#where-it-is-shown), by the same rule as on the seat.
- **Model, use of the context, [limits](usage-limits.md) and id** are at the start
  of the [settings dialog](agent-settings.md), beside the way to
  [rename](changing-agents.md#name) the agent. A viewer sees only the id below the
  name: the model, the use of the context and the limits are not sent to a viewer
  ([usage limits](usage-limits.md)).
- **Work status.** Below the head, [folded to one line](dashboard-gaps.md#1-the-status-line-in-the-agent-view)
  until it is opened.
- **A low window of any width**, at most 800 pixels high, has the use of the context and the
  limits in the settings dialog too, and the folded work status
  ([little room](dashboard-gaps.md#little-room)).
- **Settings and filters.** The Settings button and two short filter labels share
  a row where they fit. The [help for delivery marks](delivery-results.md)
  sits beside Messages when that box is checked. Opening Settings leaves the
  log in place beneath it.
- **Writing.** The field and the send button share a row. The field has one line and
  grows with the text up to five, then it scrolls; where the browser cannot do that it has
  two lines.
- The button to stop the work has a row of its own, only while the agent works or the
  outcome of a stop is shown.

The [waiting-card button](conversation-cards.md#placement-and-words) shares the stop row.

## Field for a message

This is for every width, in the conversation and on the desk.

- The empty field says to whom the message goes and how to send it with the keyboard. The
  second part is left out on devices whose main pointer is a finger. The hint is cut at the
  end if it is longer than the field, and has the contrast of other text.
- The send button names the key as well, for people with a keyboard and when the field is
  not empty: as its tooltip and for screen readers, on every device.
- The label above the field stays for screen readers. It is seen on the desk, where
  nothing else next to the field says whom it is for. In a conversation the head says it.
- What the line below the field tells today stays: not connected, session being reset,
  sending, passed on, refused, not confirmed. It takes no room while there is nothing to
  say, and is announced as before.

## Bar at the top

- It stays at the top of the window by the rules of [places](places.md#the-bar-at-the-top).
- One row: the application's mark, what waits, and a button "Menu". After the login that holds at every width and in both
  builds, so that the page does not move when something begins or ceases to wait. The operator decided it on 2027-01-01.
  A window wider than 640 pixels shows the full logo in place of the mark. Assistive technology reads the
  name of the client for both. Menu shows and hides the language, the [notification controls](places.md#bar),
  the account and the logout. Before the login it has only the language, and only a narrow window has it: a wider one
  shows the language in the bar. [Custom CSS](own-css.md) is at the bottom of the page, not in the menu.
- The bar is folded after the login at every width, and before it in a narrow window. Only a folded bar has the
  rows described here. Before the login, a wider window has what there is to say among the rest of the bar, and it
  wraps where it has to.
  Up to 1,100 pixels the folded bar has a second row, only while there is something to say: the state of the
  connection with the time of what is shown, the button to connect now, and an expiring login. They can all be
  there at once. A wider window has them in the first row, between the logo and what waits, and long words wrap there.
  At every width of the folded bar the second row has the two about notifications.
  With saved consent, a registration failure links to the notification settings even with the menu closed. If the link disappears while the dialog
  is open, closing the dialog returns focus to Menu.
  An unconfirmed removal takes precedence and stays visible even at login.
  None of these moves Menu: it stays at the right end of the first row, and what waits stands just
  before it where the two fit on one row.
  The place of the state of the connection stays in the page, without a height, when it has nothing to say, so that a
  screen reader is told of the next message.
- The menu is a part of the page that is shown or hidden, not a dialog. Its button says
  whether it is open. Tab goes from the button through it. Escape closes it from the button
  or from inside, and the focus goes to the button; an Escape that closes the list of
  languages does only that. A click or a focus elsewhere closes it and is not taken away.
  A press on the bar that is not on a control, such as on its scrollbar, its free space or
  a notice, leaves it open. Choosing a language leaves it open.
- What has the focus when the window changes its width or the login ends follows the rule
  in [moving around](moving-around.md).

## List of desks

- The row of faces is 72 pixels high on a narrow window.
- At every width, a number after the faces says how many known members are not drawn
  there, also those the server knows only by name.
- At every width, the line below the name says how the members are. Everybody known to
  belong to the desk is counted once, by the state that the seat shows. Up to three are
  named with their state, those the operator is needed for first, then errors, then those
  who work. The others are a number: "and 5 more". Opening the desk shows everybody.
- If a list from the server was cut, the line says "at least", with the number of all
  known members if none is left to count. Somebody whose state is not known is not called
  "not connected".

## Words

The place of a team is a "desk" (机) wherever the page says "room" (ルーム) today:

- the messages about the list of rooms and an unknown room,
- creating, renaming, deleting and moving, with their confirmations, notes and refusals,
- the matters of a room that is gone, and the choice of a room in the settings.

The waiting room is the ロビー in Japanese, as in the bundled dashboard. Names of the protocol in the code stay.

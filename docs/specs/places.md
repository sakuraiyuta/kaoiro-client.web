---
title: Places
description: Where things are on the pages, and which controls a narrow window folds away.
status: accepted
last_updated: 2026-12-30
related_adrs: [5]
related_specs: [look, desk, moving-around, phone-layout, resetting-a-desk]
---

# Places

The page is a room seen from the desk of the operator: the wall with the people behind, the board in front with
papers on it. The operator chose this on 2026-12-28 together with the [look](look.md), wanted the name of a desk next
to its dangerous buttons, and wanted the controls of a desk and the choices of an order folded away on a phone.

**What does not change.** Every control is there for the same people and under the same conditions as today, and
does the same. The lead stays first, and the orders are those of [moving around](moving-around.md).
The work of the other agents folds at every width. Nothing is left out in a narrow window.

"Narrow" is up to 640 pixels, as in [phone layout](phone-layout.md). Two columns need more than 900 pixels.

## Bar

For operators, [Notifications with tabs closed](closed-notifications.md#on-this-browser)
sits next to the [page switch](notifications.md#the-switch). Both move into
[Menu](phone-layout.md#bar-at-the-top) on a narrow screen. Warnings stay outside it.
When the connection and login status is empty, it gives up its reserved width
so the link to waiting requests has room.

## Pages

**The list of desks.** Two columns: what waits and below it the matters without a desk; the desks, the lobby and the
agents without a known room. The paper of what waits also has the questions that were asked back and the line that
says that the questions cannot be read ([questions for later](later-questions.md#what-waits)). The button of the
questions that are over stands below the matters and counts as nothing, like the link to the closed matters. If the
first column has nothing, the second takes the whole width. The link that shows
all closed matters does not count as something in that column: without anything that waits and without an open matter
there is one column, and the link is at its end, where the matters are. One column: what waits, the desks, the lobby,
the agents without a known room, the matters.

**A row of what waits** has the face, the state with who, where and when, what it says, and its buttons directly
below that.

**A desk.** The wall goes over the whole width and has the way back, the desks beside, the name of the desk with
its controls, and the people. The board begins with what waits and the matter.
Up to 900 pixels, what waits comes first, above the matter. It comes first
also in the order of the Tab key and for a screen reader at every width.

Above 900 pixels the matter is on the left and what waits on the right.
What waits takes 630 pixels or half the width of the row including the gap,
whichever is less. The matter takes the rest after the gap. The two papers
have the height of the taller one. If only one paper is shown, it has the
whole width. A question asked back is enough for the paper of what waits.

Everything below has the whole width, from the lead's [report](desk-sheet.md)
to the last row. Open the [fold for the others](team-work.md#the-paper-with-the-others)
to read their reports. The message to the lead follows that fold.
While the operator types a message to the lead and the papers at the top
are above the window, the field stays where it is as waiting requests
arrive or go away. If they are in view together with the field, they
push it down as they grow; the next key brings it back into view.

**The seats.** In a wide window they go on in a new row if they do not fit, and each row but the last stands on a
thin edge of the board. In a narrow one they stay in one row that scrolls sideways, as today, so that ten agents
take the height of three. A seat is wide enough for "Context 91%" and "5 hours: used up" in one line.
The empty seat is drawn as an outline with a plus and its words. If it cannot be pressed, its words and outline are
grey.

**A conversation.** In a wide window the use of the context and the limits are below the head, two beside each
other; in a narrow one they are where [usage limits](usage-limits.md) and [phone layout](phone-layout.md) put them.
In the settings, a field has its name, its choice and its button in one row if they fit. The buttons for a new
session and to end the agent are in an edge of their own at the end of the settings. The button to stop the current
work stays above the field for a message.

## Controls of a desk

| Control | Wide | Narrow |
|---------|------|--------|
| Rename a desk | Next to its name | Fold of the desk |
| Order of the agents, at a desk | At the end of the line of the name | Fold of the desk |
| Start an agent | At a desk and in the lobby: an empty seat after the last one | Fold of the desk, fold of the lobby |
| Copy the team | Start of the last row of the desk | Fold of the desk |
| Reset, delete a desk | End of the last row | Fold of the desk, at the end |
| [Change the lead](desk-lead.md) | On the lead's paper or in the last row of the lobby | On the lead's paper or in the fold of the lobby |
| Reset the lobby | End of the last row of the lobby | Fold of the lobby, at the end |
| Create a desk, order of the desks, order of the agents | Next to the heading of the desks | Fold of the list |
| [Agent conversations](agent-conversations.md#opening-and-reading) | Next to the heading of the desks, also while the desks are unknown | Fold of the list |
| Restore and delete an agent that is not connected | Below the seats, as today | Fold of those not connected |

On the page of a desk that the list does not have, the button to start an agent is below the sentence that says so, at
every width.

**The last row** is at the end of a desk and below the seats of the lobby, with an edge around it. It begins with
the name: "Actions for ai-settings". So the name is next to the buttons that end something, also when the head of
the desk is out of sight. A long name wraps. The buttons to reset and delete are at least 32 pixels away from any
other. The lobby has no button to copy or delete, as today.

## Folds

| Fold | Its button | Where the button is |
|------|------------|---------------------|
| Of a desk | "Actions and order" | At the end of the line of its name |
| Of the list | "Actions and order" | At the end of the line of its heading |
| Of the lobby | "Start, lead and reset" | At the end of the line of its heading |
| Of the lead's status line | "Status line of NAME" | In that heading at every width, while "Where it stands" is shown |
| Of the other agents at a desk | "What the others say they do" | In the heading of their paper at every width |
| Of those not connected | "2 not connected" | Below the seats |

- The controls open below the line of the button, inside the page, and push the rest down. The buttons to reset and
  delete come last, after a line and the name of the desk.
- The fold of those not connected has what the page has there today for the agents with a seat who are not connected:
  the name, restore and delete. Agents known only by name stay outside, with the link that opens them, and with
  "not connected" or "state not known" as today; their buttons to restore and delete stay next to them.
- What waits, the people, the matter and a conversation are never folded.
  A [permission recovery row](permission-recovery.md#where-to-act) opens an agent's settings
  and focuses the permission heading.
- Only operators see the [lead's paper](desk-sheet.md#the-lead). Its status line
  has a button only when the lead has a report. The paper of the others has
  its own button whenever it has rows, even for a viewer.
  Other folds have a button only if the person has at least one control inside.
  A viewer has the buttons of the list and desk with only the orders behind them.
- A fold is closed when a page opens. After that only its button changes it. It keeps its state while the page is
  open, also while the button is not there: the window is wide, or a new connection has no list of desks yet. Another
  desk is another page.
- Each lead has a separate fold on that page. The first report for that
  lead shows the button closed. A change of lead uses the new lead's fold.
  Returning to a previous lead or getting the report back after a reconnect
  restores the choice for that lead.
- The button says whether it is open, also to a screen reader, and its controls follow it in the order of the Tab
  key. Escape does not close it, because it covers nothing.
- The outcome of an action is told where it is told today, outside the fold.

## Dialogs of these controls

A dialog belongs to the page and not to the place of its button. Closing a fold, a change of the width, a list that
is gone during a new connection, and a button that moves or goes away do not end it and lose neither what was typed
nor its result. It ends as today: by the person, by its own rules after a new connection, when the role is lost, and
when the page is left. For the reset of a desk, [its spec](resetting-a-desk.md) holds unchanged.

When it closes, the focus goes to the first of these that can be seen and take the focus:

1. the button that does the same in the layout of that moment,
2. the button of the fold that has it,
3. the next place by the [rule for the focus](moving-around.md#where-the-focus-goes).

If the width changes while a control has the focus, the same rule holds.

## New words

| English | Japanese |
|---------|----------|
| Actions for NAME | NAME の操作 |
| Actions and order | 操作と並び順 |
| Start, lead and reset | 起動・まとめ役・リセット |
| N not connected | 未接続 N 人 |

A waiting room without a name of its own is "ロビー" in Japanese, and there its last row says "ロビーの操作", without a
space before の.

## Checked

- Each line of the table of the controls, wide and narrow, for an operator and a viewer: there, or not there, as
  before. The lobby without copy and delete.
- One column and two at 900 and 901 pixels; folds at 640 and 641.
- On a desk, with and without the matter, the lead's report keeps its width.
  When something arrives or goes, or the width crosses 900 pixels, the open
  dialog, the text in the matter form and the message to the lead, and the
  focus stay as they were. The row above the report can change height.
- The list of desks with nothing that waits and no open matter is one column; with only something that waits, and with
  only an open matter, it is two. A dialog that is open and the focus stay when the number of columns changes.
- At 360 by 575 pixels, with three and with ten agents, folds closed, connected, names of up to ten characters:
  the heading of what waits and the state of its first row are seen on a desk without scrolling.
- The folds: closed at first; open after a new state, after a new connection during which the list of desks was not
  there, and after narrow, wide, narrow; closed at the next desk; the order of the Tab key.
- For renaming, starting, copying, creating and deleting: the dialog is opened from a fold, then the window gets
  wide, then the connection is new. The dialog, its target and the typed text are still there. Two tests follow from
  there. One cancels: no request that changes something was sent. The other waits until the button can be pressed
  and confirms: the requests that change something are those of today, in their number and order, for a copy the
  desk and then one start for each row that is chosen. What a dialog only reads, such as the numbers of a deletion or a saved
  directory, is asked for as often as today and is not counted here. What becomes of a copy or a reset that is
  under way when the connection is lost is said in [copying a team](copying-a-team.md) and
  [resetting a desk](resetting-a-desk.md).
- After each of these dialogs the focus is where the rule says, for each of its three cases.
- A reset that runs while the fold closes and the width changes: its result stays until it is closed.
- Names of 64 characters, 20 things that wait, no agent, English and Japanese: nothing overlaps, and the page does
  not scroll sideways.
- The [measures](phone-layout.md#measure) of a narrow window still hold.

## Not included

- An order or a place that the person chooses, and anything that the client does not know today.

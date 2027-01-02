---
title: Places
description: Where things are on the pages, how many seats a desk shows at first, which controls fold away and at which width, how the bar at the top stays, and what a reload comes back to.
status: accepted
last_updated: 2027-01-02
related_adrs: [5]
related_specs: [look, desk, moving-around, phone-layout, resetting-a-desk]
---

# Places

The page is a room seen from the desk of the operator: the wall with the people behind, the board in front with
papers on it. The operator chose this on 2026-12-28 together with the [look](look.md), wanted the name of a desk next
to its dangerous buttons, and wanted the controls of a desk and the choices of an order folded away on a phone.

The lead stays first, and the orders are those of [moving around](moving-around.md).
The work of the other agents folds at every width. In a wide window a desk shows
[one row of seats](#seats-of-a-desk) at first. Nothing is left out in a narrow window.

"Narrow" is up to 640 pixels, as in [phone layout](phone-layout.md). Two columns need more than 900 pixels.

## Bar

For operators, [Notifications with tabs closed](closed-notifications.md#on-this-browser)
sits next to the [page switch](notifications.md#the-switch). Both are in
[Menu](phone-layout.md#bar-at-the-top) at every width. Warnings stay outside it.
When the connection and login status is empty, it gives up its reserved width
so the link to waiting requests has room.

[Menu](phone-layout.md#bar-at-the-top) holds [Custom CSS](own-css.md),
[Session events](session-history.md#reading-events),
[Connected clients](connected-clients.md) and [Users](users.md), in that order.
Custom CSS is there for everybody, also before login; Session events requires
an operator login and a workspace, Connected clients the server capability,
and Users the operator role. Closing one of these windows returns focus to Menu. When the page was opened with the mark that leaves the own style
out and a text is kept, a line right below the bar says so. It scrolls with the page and is not part of the bar.

## The bar at the top

The operator asked on 2026-12-29 for the bar to stay at the top of the window while the page scrolls
([issue 4](https://github.com/sakuraiyuta/kaoiro-client.web/issues/4)).

- In a window at least 500 pixels high the bar stays and the page moves below it. In a lower one, such as a phone in
  landscape or a page zoomed far in, it scrolls away with the page. This is for the screen; a printout is as before.
- While it stays, it takes at most half of the height of the window. A higher bar, as with several notices or very
  large text, scrolls in itself, and every control in it, also in the opened menu, can be reached and is seen with its
  ring when it has the focus.
- What the browser moves into view does not come to lie behind it: a control that the Tab key reaches in either
  direction, with its ring, what takes the focus in the usual way, and what `scrollIntoView` shows. PageDown and Space
  skip no line. The page reads the height of the bar and keeps that much and 8 pixels free at its top
  (`scroll-padding-top`). A script reads it, because the height depends on the width, the language, the notices and the
  size of the text.
- Dialogs are drawn over it, and nothing else of the page is.
- On a scrolled page, a bar that gets higher or lower, as by a notice, leaves the lines that the person reads where they
  are, as far as the browser keeps the place. A higher bar covers that much more of the top of the view.
- A focus that is set without a scroll (`preventScroll`), as when a control goes away
  ([where the focus goes](moving-around.md#where-the-focus-goes)), does not move the page, so the bar may cover what
  has the focus then.
- Going to another desk still starts at its top.
- The number of what waits and, after the login, the logo take the person to the top of the list of desks, also from a
  scrolled place or a desk, and "back" then returns to the place that was left. A focus that comes into the bar leaves
  the page where it is.

## Pages

**The list of desks.** Two columns: what waits and below it the matters without a desk; the desks, the lobby and the
agents without a known room. The paper of what waits also has the questions that were asked back and the line that
says that the questions cannot be read ([questions for later](later-questions.md#what-waits)). The button of the
questions that are over stands below the matters and counts as nothing, like the link to the closed matters. If the
first column has nothing, the second takes the whole width. The link that shows
all closed matters does not count as something in that column: without anything that waits and without an open matter
there is one column, and the link is at its end, where the matters are. One column: what waits, the desks, the lobby,
the agents without a known room, the matters.

On the tile of a desk, the line with the names and states is at least two lines high. Within these, a state whose word
is longer or shorter does not move what is below. Long names are shown whole: when they need more than two lines, the
tile grows and what is below moves.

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
to read their reports. The message to the lead follows that fold. See the
[report reply controls](desk-sheet.md#reply-to-a-report) for the placements
within the individual reports.
While the operator types a message to the lead and the papers at the top
are above the window, the field stays where it is as waiting requests
arrive or go away. A paper above the field that is in view, also one with
reports, pushes the field down when it grows below the line that the
browser keeps in place. The next keystroke that types or moves the caret
brings the line being written back into view.

When the start of a new connection [arrives in time](connection.md#connection), the field, its focus, the caret and an
IME composition stay, as long as the same addressee can be written to and the same rows can be read. For the place on
the page two things are done: the state shown is not replaced before the start is there, and the papers with the
reports keep their height [for a time](desk-sheet.md#when-there-are-no-rows).

**The seats.** In a wide window a desk shows [one row of them at first](#seats-of-a-desk). Opened, they go on in new
rows, and each row but the last stands on a thin edge of the board. In a narrow window they stay in one row that
scrolls sideways, so that ten agents take the height of three. A seat is wide enough for "Context 91%" and
"5 hours: used up" in one line.
The empty seat is drawn as an outline with a plus and its words. If it cannot be pressed, its words and outline are
grey.

**A conversation.** In a window with room the use of the context and the limits are below the head, two beside each
other; in one with [little](dashboard-gaps.md#little-room) they are where [usage limits](usage-limits.md) and [phone layout](phone-layout.md) put them.
[Agent settings](agent-settings.md) open in a dialog above the conversation.
Below those limits, above the Settings button and the filters, stands the
[work status](dashboard-gaps.md#1-the-status-line-in-the-agent-view); where the limits are not there it follows the head.

## Seats of a desk

With many agents the seats filled a wide window and pushed the reports below it. The operator decided on 2027-01-02,
after pictures of the result, that a desk shows one row at first
([issue 106](https://github.com/sakuraiyuta/kaoiro-client.web/issues/106)). This holds for every desk page in a window
that is not narrow. The list of desks does not change, and neither does a narrow window, whose one row scrolls sideways.

- **One row.** It holds the seats that would stand in the first row if all were shown: the lead first, then the others
  in the [chosen order](moving-around.md#order-of-desks-and-agents), as many as fit side by side, and at least one.
- **Nothing to fold.** If the seat of every agent stands in the first row, there is no button. The empty seat for
  starting an agent follows as always, in the next row if it does not fit.
- **Something to fold.** The seats after the first row and the empty seat are not shown: a screen reader and the Tab key
  do not reach them. Below the wall, at its right end, is the [button](#folds) of the fold. Closed it says how many
  agents are folded away; open it offers one row again. Open, all seats are shown, and the empty seat after them.
- **What the folded seats show.** While closed, the button has a mark for each kind below that a folded seat
  shows, with the number of such seats. A seat counts in each kind that it has.

| Mark | A folded seat counts if | Shape |
|------|-------------------------|-------|
| Errors | its state is an error, or a limit of it is used up | ▲ |
| Waiting | its state is one that the seat shows as stopped: it waits for a permission or an answer | ■ |
| Not connected | its agent is not connected | – |
| Warnings | its context is used to 80 percent or more, a limit is nearly used up, or the client does not know its state | ◆ |

  The words and the shapes are [those of a seat](look.md), so the mark is never a colour alone. A viewer gets the kinds
  that the seats of a viewer show. A seat that waits counts also when no request of it has arrived, and also when
  [what waits](#pages) lists it: the list and the mark may then say it twice.

- **Changes.** Another width of the window, another order, an answer that moves a seat when they are ordered by it, a
  member that comes or goes, and a new state can move a seat into or out of the first row and change the number and
  the marks. The page does not scroll for it, and nothing is announced.
- **Focus.** Pressing the button leaves the focus on it. If the seat that has the focus is folded away, by a narrower
  window, another order or another member, the focus goes to the button. If the button goes away because all seats fit,
  the rule for [where the focus goes](moving-around.md#where-the-focus-goes) holds.
- **Under a folded seat.** Its [Restore and Delete](#buttons-under-a-name-plate) are reached by showing the rows. The
  Restore of the offline agents of a desk, on the board, stays as it is.
- **Kept.** It is one of the [folds](#folds) of the page: closed when a desk opens, kept while it is open, also through
  a narrow window, and open again after [a reload](#after-a-reload).

### Checks for the row of seats

| Case | Expect | Negative control |
|------|--------|------------------|
| 15 agents, 1610, 1440, 901 and 700 wide; open and close | One row with the lead first, the number of the others on the button; open, all seats and the empty one; one row again | Take a fixed number for a row, or show the empty seat while closed |
| Agents that fill the row exactly, and one fewer | No button. The empty seat goes to the next row, or stays in the first | Offer to show none |
| Folded agents, one each: an error, a permission awaited with its request, an answer awaited with no request arrived, not connected, 80 percent of the context, a limit nearly used up, an unknown state; operator and viewer | A mark and the number for each kind that the seats of that person show, in the order of the table | Leave out a waiting seat because its request is listed, or because none arrived |
| One folded agent that waits and has 80 percent of the context, one that waits with a limit used up, one with an error and a limit used up | The first counts in Waiting and Warnings, the second in Waiting and Errors, the third once in Errors | Count a seat in one kind only, or drop the other kinds of a waiting seat |
| The same state on a seat of the first row and on a folded one | The number counts the folded one alone | Count the shown seats too |
| Change the lead, so that a folded agent comes first | The first row, the number and the marks follow | Keep the row of the former lead |
| Resize, change the order, add and remove an agent, let an answer move a seat | The first row, the number and the marks follow, and the page does not scroll | Decide the first row once, when the page is drawn |
| Focus on the last seat of the first row, then narrow the window so that it folds | The focus is on the button | Leave the focus on the page body |
| Focus on the button, then the last folded seat comes into the first row: a member leaves, or the window widens | The button goes, and the focus follows the rule | Leave the focus on the page body |
| Closed, Tab through the wall, and read it with a screen reader | Folded seats are not reached | Hide them from sight only |
| Open, then reload; open, go to another desk and back; narrow to 640 and widen | Open after the reload, closed at the other desk and on the way back, open after the width changes | Lose it on a reload, or keep one choice for all desks |
| 360 and 640 wide | One row that scrolls sideways, no button | Fold a narrow window |

## Buttons under a name plate

Keep each action next to its agent so the operator can pick the right one
even at a full desk ([issue 20](https://github.com/sakuraiyuta/kaoiro-client.web/issues/20)).

- At a desk and in the lobby, only an operator sees the pair, only for
  a seated agent known to be disconnected. Include the lead. A tile and
  a seat without a known room have no pair.
- The face and plate make one link to the conversation. Directly below it,
  outside the link, put "Restore" and "Delete" side by side in that order.
  Tab stops on Restore even when unavailable, then on Delete if enabled.
  Show only the verbs.
  Keep the accessible names `launch.restoreNamed` and `change.removeNamed`
  with the agent's name. On reorder, both buttons and any focus on them
  follow the seat by agent id, even for equal names. Pressing on one
  button and releasing on another does nothing.
  A launch notice stays in the page above the desk, so it can move the
  link under the pointer. Its height depends on the text and number of
  notices. Keeping them in the page leaves each result readable without
  covering the work or reserving space for an unknown height. Ignore repeat
  clicks on the link. Also ignore a plain pointer click anywhere on
  that link less than 500 ms after clicking a button of the same seat.
  Keep keyboard, modified clicks and the middle mouse button working as usual.
- Keep the bottoms of the plates level within each row, including seats
  without buttons. Leave space below those plates for the same button
  height when a row has a pair. Empty space has no action. Keep the pair
  clear of the edge of the board. Only these two buttons use 8 px padding
  on each side at all widths. Keep 8 px between them. Reserve the width
  of each enabled button so the row stays still when it becomes disabled.
  At 190 px both labels and the cross fit on one line.
  See [phone layout](phone-layout.md#seats) for smaller seats.
  The operator sees [points of running work](running-work.md#where-and-when) above the face.

  With 16 px Noto Sans CJK JP and the buttons from `base.css`, Chrome 157
  measured 174.56 px in English (77.97 and 88.59 px) and 130.03 px in
  Japanese (52.02 and 70.02 px), including the 8 px gap in both totals.
  With the usual 14 px padding the English pair took 198.56 px.
- There is no second list or fold for Restore and Delete. Agents known only by
  name keep their count, state, links and individual controls below the
  seats. A notice after Restore there can move a seat, another name
  or a different action under
  [a second press](moving-around.md#a-second-press-in-the-same-place).
  [Restoring several agents](restoring-agents.md), the conversation,
  failed starts, requests and confirmations keep their own rules. No
  server changes or new permissions.
- On resize keep focus on the same button. On cancelling Delete return to
  its opener if usable. If the agent connects or is deleted and the focused
  button or opener disappears, follow the
  [focus rule](moving-around.md#where-the-focus-goes). Focus the top
  dialog's heading, otherwise the page heading. Leave focus
  elsewhere alone. Never send it to another agent's Delete.

### Checks for the pair

In Chrome use both languages and colour schemes at 360, 390, 640, 641,
900, 901, 1280 and 1440 px. Check [contrast](look.md#colours) for enabled
text against paper, edges against the wall and disabled text against the wall.

| Case | Expect | Negative control |
|------|--------|------------------|
| Restore at the top of a 390 px desk in each language, then show several notices | The desk follows the notices down. Each result can be read and closed without covering a seat | Float a notice over the desk, clip later results or leave a fixed gap with no notice |
| Desk with 15 offline agents, then a mixed row and the lobby, including long names | One pair per offline seat, aligned plates, visible focus rings and reachable last pair | No second list, clipped labels, overlap or page overflow |
| Switch a neighbour between thinking and using a tool every 500 ms and change host availability, with order fixed | The same buttons stay at the same coordinates and keep their targets | No jump on enable or disable, including in a scrolled row |
| Swap two seats between press and release over the other agent's button | Focus follows the original agent id | No restore request or Delete confirmation |
| Focus Restore, lose the host, try click, Enter and Space, then regain the host. Repeat while a request is pending or unconfirmed | Tab still reaches the same Restore with its description and focus stays there | No request while unavailable, focus transfer or automatic retry |
| Viewer, connected agent, unknown state or unknown room | Conversation link where there is a seat | No seat actions |
| Host present, absent, missing from a cut list or list pending | [Restore descriptions](starting-agents.md#restore) match. Delete still opens its confirmation while live | No visible host sentence, restore without a host or automatic send on return |
| Connection lost, request pending or outcome unknown | Respect each action's existing restrictions | No duplicate request or bypass through a seat |
| Two equal names, click or keyboard | Restore once for the chosen id, or confirm [Delete](changing-agents.md#delete) for that id | Neither button opens the conversation, even if the launch notice moves the seat and a second click or tap lands 6 px away. Cancelling sends nothing |
| Focus a button, resize, reconnect the agent or delete it, also during confirmation | Focus as above | No lost focus or focus taken from another control |
| Two offline agents known only by name at a desk | Their own controls and the group action | No seat pair for either |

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
| [Reset all desks](resetting-all-desks.md#where-and-who) | In a row named "All desks" at the end of the list | Fold of the list, at the end |
| Create a desk, order of the desks, order of the agents | Next to the heading of the desks | Fold of the list |
| [Agent conversations](agent-conversations.md#opening-and-reading) | Next to the heading of the desks, also while the desks are unknown | Fold of the list |
| [Reports of all desks](reports-of-all-desks.md#where-and-who) | Beside Agent conversations | Fold of the list |
| [Restore offline agents](restoring-agents.md) across all desks | Next to the heading of the desks | Fold of the list |
| [Restore offline agents](restoring-agents.md) at this desk | Below the seats, before agents known only by name | Same |
| [Restore and delete one offline agent](#buttons-under-a-name-plate) | Under its plate or beside its name if it has no seat | Same |

On the page of a desk that the list does not have, the button to start an agent is below the sentence that says so, at
every width.

**The last row** is at the end of a desk and below the seats of the lobby, with
an edge around it. It begins with the name: "Booking site". So the name is
next to the buttons that end something, also when the head of the desk is out
of sight. A long name wraps. The buttons to reset and delete are at least 32
pixels away from any other. The lobby has no button to copy or delete, as
today.

## Folds

| Fold | Its button | Where the button is |
|------|------------|---------------------|
| Of a desk | "Actions and order" | At the end of the line of its name |
| Of the list | "Actions and order" | At the end of the line of its heading |
| Of the lobby | "Start, lead and reset" | At the end of the line of its heading |
| Of the lead's status line | "Status line of NAME" | In that heading at every width, while "Where it stands" is shown |
| Of the other agents at a desk | "What the others say they do" | In the heading of their paper at every width |
| Of the [seats](#seats-of-a-desk) in a wide window | "Show N more", open "Show one row" | Below the wall, at its right end |
| Of the [work status](dashboard-gaps.md#1-the-status-line-in-the-agent-view) in a conversation | "Work status" | In the line of that section |
| Of the [running work](running-work.md#where-and-when) in a conversation | "Running work (N)" | The heading of the list |

- The controls of a desk, of the list and of the lobby open below the line of the button, inside the page, and push the
  rest down. The buttons to reset and delete come last, after a line and the name of the desk, or "All desks" in the
  fold of the list.
- What waits, the matter and the messages of a conversation are never folded. Of the people, a desk in a wide window
  shows one row at first.
  A [permission recovery row](permission-recovery.md#where-to-act) opens an agent's settings
  and focuses the permission heading.
- Only operators see the [lead's paper](desk-sheet.md#the-lead). Its status line
  has a button only when the lead has a report. The paper of the others has
  its own button whenever it has rows, even for a viewer.
  Other folds have a button only if the person has at least one control inside.
  A viewer has the buttons of the list and desk with only the orders behind them.
- A fold is closed when a page opens. The only exception is [a reload](#after-a-reload) that opens again what was open.
  After that only its button changes it. It keeps its state while the page is
  open, also while the button is not there: the window is wide, or a new connection has no list of desks yet. Another
  desk is another page. The two folds of a conversation are closed whenever the conversation opens. They belong to it
  and not to the page: a change of desk under a conversation that stays open leaves them as they are, and a reload
  opens them again.
- Each lead has a separate fold on that page. The first report for that
  lead shows the button closed, unless a reload opened this fold again. A change of lead uses the new lead's fold.
  Returning to a previous lead or getting the report back after a reconnect
  restores the choice for that lead.
- The button says whether it is open, also to a screen reader. What it opens follows it in the order of the Tab key,
  but for the seats, which stand before their button. Escape does not close it, because it covers nothing.
- The outcome of an action is told where it is told today, outside the fold.

## After a reload

A reload of the same address comes back to what the person was reading. The operator decided this on 2026-12-30
([issue 18](https://github.com/sakuraiyuta/kaoiro-client.web/issues/18)). It holds for a desk and for the list of desks.
The same holds for a tab that the browser put away to save memory and loads again when the person returns to it, where
the browser tells the page so (`document.wasDiscarded`, as Chrome does). Below, "reload" means both.

**What the person sees.**

- The [folds](#folds) that were open are open again as soon as the page is drawn, also those of a conversation that
  the address names. Which seats are folded is settled before the page goes to its place.
- Then each line is where it was in the window, as far as the page is the same. A bar that has another height than
  before the reload, as with a notice, makes no difference. A page that is shorter now shows its end.
- The page goes there once: when the reports of the desk, on the list those of the lobby, are no longer awaited, and
  after that the [course](desk-sheet.md#the-course) of the lead, if there is one, has its form as a band or a list. The
  screen does not show the reports before that. If the connection is [live](connection.md#connection) and no reports
  are asked for, or they cannot be read, it goes at once. Before the connection is live, and so also during a login, it
  does not go. Until it goes, the page is where the browser put it.
- If the reports take longer than 5 seconds from the moment the page is drawn, it stays where it is. The time that the
  connection takes before that does not count.
- Whatever the person does on the page first ends it, and the page does not move by itself any more: the wheel, a
  touch, a key, or a press, also on the scrollbar. A mouse that only moves does not, nor do the keys of a reload:
  F5, Ctrl or Cmd with R, also with Shift, and Ctrl, Cmd or Shift alone. If this happens before the page is drawn, as
  with the press of a new login, the folds stay closed too. After that they are open already and stay so.
- Another reload before the page is there keeps the place of the first.
- If the address names an open conversation, the page behind it comes back. The conversation opens
  [at its end](moving-around.md#where-a-conversation-opens), as always, with its folds as they were.

**What is kept.** The address, how far the page was from the top of the window, and the names of the open folds: ids and
a number, no text of a person or an agent. It is written when the page is left, into the `sessionStorage` of the tab,
and taken out by the next load, whether that uses it or not. A browser that puts tabs away does not tell them when it
does, so there it is also written when the tab goes out of sight or comes back. If the browser refuses its storage, or
if what is there does not have this form, a reload is as without this, also for the folds: what is there is taken out
and ignored, and the router starts as always.

**As before.** A page that was opened anew, or that "back" reaches from another site; "back" within the client; a tab
that was put away by a browser that does not say so. A reload does not bring back unsent text, the focus, a dialog
without an address, notes about actions, nor a list that a button opens, such as the closed matters and the questions
that are over.

It is part of the router, because that knows the address. A step within the client, as with
["back"](#the-bar-at-the-top), does not run it. Nothing is written while the person reads, and the server is not asked
for anything more.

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
| Show N more | ほか N 人を表示 |
| Show one row | 1 段に戻す |
| Errors N | エラー N |
| Waiting N | 待ち N |
| Not connected N | 切断 N |
| Warnings N | 警告 N |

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
- The folds: closed at first, but for [a reload that opens them again](#checked-after-a-reload);
  open after a new state, after a new connection during which the list of desks was not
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
- The bar, in a real browser: the list of desks and a long desk scrolled to the middle and to the end, at 360 and 1440
  pixels, in both languages and colour schemes, with and without a notice. Tab backwards and forwards through a long
  page, `scrollIntoView` and PageDown: nothing with the focus, nor its ring, is behind the bar, and no line is skipped.
  A window 499 and 500 pixels high. A bar over half the window: each control is reached and seen. A link of a status
  line that lies under the bar does not get the click. In the print preview the bar is at the start only.
- In Chrome and Firefox, "back" from the list to a place on a desk that is lower than the end of the list, and to the
  end of a desk with the course of a report as a band: the page is at the place that was left.
- The opened menu in a bar that scrolls: grabbing the scrollbar with a mouse and a flick with a finger from the free
  space or a notice move the bar and leave the menu open. A press on another control of the bar or on the page closes it.
- The place [after a reload](#after-a-reload), by its own table below.
- A phone held upright with the keyboard on the screen, tried by making the window lower than 500 pixels: the bar
  scrolls away and the page does not jump.

### Checked after a reload

In a real browser, while the state of an agent changes every half second. "Back" means: the same line at the same height
of the window. Each way of the last column has to make its row fail. What does not need a layout is also a unit test.

| Case | Expected | Fails with |
|------|----------|------------|
| A desk at its middle and its end, the folds of the lead's line and of the others closed and open, and the list; at 1440, 1280, 390 and 360 pixels, both languages and colour schemes, reports 350 ms late; Chrome, Firefox and WebKit | Back | Going when the page is drawn, without the reports; going before the lead's course has its form; folds not kept |
| The same reload while the connection is lost and the bar is higher | Back | Keeping the scrolled distance instead of the place in the window |
| In Firefox, the end of a list with a panel in the lobby | Back | Writing only at `pagehide`: the reports are gone by then |
| Before the reports are there: wheel, a touch, PageDown, Tab, a press, dragging the scrollbar; the mouse only moves | Where the person left it; back for the mouse alone. The folds that were open stay open; if it happens before the page is drawn, they stay closed | Not listening to one of them; closing the folds when it happens after the page is drawn |
| Reports after 4 s, after 5.6 s, never; the start of the connection after 7 s | Back, not, not, back; open folds are open each time | No limit; a limit that counts from the load |
| Reload again before the page is drawn, and again before the reports, also with the real keys F5, Ctrl+R and Ctrl+Shift+R; Ctrl+End before the reports | Back to the first place; at the end that was there for Ctrl+End | Writing the place of the page that is still at its top; taking the keys of a reload for something done on the page |
| In Chrome, a tab that is put away while another one is in front, and then is chosen again: a desk with the fold of the others closed and open, and the list | Back | Writing only when the page is left; looking only for a reload |
| The person goes to another site and comes "back" | As without this | Coming back after every load from the history |
| A login that is needed first; the page opened anew; another desk before the first is drawn | As without this, the folds closed | Going also after the press of the login; not looking at the kind of the load, or at the address |
| Storage that refuses; something else kept in its place: text without lines, `null`, a number, an object, a list, the address alone, a distance that is blank or no number | As without this, the folds closed, without an error, nothing left in the storage unless it refuses the removal, and "back" within the client works | Reading it without care, so that the start of the router ends there |
| A conversation is open, then closed | The page behind is back both times; the log is at its end | Leaving the page alone while a conversation is open |
| The browser says that the page goes, but it stays; the person scrolls and reloads | Back to the later place | Writing only the first time |
| A desk that is shorter after the reload | Its end | Waiting for the old height |

## Not included

- An order or a place that the person chooses, and anything that the client does not know today.

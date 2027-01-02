---
title: Moving around
description: How dialogs close, also what "back" does while a window is open, how desks and agents are ordered, where a conversation opens and how it is resized, and how to go from one desk to the next.
status: accepted
last_updated: 2027-01-02
related_adrs: [5]
related_specs: [desk, first-release]
---

# Moving around

Wishes of the operator after the first use on 2026-12-27. No new message to the server
and no change of the server.

Where the controls of a room are is also said in the [first release](first-release.md),
and when seats move in [desk](desk.md).

## Closing by a click outside

A click beside a dialog closes it if nothing is lost by that.

| Dialog | Click outside closes it |
|--------|---------------|
| Conversation with an agent | Yes; the unsent text is kept. Not while an interrupt that was asked for in it has no outcome yet |
| [Persona details](persona-details.md) | Yes |
| [Agent settings](agent-settings.md#cancelling-and-separate-actions) | Only with an empty draft, no result rows and no operation under way, subject to the [gap after End](agent-settings.md#after-stopping-an-agent) |
| Question, tool permission | Only if all of this is true: the connection is live, the agent waits for this request with the content that the card shows, and no answer was given or the last one was refused. Then the list still leads to the same card with its draft. Otherwise the card may be the only place that shows what happened, and it stays, also when it is not known whether an answer arrived |
| Name of a room, title and goal of a matter | Only while the text is as it was at the start and no request is under way |
| [Notifications with tabs closed](closed-notifications.md) | Yes. Choices before the first opt-in last only in the dialog. |
| [Custom CSS](own-css.md#the-place-to-write) | Yes; what was written stays while the page is open |
| [Change the lead](desk-lead.md) | Only while the selection is as it was at the start and no request is under way |
| Start of an agent | Only while everything is as it was at the start and no request is under way |
| [List of waiting cards in a conversation](conversation-cards.md#placement-and-words) | Yes |
| [List of agent conversations](agent-conversations.md#opening-and-reading) | Yes |
| [Connected clients](connected-clients.md) | Yes |
| [Session events](session-history.md#reading-events) | Yes, even while reading |
| [History of a status line](status-line-history.md) | Yes |
| [Restore offline agents](restoring-agents.md#one-confirmation) | Never |
| Confirmation of a move, a deletion, a session reset, closing a matter or a conversation between agents, ending or restarting an agent, [the number of status lines kept and erasing them](status-line-history.md#the-two-questions), [resetting a desk](resetting-a-desk.md) | Never |

- "Outside" is the darkened area around the dialog on top. Dialogs below and the page
  take no clicks at that time.
- Press and release of the main button, or one tap, both outside. A press that began
  inside, for example to select text, and a drag or a cancelled touch close nothing.
- The same dialog has to be on top from the press to the release, and the table is read
  at the release. If the dialog on top closes by itself in between, for example because
  its request succeeded, the one below stays.
- If [an explanation](standing-explanations.md#the-mark) is open in the modal at pointerdown,
  the first backdrop press dismisses that explanation alone. Native light dismissal can happen
  before the modal sees the click. The first Escape and its repeats also leave the modal open.
- The click does only this. Nothing under it is activated.
- It sends nothing to the server and answers nothing.
- The close and cancel buttons and Escape work as before. While a dialog cannot be dismissed,
  or first asks, Escape closes neither it nor one below, however often it is pressed.
  [Back](#back-with-a-window-open) does what Escape does.
- When the conversation fills the [available width](#conversation-width), there is no
  outside to click. Use the close button.

The dialog of a question or a permission opens at its start, with the focus on its title,
so that a long one is read from the top and no button that answers it has the first focus.

After any dialog the focus goes back to what opened it, by the rule below if that is gone
or cannot take the focus.

## Back with a window open

On a phone "back" is the usual way to close what lies on top of a page
([issue 102](https://github.com/sakuraiyuta/kaoiro-client.web/issues/102)). While a
[window](look.md#windows-over-the-page) is open, the back button or the back gesture of the
browser does to the window on top what Escape does, and the page under it stays.

- The window on top closes as by Escape, with what was typed in it where Escape drops that.
  The page and its address stay. A further "back" is for the next window. Once no window is
  left, "back" leaves the page as before.
- A window that cannot be dismissed now, or first asks, stays or asks as with Escape, however
  often "back" is used.
- An open [explanation](standing-explanations.md#the-mark) is closed alone, as by Escape.
- The conversation with an agent is no window here: "back" closes it as before, after the
  windows over it.
- What closes is what was on top when "back" was pressed, before the history moved. If it is
  gone or covered by the time the client is back, nothing closes. With no window at that
  time, "back" leaves the page, whatever opens right after.
- A conversation or a desk that the client is asked to leave while it is on its way back, for
  example because the agent was deleted, is left once it is back, if the page still shows it.
  Of several such moves the last one is made.
- If the history moves again in the moment before the client is back, for example by a second
  "back", the browsers differ: the window may close or stay, and the page may go one step
  back or not. At most the window that was chosen closes, the address and the page agree, and
  the next "back" works as usual.
- Without a window, and for "forward", nothing changes.
- A conversation that the client closes itself, for example because its agent was deleted,
  closes no window.
- "Back" sends nothing to the server and answers nothing.

The browser moves first; the client then goes back to the entry that it showed and closes the
window. It adds no entry to the history. What can be seen of it: the address is the one before
for a moment, and a scrolled page can be drawn at its top for one frame. The way back took at
most 48 ms in Chrome, 22 ms in Firefox and 73 ms in WebKit, in two runs of ten tries each on one desktop.

One limit: in Chrome, a reload within the way back leaves the address of the page before in
the entry of the page that was shown, so that "forward" no longer leads there.

"Back" leaves the page as before where the client cannot act:

- The page before belongs to another document, as for the first page after the client was
  opened by an address or reached from another site.
- The browser has no Navigation API.

The HTML standard says that an open window takes a "close request" before the history does.
Whether a browser on Android turns the system "back" into a close request is a matter of that
browser, and was not checked on a device. Nor was the swipe "back" of iOS.

### Checks for "back"

Press the button of the browser itself. `history.back()` and the automation's "go back" are
cancellable and user-initiated under other conditions, and do not stand for it.

| Case | Expect | Negative control |
| --- | --- | --- |
| Open a desk from the list, edit the matter, type, press back, then back again | The dialog closes and the desk stays with the same address. The second shows the list | Do not return to the entry: the list shows at the first |
| Conversation, then Settings, then a confirmation; back three times without touching the page | The confirmation, Settings and the conversation close in this order; the desk stays | Take the conversation for a window |
| A window with a request under way; back twice | It stays both times. After the request, back works as before | Close without asking whether it can be dismissed |
| The copy dialog with rows that could not start; back | The question that Escape shows | Close it without asking |
| An explanation open in a window; back | The explanation alone closes | Close the window with it |
| The agent is deleted while a window outside its conversation is open | The conversation goes, the window stays | Let the window take the client's own return |
| A window open after a step back; forward | Goes forward as before | Act on every move in the history |
| Reload, open a window, back | The window closes | Forget the entry on a reload |
| Another window takes the place of the top one before the client is back | Nothing closes | Close what is on top at that time |
| The history moves elsewhere before the client is back: a second "back", a link, a removed entry | At most the chosen window closes; the address and the page agree; later moves work as usual | Keep waiting for the entry |
| A window opens, or another takes its place, between the move and its report | Nothing new closes; with no window before the move, "back" leaves the page | Choose what is on top after the move |
| The agent is deleted from the server while the client is on its way back; then back, forward and reload | The conversation goes once the client is back, and the address says so | Drop the move that was asked for |
| Another desk is asked for on the way back | That desk is shown once the client is back | Drop the move that was asked for |
| Open the client by the address of a desk, open a window, back | Leaves the page as before | - |
| A desk scrolled far down; open a window, back | The desk is at the same place afterwards | Render the other page in between |

Make the entries of a check by real clicks. The back button of Firefox skips entries that
were added without one.

## Pressing a button

Keep a press or a quick second tap from activating a control that has
moved under the finger. With one input at a time (finger, mouse, pen or
assistive technology), check where a click began on the following buttons.

- the action that carries out a confirmation with a warning band,
- Cancel, Close and Apply of [agent settings](agent-settings.md) itself,
- Restore, interrupting the current work and sending a message,
- allowing or denying a tool request and answering or declining a
  question on a [waiting card](conversation-cards.md),
- marking an item Done in the waiting list,
- a row of the [commands](slash-commands.md#the-list) in the message field.

Remember the button where the latest primary pointer went down. A press
outside a button or with a secondary mouse button allows no button.
If a covered button gets a click that began elsewhere, ignore the click
and forget the press. Other clicks leave the record alone.

In a confirmation with a [warning band](look.md#actions), ignore a press
on the action that carries it out if the press starts less than 500 ms
after opening or after the last ignored press on that action. The wait
also starts anew when the dialog reopens during a request or when a
warning band appears on an already open dialog. Holding a press longer
does not confirm. A fresh press after a gap of at least 500 ms
works as usual. The wait does not apply to Cancel, Close or checkboxes.
Changes within an open dialog, such as an updated preview of a desk
deletion, keep their existing checks on the target and availability.

Explain an early press so the person knows to pause. Keep an initially
empty `role="status"` region just above the actions. On an early press
of an enabled action, show “Wait half a second, then press again.”
(「0.5 秒待って、もう一度押してください。」). Further early presses
leave the same sentence in place. Clear it when the action becomes
unavailable, on the next accepted activation or when the confirmation
ends. A disabled action never shows the hint. Enabling it again leaves
the region empty until another early press. A click rejected only because
it began elsewhere gives no such message.

While the action button is present, reserve space for the full sentence
even if it wraps. Showing or clearing it moves neither button and takes
no focus.

The click need not report the same pointer type or id. Keyboard and
scripted clicks with a count of zero leave the record alone. A click
with no press on record works as usual. If a previous press elsewhere
is still on record, a control without a new press may take a second try.

### A second press in the same place

A repeat can start on the very control that gets the click and still
be a mistake. Only the following buttons start an extra check.

- the action that carries out a confirmation with a warning band,
- Restore beside a name without a seat at a desk or in the lobby,
- the buttons that open a waiting card, or the list of them, from a conversation
  or from a waiting list. The second press could check a box of the card, such as
  the [statement](conversation-cards.md#allowing-a-request-without-seeing-what-it-would-do)
  that a request is allowed unseen.

Cancel, Close and Apply in Settings still check for a press that
began elsewhere, such as on Cancel in a confirmation.
The buttons of a notice itself belong to separate results, and Restore under a
plate has its own [seat link rule](places.md#buttons-under-a-name-plate).

When the primary pointer goes down with the main button on a listed
button, remember that button, its viewport rectangle and the start time,
even if the confirmation rejects the press as early. Ignore the click
from that first press if it would activate a different control, even
after a long hold. For **every** subsequent main press starting inside
that rectangle less than 500 ms after the last press inside it began or
clicked, ignore its click if it would activate any other control. This
includes another instance of the same action, even with the same label.
Check the original rectangle even when the button moves or disappears.

Every main press inside the rectangle starts the 500 ms anew, also on
empty space or a disabled control, and so does its click. A repeat never
replaces the button or its rectangle; only a press on the original
button does. A primary press outside the rectangle ends the record,
even on empty space. After a gap of 500 ms ordinary rules apply. A long
hold of the next press does not lift the block.

If the browser cancels a primary press, as when it becomes a scroll,
forget only that press's own click. The button, its rectangle and the
interval stay. Keep the earlier rules for a second finger,
different pointer ids and clicks with a count of zero. Leave modified
and middle clicks on links, launch notices and the separate
[backdrop check](agent-settings.md#after-stopping-an-agent) unchanged.

### Checks for button presses

Test exact gaps with controlled timestamps. In Chrome, leave a margin
on either side of 500 ms so scheduling delays do not decide the result.

| Case | Expect | Negative control |
| --- | --- | --- |
| For each warning, press at 300 ms and 700 ms from opening, then at 1200 ms. Repeat on a short phone screen in both languages | One hint after the first press, still there after the second. Same button bounds and no send until the last press, then one send | Omit the hint, insert a new row on demand or extend the wait beyond 500 ms |
| Press early, then lose the connection in a confirmation that stays open. Also press while desk deletion is disabled pending counts | Only the existing warnings remain on loss. The hint keeps its space and stays empty while disabled and on becoming available again | Keep asking for another press, bring back a stale hint or collapse the reserved space |
| After an early press, use Cancel, reopen and use Enter or Space. Also try an unbanded dialog and a release over the action from elsewhere | No stale or misplaced hint. Cancel and keyboard activation still work | Show the hint for every rejected click or extend the wait to the keyboard |
| Disconnect during a press on End or on the interrupt button below the conversation. Lift over Restore, then tap separately | Neither action runs on release. The fresh tap restores once | Skip the button comparison. Also start beside the button |
| While holding End through disconnection, trigger Delete without a new press and dismiss it. Lift over Restore | Delete opens one confirmation. No restore is sent | A click outside the covered actions consumes the press |
| Reconnect during a press on Restore. Lift over End or the interrupt button below the conversation | End may ask. No stop, restore or interrupt request | Drop the press check on interrupt |
| Keep a draft, disconnect and hold the right edge of Delete below the conversation for a long name at 360 px. Reconnect and lift over Send | Draft stays unsent. A fresh press sends it once | Drop the press check on Send |
| Press one decision on a permission or question card and release on the other. Also report a new request during a press | No reply. The original card stays open with both decisions disabled when the request changes | Drop the press check on either decision |
| Hold Done in the waiting list and remove its row so another Done moves under the finger | No mark is cleared on release. A fresh tap clears just the second mark | Drop the press check on Done |
| Press the button that opens a permission card two, three and five times where a checkbox of the card comes to lie, on the box and on its label. From a conversation, from its list and from a waiting list | The box stays empty. A press after a gap of 500 ms checks it | Do not start the check on the button that opens the card |
| Open Delete, then send the confirmation a click without a fresh press. Also try a click after a right press | No deletion | Forget an accepted press or treat a right press as a left press |
| Press Delete two, three and five times in the same spot at 40 to 400 ms intervals. Also press at 300 ms and release at 600 ms | No request. A fresh press after a 500 ms gap or Enter or Space on the focused confirmation sends once | Drop the wait or omit restarting it after an early press |
| Hold Delete, open with Enter and lift after 500 ms | No request even though the opener remains | Let the key consume the touch record |
| Double tap the overlap in Japanese for End (360 x 440), new session with and without clearing (360 x 620), and desk reset (800 x 800) | No stop or reset. A fresh press after the gap works | Guard only agent deletion |
| Send a touch press and a mouse click with a different id, then try clicks without ids, a scroll and a second finger | The latest primary press still decides. A click with no record works, including the retry after a mismatch | Match by pointer type or retain a rejected press |
| Follow a seat link, use the checkboxes for closing a matter and resetting a desk, choose a file, drag and double-click the width grip, and reorder agents | Each still works | Suppressing pointer events or clicks outside buttons |
| At 360 × 900 in Japanese without model fields, hold a finger on End inside its confirmation, disconnect the agent and lift over Cancel of Settings. Try before and after the wait. Test Close with controlled coordinates | Settings stays open, no stop. A fresh tap after the gap closes it | Omit both the check on the first press's own click and the press comparison for the button under the finger |
| With the same setup, tap End early, disconnect and tap twice more on the exposed Cancel at 100 ms intervals | Settings stays open through all three taps, no stop | Forget the early press or protect only the next tap |
| Accept End, disconnect and repeat over Cancel at 390 × 844 in Japanese and 641 × 700 in English. Also repeat after starting a new session at 360 × 740 in both languages | One stop or session request. Settings stays open | Protect only early presses or only End |
| Choose a different desk at 390 × 844 in Japanese. Tap End early in its confirmation, disconnect and repeat where Apply now stands. Separately, hold End through disconnection and lift over Apply | Settings keeps the draft. No `move_agent` or stop | For the repeat, protect only dismissal buttons. For the hold, omit both the check on the first press's own click and the press comparison for Apply |
| At 641 × 700 in both languages, hold Delete inside its confirmation for a disconnected agent. Reconnect the agent to dismiss the confirmation. Lift over Cancel without a draft, then try over Apply with a different desk selected. With controlled coordinates, start on Cancel in the confirmation and lift over Cancel, Close or Apply in Settings | Settings stays open and keeps any draft. No `move_agent` or `delete_agent` | From Delete, omit both the check on the first press's own click and the press comparison for the button under the finger. From Cancel, omit just that button's press comparison |
| At 641 × 700 in both languages, confirm deletion in Settings. Just after the server refuses, press the same spot again less than 500 ms from the first press. Aim where Cancel appears without a draft and where Apply appears with another desk selected | One `delete_agent`, no `move_agent`. Settings stays open and keeps any draft | Limit the extra check on confirmations to End and new sessions in Settings |
| After closing an agent conversation, press Close conversation on the next one. Close a matter, wait for the reset confirmation to allow Reset, then reset the desk and close the result. Start an agent after deleting a desk. Dismiss the notice after ending a process or deleting an agent after a failed start | The next action works outside the old button or after a gap of at least 500 ms. Each new confirmation keeps its own wait | Block all quick presses or keep blocking after the gap |
| Hold Restore beside a name without a seat while another restore notice moves the desk down. Lift over a seat or name link after more than 500 ms | No conversation opens | Check only subsequent presses and let the first press's own click through |
| At 360 px press Restore beside a name without a seat. Check that the notice moves another seat under the point. Press 2 px away inside the old button after about 65 ms, including a click count of one | One restore for the original id. The desk stays open | Check only the same seat, the click count or the new position of Restore |
| With six names without seats at 360 × 900, repeat Restore on the fifth and sixth in both languages. Verify a name link or another Restore now occupies the point | No conversation opens. Only the first id gets one `restore` | Protect seat links only or let a second Restore replace the first record |
| Repeat where a notice moves the group restore or start button under the finger | Neither dialog opens | Limit the check to links and Restore |
| For each source, press at 0, 160, 320, 480 and 640 ms in the same place. Try a gap of 499 ms and hold past 500 ms, then leave a gap of 500 ms. Separately press outside on empty space and return | Only the original action runs during the burst. A second finger or different click id does not defeat the check. After the gap or an outside press the new control works | Omit both restarts, at press and click, or keep the record after an outside press |
| Repeat at the same five times with Apply disabled for presses two to four (no clicks). Enable it before the fifth | No `move_agent` | Do not restart the interval at the start of each press inside |
| In Japanese at 390 × 844, delete an agent from Settings and press four more times at 160 ms intervals where another agent's Restore appears | One deletion and no restore | Count from the first press alone |
| Hold for about 420 ms and press again about 110 ms after release. Try Delete over Apply with a draft and a refusal at 641 × 700, and the sixth Restore without a seat at 360 × 900 | No `move_agent` and no second restore | Do not restart the interval at the click |
| Scroll from Restore without a seat, then give a name link a click of count one without a press | The first click opens the conversation | Ignore the cancellation |
| Press End early in the confirmation, slide until the browser cancels the press, disconnect and tap again over Apply within 500 ms | Settings keeps the draft. No stop or `move_agent` | Discard the whole record on cancellation |
| Quickly press different buttons outside the rectangle, open seats in succession, use a modified seat link and activate a control with Enter | Ordinary actions still work | Suppress all fast presses or consume a keyboard click |

## Where the focus goes

A change that the person did not make never takes the focus away from something that is
still there and can be used. If the thing with the focus is gone, the focus goes to the
first of these that is there. For permission and question cards this also applies when
the focused action becomes disabled:

1. the log of the conversation, if it was inside the log,
2. the heading of the dialog on top,
3. the heading of the page.

For a control of a page that is in another place in the other layout, what does the same
comes first ([places](places.md#dialogs-of-these-controls)).

The page body is never an opener. A conversation opened by address or
reloaded may have no opener at all. When it closes without a usable
return target, focus the current page heading without scrolling. This
also applies when deletion removes the conversation and its dialogs.
Use the page's `h1`, or the login heading on the login page.
If the heading has yet to arrive, wait for it even if a matter already
has a heading, unless the person has focused something else.

The log has a name and can be scrolled with the keyboard.

### Checks for conversation focus

| Case | Expect | Negative control |
| --- | --- | --- |
| Open a conversation by address. Also reload with one open on a scrolled desk. Record the page position, then try Close and Escape separately | The page heading takes focus. The page keeps its scroll position | Focus the body or scroll the heading into view |
| Open an offline conversation by address and from a seat. Delete from Settings and from the conversation. Also delete elsewhere while the confirmation is open | After the deletion report and dismissal, focus reaches the desk or list heading when the opener is gone or missing. Preserve any surviving usable focus | Treat the body as an opener, leave focus in a removed dialog or move it on acceptance alone |
| Open a conversation at 360 and 1440 px, try to focus the bar, then close and use the language or account control | The bar takes no input until closing, then works as usual | Leave a bar control active behind the modal or inaccessible after closing |

## Order of desks and agents

Two choices, one for the desks and one for the agents. Each is kept in the browser, is the
same for every desk, and changes nothing for others.

| Choice | Desks | Agents |
|--------|-------|--------|
| What waits first | Default. Stopped work, then other open items, then as the server lists them | — |
| Name | By name | Default |
| Latest answer | The newest answer of any agent of the room first | The newest answer first |

- An answer is the end of a turn: the newest `result` of the agent itself among the
  entries of its transcript that the client holds, also one that failed and one that is
  not shown as a row. Steps within a turn change nothing, so working agents do not swap
  places all the time.
- Those without a known answer come last. That includes an agent whose answers were
  cleared, or lie before the part of the transcript that the server sent.
- With "Name" and "Latest answer", equal ones are ordered by name and equal names by id.
  Every choice gives one definite order, and every part of the page shows the same one.
- The agents of a room are all that are known to belong to it, also those the server
  knows only by name. These keep their own list and are ordered in the same way there.
- The lead stays first at its desk. The waiting list at the top keeps its own order:
  what is stopped has to be seen in any case.
- "Latest answer" is offered once the history has arrived. Until then, and for those who
  receive no transcripts, a stored choice is kept but the default applies.
- The order of the agents applies to the seats of a desk, of the waiting room and of
  agents without a known room, to the tiles, and to the list of what the others say.
  Lists to choose an agent from stay ordered by name.
- A new answer changes the order at once. An item that has the focus keeps it when its
  place changes.
- A stored value that is not known counts as the default.

The order in which rooms were created and agents were started is not offered. The server
does not tell it ([kaoiro issue 2048](https://github.com/sakuraiyuta/kaoiro/issues/2048)).

## From desk to desk

- A desk shows links to the one before and the one after it, in the order of the list of
  desks, with the names that the list shows; rooms that share a name also show their id.
  The first has none before it, the last none after it.
- A swipe to the left opens the next desk, a swipe to the right the one before. The
  links do the same for mouse and keyboard.
- The new desk takes the place of the old one in the history. Home, desk, open and close
  a conversation, next desk, "back" leads to Home. To make that true, closing a
  conversation that was opened from the desk goes back in the history. A conversation
  opened by its address is replaced by its desk.
- The new desk starts at the top of the page with the focus on its name.
- The waiting room has no desk and is not part of the row.

A swipe counts only if all of this is true. Otherwise nothing happens but what the
browser does.

- One finger from start to end, for at most 0.8 seconds. A second finger or a touch that
  the browser cancels ends it.
- At least 64 pixels sideways, and at least twice as far as up or down.
- It starts more than 24 pixels from the left and right edges of the window, which
  belong to the "back" gesture of some systems.
- It does not start on a link, a button, a field or anything else that can be operated,
  nor in something that can scroll sideways, such as the row of seats of a narrow window
  or a wide code block, also when that is at its end.
- No dialog is open, no text is selected, and the page is not zoomed in.
- The neighbour is the one from the start of the touch. If its desk is gone at the end,
  nothing happens.

Scrolling, zooming and the gestures of the system stay as they are. On touch screens the
page asks the browser not to go back when it is pulled sideways; browsers without that
setting do as they like.

## Where a conversation opens

A conversation opens at its end, with the newest shown entry in view, whether or not the
history had arrived. It stays at the end while entries arrive and while the content or
the window changes its size.

- That stops when the person scrolls up, asks for earlier entries, or opens the details
  of a tool, also if the end is still in view then. The entry at the top of the view
  stays in place while others arrive.
- If that entry is removed, because the history was cleared, the session was reset or a
  filter hides it, nothing removed is kept on the screen. The view then goes to the
  nearest later entry that is left, or to the end if there is none. Following stays off
  until the person starts it again, or nothing is left to read.
- It starts again when the person scrolls to the end, or with the button "To the newest",
  which is there as long as the end is not followed. A movement that the browser or the
  page makes does not start it.
- The button goes away when it is used. For this and for entries that are removed, the
  rule for the focus above applies.

## Conversation width

Resize the conversation with one agent from its left edge. Its right edge stays in
place, and the head, log and composer reflow together. The wide layout
keeps its wrapping and its own scroll regions for code and tables.

The conversation can cover the right of the bar. It is modal, so even
the visible part of the bar is unavailable until the conversation closes.
Leaving a strip for the bar would take space from the log without
making the controls usable.

- Widths are in CSS pixels. The available width is the layout viewport's width
  excluding the page scrollbar. The usual width is 560 px, or the available width
  if smaller. The [compact layout](phone-layout.md) follows the window width.
- When more than 720 px is available, the grip sets widths from 400 px to the
  available width minus 160 px. At 720 px or below the grip is hidden and the cap
  drops to 560 px, or the available width if smaller. At every size the displayed
  width is the smaller of the chosen width and the cap. Shrinking the window
  cannot widen the panel. Growing the window restores as much of the choice as fits.
- The grip has a visible mark and focus ring in both colour schemes. Its hit area
  is 8 px wide, wholly within the left margin. It spans the visible height of the
  log, or of the conversation for viewers, with a 44 px mark at its centre.
  Mouse and pen get a resize cursor throughout the grip. A finger can still
  scroll from that area.
- Press the grip with the primary button of a mouse or pen. The edge moves by the
  pointer's horizontal displacement from that press. Holding it still preserves
  the width at the start. Release it to finish, also past the backdrop or window
  edge. If the gesture is cancelled, capture is lost, the window loses focus or
  the grip disappears, discard the preview and use the width chosen before the
  press, subject to the current cap. A cancelled drag saves nothing.
- A drag starts inside the dialog, so the existing outside-click rule applies.
  Dragging the grip preserves the current focus and text selection, and leaves
  the draft and selected files in place. Text beside the grip remains selectable.
- The grip is a vertical, focusable `separator` after Close in tab order. It
  identifies the conversation it controls and exposes the minimum, maximum and
  displayed width. Left widens and Right narrows by 16 px from the displayed
  width. Home takes the minimum, End the maximum. Double-click or Enter restores
  560 px. Moving more than 4 px horizontally during the press suppresses the
  double-click reset. Keys with Alt, Ctrl, Shift or Meta keep their usual action.
  If the focused grip disappears, focus goes to the conversation heading by the
  existing focus rule.
- Only an action that changes the displayed width sets the preference. One width
  is shared by all agents on this page and read from this browser's storage when
  the page loads. If storage is unavailable, the preference lasts for the page.
  A missing value or anything other than a finite number of at least 400 px uses
  560 px. Window resizing and existing tabs keep their own choice.

| Use | English | Japanese |
| --- | --- | --- |
| Accessible name of the grip | Conversation width | 会話の幅 |

Whenever the width changes, by dragging, a key, a reset or resizing the window,
a log following the end remains there. While reading earlier entries, the first
visible entry stays in view with its offset from the log's top as far as the
entry's new size and scroll range allow. If the entry disappears,
use the [existing fallback](#where-a-conversation-opens). Resizing leaves the
follow state alone while that entry remains.

### Checks

Use real Chrome for layout, pointer input and reflow. Verify that removing each resize protection makes its check fail. Outside-click
dismissal and focus fallback also exercise the existing dialog rules.

| Case | Expected | Detects |
| --- | --- | --- |
| Drag left and right near the top and bottom of the grip, outside its mark, in both themes | Edge follows the pointer and stops at 400 px or with 160 px of backdrop; grip and focus visible | Wrong edge, limits or invisible control |
| Long name, draft, file, wide table and code at 400 px in English and Japanese | Controls reachable and no horizontal overflow of the conversation; wide content scrolls within the log | Clipping or panel-wide horizontal scroll |
| Just above and at 720 px available, with and without a scrollbar, then grow again | Grip hidden at the boundary; widths above and below 560 px neither jump wider on shrink nor lose the choice; compact layout follows its own breakpoint | Off-by-one, scrollbar counted as backdrop, or saved choice lost |
| Choose a wide width, shrink the window, reload and grow it again; also switch agents, open another tab, refuse storage and double-click | Chosen width restored, shared preference, page-only fallback, default after reset | Preference lost on reflow, tied to an agent or reset fails |
| Navigate with Tab and use all grip keys | Usual initial focus and Close order; range updates and Enter resets; heading takes focus if grip disappears | Keyboard, focus or accessible value regression |
| Drag, use keys, reset and resize the window in both directions at the end and partway up a long wrapping log | End or same entry near the top; follow state preserved | Stale scroll offset or changed follow mode |
| Drag slowly at 1.25× and 2× display scaling while reading a wrapping log | The visible entry and offset hold through fractional width changes | Rounded width or cumulative scroll rounding |
| Resize the window across 640 px while the conversation stays at 560 px | The entry stays in view when the log padding changes | Reflow missed when the outer width is unchanged |
| Receive new entries during a drag, then make two updates in one frame, removing the entry being read in the second | The entry keeps its position while present, then the existing fallback picks its successor | A late entry overwrites the anchor, or a vanished anchor prevents fallback |
| Click the grip briefly, then grab it again and drag before releasing | The dragged width is saved even if the browser emits a double-click | An unintended reset to 560 px |
| Press an arrow or Home or End with Alt, Ctrl, Shift or Meta | Width is unchanged and the key is not consumed | Browser or platform shortcut is intercepted |
| Release on the backdrop or beyond the window, then move without pressing | Drag ends; dialog stays open by the existing rule and an ordinary backdrop click still closes it | Stuck drag or a regression in dismissal |
| Cancel mid-drag, lose capture or window focus, or hide the grip; reload and grow the window | Width before the press, subject to the current cap; no new value saved | Preview retained or saved after cancellation |
| Clamp a wide saved width, press Left and End against the cap, drag against it, reload and grow the window | Original chosen width returns | A no-op replaces the preference |
| Swipe from the top and bottom of the grip with one finger at a wide width | Log scrolls and width stays put | A touch resizes or prevents scrolling |
| Compare the log with and without the grip, with both short and long histories | Same scroll height; no grip over text or scrollbars | Extra scrolling or blocked content |
| Select text next to the grip; then drag with a selected range, focused composer, draft and attached file | Selection works beside grip and stays on resize, together with focus, draft and file | Broad event suppression or composer remount |

## Name of a desk

The button to rename a desk is next to its name, for the same people and under the same
conditions as before; in a narrow window it is in the fold of the desk. It is not shown
twice. Where the other controls of a desk are, such as the one to delete it, is said in
[places](places.md#controls-of-a-desk).

## Time left for a login code

The minutes are counted from the moment the code arrives and rounded up. A code for ten
minutes starts with ten and not with eleven, however old the page is.

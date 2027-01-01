---
title: Look
description: Colours for danger and urgency, five kinds of text, their contrast, and the size of windows over the page.
status: accepted
last_updated: 2027-01-01
related_adrs: [5]
related_specs: [places, phone-layout, usage-limits, agent-permissions, assignments, persona-details, agent-settings]
---

# Look

The operator asked on 2026-12-28 for a colour that tells a dangerous action, for colours that follow the
importance of a state, and for sizes of text that separate the overview from the details, on the green of a
blackboard. Of two drafts the operator chose one, and took small text that is not that small from the other.

This spec covers appearance, the [size of windows over the page](#windows-over-the-page) and the words in the table at
the end.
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
| Delete a desk, delete an agent, reset a desk or [all desks](resetting-all-desks.md), start a new session with or without clearing the screen: the button that opens the dialog and the one in it that carries it out | Gone |
| Stop the current work, end an agent, end its process, [restart an agent](starting-agents.md#restart): the same two, or the only one | Careful, ■ |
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

### Exception for login services

OAuth buttons on the [server bundle login](server-bundle.md#opening-and-signing-in)
use service colours declared together in `src/ui/base.css`. These colours
are outside the Custom CSS palette.

| Service | Light fill / text / edge | Dark fill / text / edge |
|---|---|---|
| Google | `#FFFFFF` / `#1F1F1F` / `#747775` | `#131314` / `#E3E3E3` / `#8E918F` |
| GitHub | `#24292F` / `#FFFFFF` / `#24292F` | `#24292F` / `#FFFFFF` / `#8B949E` |
| Nextcloud | `#0076B6` / `#FFFFFF` / transparent | `#0076B6` / `#FFFFFF` / transparent |

All three rows have the same width, a minimum height of 44 px, a
decorative official logo at the left, and a bold label at the centre.
The label keeps at least 4.5:1 contrast, including while pending.
A dashed edge marks a disabled row. Hover underlines the label,
pressing moves it by one pixel, and keyboard focus uses the ordinary
ring. The edge or fill has at least 3:1 contrast against the paper,
except for the borderless Nextcloud row on dark paper. Its label and
logo stay white. The colours and asset sources are recorded locally.
See [third-party notices](../../THIRD-PARTY-NOTICES.txt).

## Windows over the page

A window that holds much stays clear of the top and the bottom of the screen and wraps its text less
([issue 32](https://github.com/sakuraiyuta/kaoiro-client.web/issues/32)). A window here is a dialog that lies over the
page and shades it. The conversation with an agent, the explanation beside a mark and the menu of the bar are none.

**Included:** the height and width of every window, and what its fields and buttons do with the width.
**Not included:** a size that the person changes, headings or buttons that stay while the rest scrolls, columns that
appear with the width, and the conversation.

### Wide and compact

| Kind | Windows |
|------|---------|
| Wide | [Persona details](persona-details.md); the card of a question or a permission; a [question for later](later-questions.md); [agent settings](agent-settings.md); start of an agent; [choice of an older session](continuing-sessions.md); [restore of several agents](restoring-agents.md); [a team like this one](copying-a-team.md); [conversations between agents](agent-conversations.md); [connected clients](connected-clients.md); [reports of all desks](reports-of-all-desks.md); [history of a status line](status-line-history.md); [session events](session-history.md#reading-events); [what waits](conversation-cards.md), listed in a conversation; [Custom CSS](own-css.md); [notification items](page-notification-choices.md); [notifications with tabs closed](closed-notifications.md); [change of the lead](desk-lead.md); title and goal of a matter |
| Compact | A confirmation with a [warning band](#actions): deletion of an agent or a desk, new session, end, stop or restart of an agent, switching to an older session, closing of a matter or of a conversation between agents, [the number of status lines kept and erasing them](status-line-history.md#the-two-questions), [clearing earlier logs](session-history.md#clearing-earlier-logs), [reset of a desk](resetting-a-desk.md) or of [all desks](resetting-all-desks.md). A form for a name alone: create or rename a desk, rename an agent. The [server bundle logout confirmation](server-bundle.md#session-changes-and-logout) |

A confirmation with a warning band, a form for a name alone and the server bundle logout confirmation are compact. Other windows are wide.

### Sizes

| Browser window | Height, at most | Wide | Compact |
|----------------|-----------------|------|---------|
| Up to 640 pixels wide | The height of the screen less 24 pixels; a card of a question or a permission and a question for later less 16 | 520 pixels; persona details 720; a card and a question for later 820 | 520 pixels |
| Above 640 pixels | 90 percent of the height: 5 percent stay free above and below | 80 percent of the width, at least 820 and at most 1056 pixels, which is 80 percent of the [widest content](../guides/design.md#layout) | 520 pixels |

- No window is wider than the browser window less what the browser itself keeps at its sides, 19 pixels each at
  normal text size.
- Longer content scrolls inside the window. The lower the window of the browser, the less of it is seen: the buttons at
  the end of a long content then need a scroll. A permission card keeps its two buttons in view
  where [Allow once and Deny](#allow-once-and-deny) say so.
- Larger text leaves these sizes as they are; only what the browser keeps at the sides grows with it. A zoom of the
  browser makes its window narrower and lower in pixels, and the rows above apply to what is left.
- Above 640 pixels the sizes of a window are percentages, not `vw` or `dvh`: with those, Chrome 157 stops holding the
  line that is read when the window of the browser changes its size.

### Allow once and Deny

They are what a person presses in a hurry. A permission card that waits for its first answer, without the offer to
[remember it](session-tool-approvals.md), with its whole input, and whose title and line above it (who asks) are one
line each, shows both buttons whole when it opens, on a browser window wider than 640 pixels and 560 pixels or higher.

- Above 640 pixels the box with the input of a permission card is at most 90 percent of the height less 380 pixels, but at
  least 120 pixels and at most 45 percent of the height. The rest of a card whose title and line above it are one
  line each takes about 370 pixels. The box scrolls by itself. Up to 640 pixels it is at most 45 percent.
- Elsewhere the buttons are reached by scrolling: with a title or a line above it of two lines or more, as a long tool
  name or a long name of an agent makes them; on a lower window; with larger text; with an input that is cut, which has
  a warning below it.
- A card with the offer has the same height and box. Its explanation stands before the two buttons, so that it is
  read first ([session approvals](session-tool-approvals.md#reading-and-confirming-the-choice)); where the window is low
  for it, the buttons are reached by scrolling.

### Inside a wide window

Above 640 pixels; up to 640 nothing changes:

- A drop-down list and a field of one line are at most 30 em wide. A field of several lines takes the width. The
  choices of a question and of a change of the lead take it too.
- A button that stands alone on its row is as wide as its words, as Close of Custom CSS.
- In [agent settings](agent-settings.md#after-stopping-an-agent), keep
  End, Delete and both session buttons to the left of the action in
  their confirmation. A repeat in the same spot can otherwise carry it
  out even after the [wait](moving-around.md#pressing-a-button).
  Limit the row of two columns and each separate session row to half
  the inner width of the dashed group. Keep the 30 em cap on the
  two columns together. Divide the space after the 8 px gap in the
  ratio 1.22 to 1. Even at 1440 px the left column is wider and the
  right narrower (about 259 and 213 px at ordinary size). Balance
  wrapped lines on End to keep 停止 together when possible. The
  confirmations keep their size, placement and timing.
- In [persona details](persona-details.md#width) the column of names is as wide as its longest name, at most a third.
- In the list of what waits in a conversation, the button follows its title.

### While a window is open

- Resizing the browser keeps the focus, typed text and selection,
  including in the [agent name form](changing-agents.md#name).
- Where the width of a window changes, its lines are wrapped anew and the place is left to the browser's scroll
  anchoring. After a change that does not cross 640 pixels, where enough follows the paragraph that was read to set it
  at the top after the change too, the view stays near it, without a promise of the same line: from 700 to 1440 pixels
  it can begin with the next paragraph. Nearer the end, the view goes to where the end of the text is seen. A browser
  without scroll anchoring keeps the distance from the top.
- A change across 640 pixels keeps the distance from the top too, since the two sides size a window differently. The
  view can then begin with another paragraph, an earlier one after narrowing: read at the 12th of 35 paragraphs and
  narrowed from 1440 to 640 pixels, it began with the 7th.
- The width never follows the content, so a change of the state of an agent cannot move a window sideways. Its height
  follows the content, as before.
- The rule for [pressing a button](moving-around.md#pressing-a-button) and the
  [click outside](moving-around.md#closing-by-a-click-outside) stay as they are.
- A declaration of the person for `dialog` wins, since these sizes are in the layer of the client without
  `!important` ([Custom CSS](own-css.md#applying)).

### Why

| Question | Decision | Why |
|----------|----------|-----|
| Low windows | Only the box of a permission card gives way | Elsewhere a button that is cut at a low window is reached by scrolling; giving way there would give up the room in a common laptop window |
| The offer to remember | No exception | Without the room, the long window of such a card would reach the edges of the screen. Its explanation is read before the buttons, so a scroll to them agrees with that order |
| Rest of a permission card | 380 pixels | With a title and a line above it of one line each it takes 367. Room for a title of two or three lines, 450, would leave a box of 198 pixels at 720 pixels of height instead of 268 |
| Banded confirmations | Compact | Their button keeps its place across the window, so a wider window adds no overlap with what opened it. That holds for the reset of a desk too, which scrolls its list |
| Buttons for a session | One to a row | Side by side, the second gets under Start of its confirmation: at 900 × 500 a second press after the wait of 500 ms sent the new session |
| Compact width | 520 pixels | Two or three lines and two buttons; wider, the buttons are far apart |
| Phone | Unchanged | Room above and below would push "Allow once" and "Deny" of a longer request out of view |

### Implementation

One set of rules in `src/ui/base.css` for a class `window`, which `Dialog`, `CardDialog` and `QuestionDialog` carry and
the conversation does not. `Dialog` takes a window with a band as compact and gets a switch `compact` for the form of a
name alone. To make the compact ones wide too, only the condition for them leaves the rules. The height of the box with
the input is in `PermissionCard`.

### Checks of the windows

| With | What | Must fail if |
|------|------|--------------|
| Chrome, stand-in server | Each window of both kinds at 1440 × 900, 1280 × 720, 901 × 600, 844 × 390, 720 × 450 (zoom of 200 percent at 1440 × 900) and 641 × 700: width, room above and below | A wide one is narrower than the build before or than the table says, a compact one is not 520 pixels, less than 5 percent above or below, a sideways scroll |
| Chrome at 640 × 700, 390 × 800 and 360 × 575 | Each window beside the build before: the same box and the same places inside | Any difference |
| Chrome, permission cards without the offer, whose title and line above it are one line each: a short input, `echo step 0` to `echo step 21` joined by line feeds, eight long lines and a very long input; both languages; at 901 × 600, 901 × 575, 1280 × 720, 1440 × 900 and 641 × 560 | Allow once and Deny when the card opens | A button is not seen whole. With a floor of 35 percent plus 16 pixels for the box, the buttons of the card with the 22 lines are cut at 901 × 600 and 901 × 575 |
| Chrome, permission cards with the offer to remember, at 1440 × 900 and 1280 × 720 | Room above and below; scroll to the end of the card | Less than 5 percent above or below, a button comes before the explanation, or the two buttons are not reached |
| Chrome, a conversation open, also with a window over it | The box of the conversation | It gets the room above and below, or another width |
| Chrome, persona details with 35 paragraphs of a few sentences, scrolled to many places from where the paragraph at the top can still be there after the change | Width 700 to 1440 and 1440 to 1100, also together with the height | The view begins more than one paragraph from where it began. With `vw` and `dvh` in the rules it has to fail |
| The same text, scrolled near its end | 700 × 390 to 1440 × 900 | The end of the text is not seen |
| Chrome, a question and the form of a matter with focus, typed text and a selection | The same changes of size, also across 640 and 641 | One of them is lost |
| Chrome, agents that change their state every 0.5 seconds | The box of an open window and of its main button, beside the build before | The width changes, or the window moves where the build before does not |
| Chrome at 1440 × 900, 1440 × 500 and 641 × 700: each compact confirmation | A double press on what opens it, and a press that is held while it opens | Anything is sent |
| Chrome 900 × 500, agent settings | Press the button for a new session that clears the screen, wait 500 ms, press the same place again | Something is sent. With the two buttons for a session side by side, it is |
| Chrome 641 × 700, both languages, offline agent in Settings | Press Delete twice at the same point, 650 and 900 ms apart in separate runs. Then aim at the confirmation after the wait | A repeat sends `delete_agent`, or an intentional confirmation fails to send exactly once |
| [Settings measurements](#separating-the-buttons-in-settings) | Compare each opener with the action in its confirmation, including after scrolling | Less than 8 px horizontally, a clipped label or an unreachable button. Remove the half-width limit on the two-column row, then separately the half-width limit on the session rows |
| Chrome, 641, 760, 900, 1100 and 1440 pixels wide, 500 and 720 high, both languages | New session, new session that clears the screen, stop and delete in agent settings; ending a process after a restore that answers that it already runs, and delete with the name after a failed start, both from the notes inside Settings; closing a conversation between agents: how much of the button that carries it out can lie under the button that opened it, wherever that is scrolled to | More than in the build before. With the buttons for a session side by side it is |
| Chrome, agent settings | The check of [End and a disconnection](agent-settings.md#stopping-restoring-and-deleting) with the new sizes, at a height where the first press then lies outside | Settings closes |
| Chrome, both languages and schemes, sizes of text doubled | Persona details and agent settings | A name crosses its value, a word is clipped, a sideways scroll |
| Chrome at 1440 × 900 | Settings, start, copy, form of a matter, Custom CSS, notifications | A drop-down list, a field of one line or a lone button spans the window |
| Chrome, Custom CSS with `dialog { width: 600px }` | A wide and a compact window | The declaration of the person loses |
| Tests | Which windows are wide and which compact; the conversation | A window changes its kind without this table, or the conversation carries the class |

### Separating the buttons in Settings

Compare the right edge of each opening button with the left edge of
the action it opens. Vertical separation alone depends on scrolling.
Check End with and without model fields, Delete for a disconnected
agent, and new session with and without clearing the screen. This
placement covers the dashed group only. Buttons in notes and the
phone layout keep their own positions.

In Chrome 157 at 641 × 700 with permanent scrollbars, Japanese End
at twice the text size leaves 8.41 px. A ratio of 1.23 to 1 leaves
only 7.94 px. At twice the size End can reach 240 px in height.

At ordinary size End takes two lines in these ranges and one above
them. A scrollbar inside Settings takes another 15 px when present.

| Space taken by scrollbars | Japanese | English |
| --- | --- | --- |
| None | 641–817 px | 641–690 px |
| Page only | 641–832 px | 641–705 px |
| Page and Settings | 641–847 px | 641–720 px |

At twice the text size, the English labels “End the agent” and
“Delete” can wrap within a word.

Use Chrome in English and Japanese, with text at 100 and 200 percent,
with and without a permanent scrollbar. Pair each width below with
each height, in CSS pixels.

- Widths 641, 650, 700, 720, 760, 768, 800, 820, 844, 900, 901, 960,
  1024, 1025, 1100, 1200, 1280, 1320 and 1440.
- Heights 390, 440, 500, 560, 600, 620, 640, 660, 680, 700, 720, 760,
  768, 800, 844 and 900.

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

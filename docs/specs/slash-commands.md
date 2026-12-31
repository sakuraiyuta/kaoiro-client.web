---
title: Slash commands
description: Completing the commands of an agent's session in the message field, and what a session command does when it is sent.
status: accepted
last_updated: 2027-01-01
related_specs: [first-release, attachments, moving-around, phone-layout, look]
---

# Slash commands

An operator who types `/` in the field of a message gets the commands that the agent's session
offers.

The bundled dashboard is the model (kaoiro `1027267c`, `AgentDetail.svelte`, "Slash command
completion"). What differs is in [its own section](#differences-from-the-bundled-dashboard).

**Included:** the field of a conversation and the field to the lead on a desk, which are the same
component. **Not included:** descriptions and arguments of commands, which the agent does not
report, and completion anywhere else than at the start of a message.

## Which commands

- The list is `ext.slash_commands` in the latest state of the agent: an array of names without
  the slash. Claude Code reports it. An engine that reports none offers only what the next rule
  adds, and there is no text about it.
- `new` and `clear` come first, each only while the agent offers that
  [session reset](first-release.md#rules-for-the-parts): `supports_session_reset` is `true` and
  `session_reset_modes` names it.
- `new`, `clear` and `reset` are taken out of the reported names. The server refuses them as a
  message, so one that is listed only there could never be sent.
- An entry counts only if it is a string with at least one character and without white space,
  control characters or invisible format characters. A repeated name counts once. An absent or
  malformed list is an empty one. Names are shown as text and never as Markdown.
- A viewer has no field, and the server removes `ext` for viewers.

## The list

It is open while all of this is true: the field has the focus and is not paused, the **whole**
text is a slash and then no white space, at least one name begins with what follows the slash,
in upper or lower case, and it was not dismissed for this text.

- It shows the first 8 matches in the order above, each as `/name`. If there are more, a last
  line that cannot be chosen says how many.
- It lies directly above the field, over what is there, and takes no room: the field, the log
  and the place that is read do not move. Its height is at most what is free above the field
  within the window or the conversation, and it scrolls in itself. The highlighted row is kept in
  view. If less than two rows (90 pixels) fit above and there is
  more room below, it opens below the field. So where both are narrow it takes the wider side. It is
  never higher than the room on its side and never reaches out of the window or the conversation,
  even if less than one row can be seen then.
- Rows are at least 40 pixels high and as wide as the field. A long name wraps.
- The first match is highlighted. A change of the matches highlights the first one again, also when
  they change back; a new report with the same matches changes nothing.
- Choosing puts `/name` and a space into the field, with the caret at the end. **It sends
  nothing.** The list closes, because the text now has a space.
- The list says nothing about the connection. While it is lost, the last known commands can
  still be completed, and Send follows its own rules.

| Key, while the list is open | Does |
|-----|------|
| Down, Up | The next or previous row, from the last to the first and back |
| Tab, Enter | Chooses the highlighted row |
| Shift + Tab | Leaves the field as usual |
| Ctrl or Cmd + Enter | Sends what is in the field, as without the list |
| Escape | Closes the list until the text changes. **The conversation stays open**, also while the key is held. The next Escape does what it does today |

No key is taken over during an IME composition, and none while the list is closed: Enter then
starts a new line. An open [explanation](standing-explanations.md#the-mark) has the first Escape.

With a finger or a mouse, pressing a row leaves the focus and the on-screen keyboard where they
are, and the click chooses. A row is one of the buttons that check
[where the press began](moving-around.md#pressing-a-button), because the matches can change
under a finger.

**For a screen reader** the field stays a text field. While the list is open it has
`aria-autocomplete="list"`, `aria-controls` with the id of the list and `aria-activedescendant`
with the id of the highlighted row. The list is a `listbox` with a name, its rows are `option`s
with `aria-selected`, and a polite status next to the field says how many there are and which keys
work. The status is told when the list opens and when the number changes, not for each arrow.

## Sending a session command

The first word of a message decides, by the rule of the server: `/new` starts a new session; `/clear`
and `/reset` start one and clear the display. What follows the word is dropped. This holds for a typed
command and for a completed one, with and without files.

The word is what stands between white space, and white space is what `\s` matches in JavaScript. That
includes U+FEFF and not U+0085. Upper and lower case count, unlike in the list: `/NEW` and `/resetx`
are ordinary messages. The list and this test are two functions.

| Case | What happens |
|------|--------------|
| The agent offers the reset | Nothing is sent. The existing confirmation of that reset opens, with its band, its words and its [validity rules](first-release.md#rules-for-the-parts). Cancel keeps the text. When the server accepts, the text goes. A refusal is said by the field, and the text stays. Without a reply the text stays too, the existing note says that it is not known, and nothing is sent again |
| The agent does not offer it, or an earlier reset asked for here is not over when Start is pressed | Nothing is sent, and the text stays. The status by the field says so |
| Files are attached | Nothing is sent, text and files stay, and the status by the field says so |

- On a desk the confirmation opens over the desk, for the lead. It is the same dialog, taken out
  of the settings so that both places use one.
- The text goes only if the draft of **that agent** is still the one the confirmation was opened with.
  What was typed meanwhile stays, and so does the draft of an agent that became the lead in between.
- Send and its shortcut are available under the same conditions as for a message. Opening the
  confirmation is no request, so nothing says "Sending".
- Every other text with a slash, such as `/compact`, goes to the agent as an ordinary message.

## Words

| Use | English | Japanese |
|-----|---------|----------|
| Name of the list | Commands | コマンドの候補 |
| Status for a screen reader | {n} commands. Arrow keys move, Tab or Enter fills in. | コマンドの候補 {n} 件。矢印キーで選び、Tab か Enter で入力します。 |
| Last line | {n} more. Type on to narrow the list. | ほか {n} 件。続けて入力すると絞り込めます。 |
| Not offered | Not sent. {command} is not available for this agent now. | 未送信です。今、このエージェントでは {command} を使えません。 |
| With files | Not sent. A session command cannot be sent with files. | 未送信です。セッションのコマンドは、ファイルと一緒に送れません。 |

A refusal of the reset uses `composer.refused` with the reason. {n} in the status counts all
matches, not only the rows shown. It is "1 command" for one.

## Differences from the bundled dashboard

| | Bundled dashboard | This client | Why |
|---|---|---|---|
| `/new`, `/clear`, `/reset` | Sent at once | The confirmation opens first | Here every session reset [asks first and says what is lost](first-release.md#conditions-for-all-units) |
| A reported `clear` that cannot be used | Listed, and refused on sending | Not listed | The list promises only what can be done |
| More than 8 matches | Cut without a word | The number of the rest is said | A cut list says that it is cut |
| Shift + Tab | Chooses | Leaves the field | The way back with the keyboard stays free |
| Keys during an IME composition | Taken over | Not taken over | Enter ends a composition in Japanese |
| Escape | Closes the list | The same, and the conversation behind it stays | The conversation is a dialog here |

## Checked

| Area | Cases | Negative control |
|------|-------|------------------|
| Names | Absent, not an array, mixed with numbers, empty, with a space, a line break and a right-to-left mark, repeated; `clear` reported with and without the capability; modes `new` alone and both | Take the reported names unchecked, or list `clear` without the capability |
| When it opens | `/`, `/CO`, `/co mpact`, ` /co`, `a/co`, a second line, no match, 8, 9 and 145 matches | Match anywhere in the text, or show 9 rows |
| Keys | Each key of the table with the list open and closed. Enter and Escape with `isComposing`. Choosing sends no request | Handle Enter while composing; let Ctrl + Enter choose |
| Escape, in Chrome | In a conversation and on a desk: once, held, and twice | Do not prevent the default of the key: the conversation closes |
| A report meanwhile | The same matches keep the highlight; others start at the first, and so do the first ones when they come back. A row that moves under a finger is not chosen | Reset on every report; keep the place for matches that come back; drop the press check |
| Session commands | `/new`, `/clear`, `/reset`, `/reset now`, ` /clear`, `/NEW`, `/resetx`, `/compact`; U+FEFF before `/new`, U+FEFF and U+0085 after it. For each: requests, text and files afterwards. Offered, not offered, with files; cancel, refusal, `ok`, no reply, a session that changes while the confirmation is open. With the reply late: another text typed, another lead on the desk. From both fields | Send `/reset now` as a message, or send the reset without the confirmation; ignore case; delete the draft on `ok` without comparing |
| Layout, in Chrome | 360 × 575 with and without a keyboard on the screen, 1440 × 900, a conversation 400 pixels wide, a desk with the field near the top, a window 160 pixels high where neither side has two rows. Long names, both languages, light and dark. The log and the field keep their places | Put the list into the flow of the form |
| Screen reader | Role and name of the field with the list open and closed; the active row; one announcement on opening | Leave `aria-activedescendant` on a row that is gone |

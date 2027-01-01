---
title: History of a status line
description: Reading what an agent wrote in its status line before, choosing how many entries are kept, and erasing them.
status: accepted
last_updated: 2027-01-01
related_specs: [team-work, connection, look, agent-conversations, places]
---

# History of a status line

A person can read the earlier [status lines](team-work.md) of an agent. An operator can also choose how many are kept
and erase those of one agent, for example after a secret was written there.

The bundled dashboard is the model (kaoiro `11606031`, `StatusLineHistoryDialog.svelte`, and
`SettingsDrawer.svelte` for the number). The contract is
[agent status line](https://github.com/sakuraiyuta/kaoiro/blob/11606031a290a47b60bcc7c894b785db3f836b21/docs/reference/inter-agent/status-line.md).
All requests are in kaoiro `v2026.12.27.1`, the oldest version this client supports, so no capability is asked for.

**Not included:** the history of an agent without a seat on a page, a search, a comparison of two entries, and the copies
that an erase cannot reach ([below](#erasing)).

## Where

A button "History" opens the history of one agent. It is there for everyone and at every width.

- **At a desk** it stands after the time of the status line, for the lead and in each row of the others, and wraps below
  the time where the row is narrow. A line behind a [fold](places.md#folds) has its button there too. A viewer has the
  lead among the others.
- **In the waiting room**, whose seats show no status line, it stands below the name plate of the seat, outside the link
  to the conversation, and below Restore and Delete if they are there. The status line itself is not added to a seat.
- **In the view of one agent** it stands in the heading of its [work status](dashboard-gaps.md#1-the-status-line-in-the-agent-view).

| Status line | Button |
|-------------|--------|
| Written, whole or cut | Yes |
| Cleared | Yes, at a desk after "Has not written anything about its work." |
| Never written, or not known | No |

An agent whose room is not known has none on a page. There is no other way in.

It opens a [wide window](look.md#windows-over-the-page), "Status line history of NAME". The focus starts at the heading.
A click outside, Escape and Close close it. It belongs to the page and not to the button, so it stays when a fold closes,
the lead changes or the agent moves. It closes when the agent is deleted or the login ends. The login remembers a
deletion, as the next connection does not tell it. So the rows of a deleted agent are not shown or read again, also not
when a question or result that was still open is closed.

## Reading

`status_line_history` with `agent_id`, by `request()`: a failure makes no new connection.

- It is read on opening, when a newer status line of this agent arrives, on each `status_line_settings`, also one with the
  same number, and on each new live connection. The page never asks by a timer.
- Only the newest read counts; what makes a new read necessary also makes the ones on their way void. What is
  answered after closing, a read or a change, is dropped.
- While it reads for the first time the window says so. Later the rows stay until the answer.
- **If the connection is lost the rows stay**, and the window says that there is no connection. A read that was on its way
  then is no failure.
- **If a read is refused, fails or has no reply in time, the rows go** and "Try again" is there. They could be text that
  somebody has erased.
- **If the role changes, everything goes**: the rows, the number, what is open and the replies on their way. The window
  stays, empty, and reads again with the new role. A viewer may not be allowed to read this agent; that is a failure.
- The reply counts if `entries` is an array. A row needs a whole `seq` from 1, a text `updated_at`, and a `text` that is
  a text or null. Other rows are left out, and the window says that some could not be read.

The server tells a change of the kept number to operators only. A viewer can see rows that are gone since, until the next
status line, a new connection or opening the window again.

## A row

Newest first, in the order of the server. Each row has its time, with the date if it is not today.

- The newest row shows its whole text, as [Markdown](connection.md#links-in-agent-text).
- An older one shows its first line and "Show all"; "Show less" folds it again. A first line of at most 160 characters is
  read as Markdown for inside a line, or shown as plain text if the reader cannot do that. A longer one is cut there and
  is plain text, because it can end inside a link. An empty first line says so. A row whose whole text
  is shown already has no "Show all".
- A cleared line says "Cleared".
- A row is known by its `(updated_at, seq)`. An older row that the person opened stays open after another read. The newest
  one is folded when a newer one comes.

A text has at most 16 KiB and a history at most 100 rows, so only open rows are read as Markdown in full.

## How many are kept

For operators, below the rows: a number field with the present number, its range, "Save", and the words that it holds for
all agents. It is there once `status_line_settings` has arrived. The range is the `min` and `max` of the server (1 to
100; 20 unless something else was set).

"Save" is available while live, for a whole number in the range that is not the present one. It sends
`set_status_line_retention` with that number as `retention`. **It always asks first**, for a higher number too: the
server takes the number alone, not the one that the person saw. If somebody else has raised it in the meantime, a number
that looks higher here erases entries. The question names the number. It says that the limit holds for all agents, and
that what is over it when the server applies it is erased.

The number shown as present changes only by `status_line_settings`. A number that the person has typed stays in the field.

## Erasing

For operators, below the number: "Erase the history", with a red edge. There is something to erase while live, if the
page shows the **top row**, the first one of the answer. It must be readable and not older than the status line that the
page was told of. A single row that is "Cleared" is nothing to erase. A broken row further down changes nothing.

The question remembers the `(updated_at, seq)` of the top row. It can send only while there is still something to
erase and the top row is the same. The top row can change without an event before it: the server answers a read and tells
of a new line on different ways.

**Rows that are older than what the page knows are for reading only.** From a newer status line of this agent, from
`status_line_settings` and from a new connection on, until the newest read has answered, the question to erase cannot be
opened, and an open one cannot send. If the top row is still the same then, the question waits for the answer and does not
close. So the person never agrees to erase rows while the page knows of a line that they do not show.

`clear_status_line` erases the present line and all rows **as they are when the server handles it**, and leaves one row
"Cleared". The request has only `agent_id`, so a line that was written a moment before goes too, and the question says so.
The agent is not told. What it writes after that is kept as usual and is no sign of a failure. Copies stay in the
conversation, in what other agents have read, in the logs of the hosts and in backups.

## The two questions

Both are compact windows with a red band, and send through `change()`. A question holds what it was opened for: the agent
and its top row, or the number.

**Before it was sent**, a question closes, and nothing is sent, when one of these is seen:

| | Number | Erasing |
|---|---|---|
| A new connection, a lost one, another role, the end of the login | Yes | Yes |
| `status_line_settings`, also with the same number | Yes | No |
| A status line of this agent that is newer than the top row, written or cleared | No | Yes |
| An answer with another top row, or with nothing to erase | No | Yes |
| A read that failed; the agent deleted | No | Yes |

The person then looks at what is there now and asks again.

**Once it was sent**, it stays until the person closes it, as long as the login and the role of an operator last: also when
the connection is lost, and when the event about the own change comes before the reply. It cannot be sent twice. If the
role is lost or the login ends, the question and its result go, sent or not, and a late reply does not bring them back.
A change that has reached the server cannot be taken back. It shows the result, and nothing but Close. Who wants to send
it after a refusal closes the question, looks at what is there now and asks again:

| Outcome | Said | Then |
|---------|------|------|
| Done | It was saved, or erased | Close |
| Refused | The reason | Close |
| Unconfirmed: no reply, or `status_line_unavailable` | It is not known. Look at the kept number and at the history | Close |

After an unconfirmed result the page [connects again](connection.md#requests) and reads again. **Nothing is sent again by
itself.** `status_line_unavailable` is unconfirmed for these two requests alone. The server gives it also when a write
failed half way. From then on it refuses to read a history, while the last status lines and the number still arrive,
until its store is repaired. For reading it is a failure.

## Words

| Use | English | Japanese |
|-----|---------|----------|
| Button | History | 履歴 |
| Its name for screen readers, heading | Status line history of {name} | {name} の作業状況の履歴 |
| Reading | Loading… | 読み込み中… |
| Failure | The history could not be loaded. | 履歴を取得できませんでした。 |
| Again | Try again | もう一度取得 |
| Rows left out | Some entries could not be read. | 読み取れない記録が一部あります。 |
| No row | No entries. | 履歴はありません。 |
| Cleared | Cleared | 消去済み |
| Empty first line | (empty first line) | (1 行目は空) |
| Open, fold | Show all, Show less | 全文を表示、折りたたむ |
| Number | Entries kept per agent ({min} to {max}) | エージェントごとに残す件数 ({min}〜{max}) |
| Its note | For all agents. Now: {n}. | すべてのエージェントに共通の設定です。現在 {n} 件。 |
| Save | Save | 保存 |
| Number: heading | Keep up to {n} entries per agent? | 残す件数を {n} 件にしますか? |
| Text | This holds for all agents. Older entries over {n} are erased when the server applies it. This cannot be undone. | すべてのエージェントに適用します。適用の時点で {n} 件を超えている古い履歴は消えます。元に戻せません。 |
| Button | Save for all agents | 全員に適用 |
| Done | Saved. | 保存しました。 |
| Erase: button | Erase the history | 履歴を消去 |
| Heading | Erase the status lines of {name}? | {name} の作業状況を消去しますか? |
| Text | The status line and the whole history are erased as they are when the server handles this. This cannot be undone. | サーバーが処理する時点の、現在の作業状況と履歴をすべて消去します。元に戻せません。 |
| What stays | Copies stay in the conversation and in what other agents have read. If a secret was written, make it invalid. | 会話の記録と、ほかのエージェントが読んだ内容には残ります。秘密が書かれていた場合は、その秘密を無効にしてください。 |
| Done | Erased. | 消去しました。 |
| Unconfirmed | It is not known whether this was done. Check both the number of entries and the history. If this goes on, the store of the server has to be repaired. | 完了したか確認できません。残す件数と履歴の両方を確かめてください。続く場合は、サーバー側で保存先の復旧が必要です。 |

Cancel and Close are the words of the other windows.

## Differences from the bundled dashboard

| | Bundled dashboard | This client | Why |
|---|---|---|---|
| Where the number is set | The settings | The window of the history | This client has no page of settings |
| A new number | Sent when the field is left | Always asks first | It can erase entries of every agent for good, and the page cannot know whether it does |
| A question to erase | Stays when something changes | Closes | The person agreed to erase what they saw |
| Where the number came from | Said | Not said | It changes nothing that the person can do here |
| Size of an entry in bytes | Said | Not said | The text itself is there |
| After a failed read | The old rows stay | They go | Text that was erased must not stay as if it were there |

## Checked

| Area | Cases | Negative control |
|------|-------|------------------|
| Button | Each row of the table under [Where](#where), lead and others, a seat of the waiting room with and without Restore, viewer | Show it for "not known"; put it into the link of the seat |
| Reading | Opening, a newer line, the number changed, lowered and set back to the same, a new connection, two reads answered in reverse, a read and a change answered after closing, without a warning; each failure, no reply in time, the connection lost while reading; nothing asked for ten seconds | Take the older reply; keep the rows after a failure; skip the read for the same number |
| Role | Operator to viewer: rows, number and open rows go; the old reply comes after the change; the new read is refused. A viewer when the number changes: no read | Keep the rows until the new answer |
| Rows | One and 100 rows, 160 and 161 characters, a link across the cut, an empty first line, cleared, a broken row, a script and an image in the text; an older row that was opened, and the newest, when a newer line comes | Read the cut line as Markdown; render every row in full; know a row by its place |
| Number | 0, 1, 100, 101, 1.5, empty, the same; higher and lower both ask. Shown 20, set to 50 by somebody else, 30 wanted: the change seen before the question, with it open, and only after sending | Send a higher number without the question; keep the question open after the change |
| Erasing | Nothing to erase; the top row broken, and a row below it; an answer with a newer top row, with the same one, and with only a cleared row; the question open while somebody else erases and the agent then writes; a failed read with the question open; the own event before the reply; a line written after the erase | Compare the agent alone; leave out the top row; leave out whether something is left; close on the own event |
| Deletion | Sent, the agent deleted, a new connection, the result closed: no window, no row, no read | Look at the deletions of this connection alone |
| Rows that are out of date | The question to erase closed by a newer line, the read held back: opening it again and sending sends nothing until the read has answered | Allow it as soon as the connection is live |
| After sending | The role lost, or the login ended, before and after the reply: no question and no result, also when the reply comes later. The connection lost with the role kept: the result, or that it is not known | Keep what was sent whatever happens; drop it on every lost connection |
| Results | Done, `status_line_unavailable`, no reply, a second press; refused, for the number and for erasing: only Close, also after each answer to a later read | Treat `status_line_unavailable` as refused; send again by itself; leave the button after a refusal |
| Page, in Chrome | 360 and 1440 pixels, both languages, a word of 300 characters, keyboard only, the focus after closing, a double press on each button that opens a question, the row of seats with and without the button | Leave out the wrap |

With a real server of kaoiro and two browsers: both operators, for the two examples of a change by somebody else; then one
of them a viewer, for what each is told.

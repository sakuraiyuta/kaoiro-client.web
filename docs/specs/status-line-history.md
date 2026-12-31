---
title: History of a status line
description: Reading what an agent wrote in its status line before, choosing how many entries are kept, and erasing them.
status: draft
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

A button "History" stands after the time of the status line, for the lead and in each row of the others, also in the
waiting room. It is there for everyone, at every width, and wraps below the time where the row is narrow. A line behind a
[fold](places.md#folds) has its button there too.

| Status line | Button |
|-------------|--------|
| Written, whole or cut | Yes |
| Cleared | Yes, after "Has not written anything about its work." |
| Never written, or not known | No |

It opens a [wide window](look.md#windows-over-the-page), "Status line history of NAME". The focus starts at the heading.
A click outside, Escape and Close close it. It belongs to the page and not to the button, so it stays when a fold closes,
the lead changes or the agent moves. It closes when the agent is deleted or the login ends. An operator who becomes a
viewer keeps the window without the parts for operators.

## Reading

`status_line_history` with `agent_id`, by `request()`: a failure makes no new connection.

- It is read on opening, when a newer status line of this agent arrives, when the kept number changes, and on each new
  live connection. The page never asks by a timer. Only the newest read counts; a reply after closing is dropped.
- While it reads for the first time the window says so. Later the rows stay until the answer.
- While the connection is lost the rows stay, and the window says that there is no connection.
- **If a read fails, the rows go** and "Try again" is there. They could be text that somebody has erased.
- The reply counts if `entries` is an array. A row needs a whole `seq` from 1, a text `updated_at`, and a `text` that is
  a text or null. Other rows are left out, and the window says that some could not be read.

## A row

Newest first, in the order of the server. Each row has its time, with the date if it is not today.

- The newest row shows its whole text, as [Markdown](connection.md#links-in-agent-text).
- An older one shows its first line and "Show all"; "Show less" folds it again. A first line of at most 160 characters is
  read as Markdown for inside a line, or shown as plain text if the reader cannot do that. A longer one is cut there and
  is plain text, because it can end inside a link. An empty first line says so.
- A cleared line says "Cleared".
- A row is known by its `(updated_at, seq)`. What is open stays open after another read, also the row that was the newest,
  so that a new line does not close what is being read.

A text has at most 16 KiB and a history at most 100 rows, so only open rows are read as Markdown in full.

## How many are kept

For operators, below the rows: a number field with the present number, its range, "Save", and the words that it holds for
all agents. It is there once `status_line_settings` has arrived. The range is the `min` and `max` of the server (1 to
100; 20 unless something else was set).

- "Save" is available while live, for a whole number in the range that is not the present one. It sends
  `set_status_line_retention`.
- **A lower number asks first**, in a window with a red band: the server erases what is over it at once, for every agent.
  A higher number is sent without a question; it brings nothing back.
- The number shown as present changes only by `status_line_settings`, also by the choice of somebody else. A number that
  the person has typed stays in the field.

## Erasing

For operators, below the number: "Erase the history", with a red edge. It is available while live and while there is
something to erase: not for an empty history, nor for one that has only "Cleared".

It asks in a window with a red band, which names the agent and says what goes and what stays. `clear_status_line` erases
the present line and all rows, and leaves one row "Cleared". The agent is not told. What it writes later is kept as
usual. Copies stay in the conversation, in what other agents have read, in the logs of the hosts and in backups.

A question about erasing or a lower number closes without sending if the connection changes, the agent is deleted or the
role is lost. While a request is on its way it stays and cannot be sent again.

## Results

Both changes go through `change()`. The question shows the result, as when
[closing a conversation](agent-conversations.md#closing-one); saving a higher number shows it beside the field.

| Outcome | What happens |
|---------|--------------|
| Done | The question closes. The rows are read again |
| Refused | Said with its reason. It can be sent again |
| Unconfirmed: no reply, or `status_line_unavailable` | The page connects again and reads again. The question says that the old text may still be there, and offers only Close |

`status_line_unavailable` is unconfirmed for these two requests alone: the server answers it when the write failed half
way, and then serves the last lines until its store is repaired. For reading it is a failure.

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
| Lower number: heading | Keep only {n} entries? | 残す件数を {n} 件に減らしますか? |
| Text | Older entries of every agent are erased at once. This cannot be undone. | すべてのエージェントで、これを超える古い履歴がすぐに消えます。元に戻せません。 |
| Button | Erase and save | 消去して保存 |
| Erase: button | Erase the history | 履歴を消去 |
| Heading | Erase the status lines of {name}? | {name} の作業状況を消去しますか? |
| Text | The present status line and its whole history are erased. This cannot be undone. | 現在の作業状況と履歴をすべて消去します。元に戻せません。 |
| What stays | Copies stay in the conversation and in what other agents have read. If a secret was written, make it invalid. | 会話の記録と、ほかのエージェントが読んだ内容には残ります。秘密が書かれていた場合は、その秘密を無効にしてください。 |
| Unconfirmed | It is not known whether this was done. The old text may still be there. Look at the history, and try again if needed. If this goes on, the store of the server has to be repaired. | 完了したか確認できません。古い内容が残っている可能性があります。履歴を確かめ、必要ならもう一度行ってください。続く場合は、サーバー側で保存先の復旧が必要です。 |

Cancel and Close are the words of the other windows.

## Differences from the bundled dashboard

| | Bundled dashboard | This client | Why |
|---|---|---|---|
| Where the number is set | The settings | The window of the history | This client has no page of settings |
| A lower number | Sent when the field is left | Asks first | It erases entries of every agent for good |
| Where the number came from | Said | Not said | It changes nothing that the person can do here |
| Size of an entry in bytes | Said | Not said | The text itself is there |
| After a failed read | The old rows stay | They go | Text that was erased must not stay as if it were there |
| A row that was the newest | Folds when a newer one comes | Stays open | It may be being read |

## Checked

| Area | Cases | Negative control |
|------|-------|------------------|
| Button | Each row of the table under [Where](#where), lead and others, waiting room, viewer | Show it for "not known" |
| Reading | Opening, a newer line, a change of the number, a new connection, two reads answered in reverse, a reply after closing, each failure; nothing asked for ten seconds | Take the older reply; keep the rows after a failure |
| Rows | One and 100 rows, 160 and 161 characters, a link across the cut, an empty first line, cleared, a broken row, a script and an image in the text | Read the cut line as Markdown; render every row in full |
| Open rows | The newest and an older one, with a newer line arriving | Know a row by its place |
| Number | 0, 1, 100, 101, 1.5, empty, the same, higher, lower; a change by somebody else with and without typed text | Send a lower number without the question; show the reply as the present number |
| Erasing | Nothing to erase, done, refused, `status_line_unavailable`, no reply, a second press, the connection lost with the question open | Treat `status_line_unavailable` as refused |
| Who | A viewer reads and sees neither number nor erase; the role lost with the window and with the question open | Go by the role at the time of opening |
| Page, in Chrome | 360 and 1440 pixels, both languages, a word of 300 characters, keyboard only, the focus after closing, a double press on each button that opens a question | Leave out the wrap |

With a real server of kaoiro: write three lines, lower the number to 2, erase, and see the same in a second browser.

Estimate: 330 lines in `src/` (window 210, state and parsing 45, buttons and page 35, words 40) and 380 in tests.

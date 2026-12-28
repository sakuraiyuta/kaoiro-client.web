---
title: Questions for later
description: How the operator sees, answers and asks back about a question that an agent left without holding its turn open.
status: draft
last_updated: 2026-12-29
related_adrs: [3, 4]
related_specs: [question-card, question-delivery, first-release, notifications, places, look]
---

# Questions for later

An agent can leave a question with the operator and end its turn or go on. The answer reaches it later as an input.
The server part is [kaoiro issue 2053](https://github.com/sakuraiyuta/kaoiro/issues/2053); its contract is [operator
questions](https://github.com/sakuraiyuta/kaoiro/blob/dba9586bb1aa7a66a22288d378eaa36ebf3caec0/docs/reference/inter-agent/operator-questions.md#clients).
The meaning of a question is in [question card](question-card.md), its way to the agent in [question
delivery](question-delivery.md). This document says what this client does.

The bundled dashboard is the model. The operator decided on 2026-12-29 what is different here:

1. a question stands in the list of what waits and opens in the same dialog as the questions of today,
2. one that has stopped the agent is "stopped", in red and in front; any other one is "asks for you", with the date,
3. the questions that are over are folded away,
4. a question stands at the desk of its agent too.

Below, "question" means one of these. A question that holds a call of a tool open is a **request**, as before; nothing
changes for it.

## What the server offers

| In the answer to the join | Here |
|---------------------------|------|
| No `operator_questions: "v1"`, as for a viewer | Nothing of this document is there |
| Only this | All but asking back |
| Also `operator_question_exchanges: "v1"` | Everything |

## The list of questions

It arrives as a whole after each join and by single changes after that, and is kept with the rest of the state
([connection](connection.md#state)). `operator_questions_snapshot` replaces it. `operator_question_changed` puts in or
replaces one question, then takes out the ids in `removed`; before a snapshot it changes nothing. **Only these two
events change it.** The question in the reply to a request is not used: the same change comes as an event.

It has three cases: *not received*, *known*, and *unavailable*, which the server says with a snapshot and which ends
with the next whole list. While the connection is lost, the last list stays with the rest of the last state and
nothing can be sent, as with the requests: a number that falls to nothing would say that nothing waits. The next
connection starts with *not received*.

A malformed question is left out and counted; the others stay. A malformed change changes nothing.

An open question whose last exchange has no reply is **asked back**: it waits for the agent. An open one that is not
asked back **waits for the operator**. All others are **over**: answered, withdrawn or closed.

## What waits

A question that waits for the operator is an entry of the list of what waits, on the list of desks and at the desk at
which its agent sits now, wherever it was asked. An agent without a desk has its place as for any other entry.

| Its field `waiting` | Mark | Counts as stopped |
|---------------------|------|-------------------|
| `true` | "Stopped", as for a request | Yes, in the bar, on the card of the desk and in the order of the desks |
| `false` | "Asks for you", as for a mark of an agent | No |

- The order: requests and permission settings as today, then questions that are "stopped", the oldest first; then the
  marks of the agents, the other questions, the oldest first, and the errors. "Oldest" is by `asked_at`, then by id.
- An entry has the face, the name, the desk and the time as today, then the decision, and for one that is not stopped
  "Needed by:" and that text. One button, "Answer", opens the dialog.
- `needed_by` is a text of the agent. It orders nothing and nothing happens when a date in it has passed.

**Asked back** ones stand below these entries on the same paper, under the heading "Waiting for the agent's reply",
the oldest first, without a mark, with the button "Open". They are not in any number. The heading is there only with
such a question. The paper is there if it has an entry of either kind.

While the list is *unavailable*, the paper has one line instead of the questions: "The questions cannot be read at the
moment." On the list of desks only. It counts as something in the first column ([places](places.md#pages)) and is in
no number.

**Notifications.** A question that waits is a new entry as others are ([notifications](notifications.md#what-is-new)),
with the kind "question". It is seen before if an earlier look had a question of this id that waited. So one that
comes back rewritten is told again only if a look in between had it as asked back. The look needs the list of
questions too, if the server has them.

## Questions that are over

On the list of desks, at the very end of the matters, below the link to all closed matters: a button "Questions that
are over (12)", which opens and closes the list below it, closed when the page opens. It is there if there is such a
question. It counts as nothing in the first column, like the link. In a row: the decision, the agent, the time it
ended, and what became of it:

| State | Delivery | Words |
|-------|----------|-------|
| Answered | `kept` | Answered. Not handed over yet |
| | `handed_over` | Answered. It is not known whether it arrived |
| | `accepted` | Answered. The agent has taken it in |
| | `impossible` | Answered, but the agent does not exist any more |
| Withdrawn | — | Withdrawn by the agent |
| Closed | — | Closed, because the agent does not exist any more |

The newest first, by `final_at` or, without one, by the time of the answer. The button of a row, "Open", opens the
dialog, where nothing can be written. The server keeps the newest 50; the button says nothing about older ones.

## The dialog

It has the head of the dialog of today: the mark, "A question of NAME", and the decision as the title. All texts of
the question are Markdown of an agent and shown by the one reader for it ([connection](connection.md)). In this order,
each only if it is there:

1. what happened (see below), 2. the background, 3. the options with their descriptions, 4. each asking back with its
reply, 5. the recommendation, 6. "What is stopped" or "What goes on meanwhile", 7. "Needed by", 8. "What a different
answer costs", 9. the room, if the agent was in another one when it asked.

**It shows the question as the list has it**, and follows it while it is open: to a rewritten text, to an answer that
somebody else gave, to its end. If the question is not in a new list any more, the dialog keeps what it last showed
and says so. It is closed by the person, by the end of the login, and when the server does not offer questions any
more.

### Answering

One of the options or none, and a comment; at least one of the two. "No option" can be chosen again. The two do not
exclude each other, unlike in a request. The button is "Answer". An answer can also be given while the question is
asked back; the dialog says so: "You can decide without waiting for the reply."

### Asking back

With the capability, for a question that waits for the operator. The button "Ask back" opens a field of its own with
"Send the question back"; the answer that is being written stays. After three times there is a line instead: "This
question was asked back three times. That is the limit." Without the capability there is neither.

### What was written

- For each question there is one draft: the option, the comment, the text to ask back, and the revision it is about.
  It lives as long as the login in this page, also while the dialog is closed and the connection is lost. It ends when
  it was sent with success, and when a whole list arrives without the question and the dialog does not show it.
- **If the question has another revision than the draft**, the texts stay, the option is taken back, and at the top it
  says: "The question was rewritten. Look at it and your answer again." That goes with the next choice, input or press
  of a button. It also holds for a list after a new connection.
- When the question is over and the draft has text that was not sent, the text is there to read and copy, under "Not
  sent".

### Sending

Both requests name the question and the revision on the page. An answer has `option`, counted from 1, and
`question_comment` only if there is one, and `knows_revisions: true` only if the server offers asking back, because an
older one refuses the field.

**One request at a time for each question.** From the press until its outcome is known, all fields of the question are
locked and nothing else about it can be sent.

| Outcome | What happens |
|---------|--------------|
| Done | What was sent is taken out of the draft: the option and the comment, or the text to ask back. Until the list has the change, the fields stay locked and it says "Sent" |
| Refused, `question_final` | "This question was already over." The texts stay |
| Refused, `stale_revision` | "The question was rewritten in the meantime." Nothing can be sent until the list has another revision or a new connection has brought a list |
| Refused, `already_asked_back` | "Somebody has already asked back." |
| Refused, `ask_back_limit` | The line about the limit |
| Refused, `ask_back_unsupported` | "This agent cannot take a question back at the moment. You can answer with a comment." |
| Refused, `question_too_large` | "The text is too long." |
| Refused, any other reason | As for other requests, with the reason |
| Unconfirmed | As for every change: a new connection reads everything again ([requests](connection.md#requests)). `question_change_unconfirmed` is unconfirmed too. Until the new list is there it says "No answer from the server. It may have arrived." If the list then has the question unchanged, it did not count, and the person can send again |

Nothing is ever sent by itself. The words of an outcome go with the next input, press, or change of the question that
ends the reason for them. An outcome that arrives after the login ended, or for a question that has another revision
by then, changes nothing but the lock.

After an answer the dialog stays and shows it with what became of it, by the table of the questions that are over. For
`handed_over` it adds: "If the agent does not react, tell it in the conversation to read its questions." An asking
back shows the same words for its own delivery.

It never grants a permission for a tool, and nothing in the dialog says so.

## New words

The words of the tables above and these. The Japanese follows the words the client already has.

| English | Japanese |
|---------|----------|
| Answer (button) | 回答 |
| Open (button) | 開く |
| Needed by: | 期限: |
| Waiting for the agent's reply | エージェントの返信待ち |
| The questions cannot be read at the moment. | 現在、質問を読み込めません。 |
| Questions that are over (12) | 終了した質問 (12) |
| Answered. Not handed over yet | 回答済み。エージェントにはまだ渡していません |
| Answered. It is not known whether it arrived | 回答済み。届いたかどうかは分かりません |
| Answered. The agent has taken it in | 回答済み。エージェントが受け取りました |
| Answered, but the agent does not exist any more | 回答済み。エージェントが削除されたため、渡せません |
| Withdrawn by the agent | エージェントが取り下げました |
| Closed, because the agent does not exist any more | エージェントが削除されたため、終了しました |
| Background | 背景 |
| Options | 選択肢 |
| No option | 選択しない |
| Recommendation | 推奨 |
| What is stopped | 停止している作業 |
| What goes on meanwhile | 回答までの間に進める内容 |
| What a different answer costs | 推奨と異なる回答の場合の影響 |
| Asked at the desk NAME | 質問時の机: NAME |
| Comment | コメント |
| You asked back | こちらからの聞き返し |
| Reply of the agent | エージェントの返信 |
| Ask back | 聞き返す |
| Send the question back | 聞き返しを送信 |
| You can decide without waiting for the reply. | 返信を待たずに回答することもできます。 |
| This question was asked back three times. That is the limit. | 聞き返しは 3 回までです。この質問では、これ以上聞き返せません。 |
| The question was rewritten. Look at it and your answer again. | 質問が書き直されました。内容と回答をもう一度確認してください。 |
| Not sent | 未送信の内容 |
| Sent | 送信しました |
| This question was already over. | この質問は、すでに終了しています。 |
| The question was rewritten in the meantime. | 送信までの間に、質問が書き直されました。 |
| Somebody has already asked back. | すでに聞き返し済みです。 |
| This agent cannot take a question back at the moment. You can answer with a comment. | このエージェントには、現在は聞き返しを送れません。コメントで回答することはできます。 |
| The text is too long. | 文が長すぎます。 |
| No answer from the server. It may have arrived. | 応答がありません。送信した内容が届いている可能性があります。 |
| This question is not in the list any more. | この質問は、もう一覧にありません。 |
| If the agent does not react, tell it in the conversation to read its questions. | 反応がない場合は、会話で「自分の質問を確認して」と伝えてください。 |

## Checked

- Each line of each table above. The three kinds of server, and a viewer.
- The list: a change before the snapshot, a malformed question and a malformed change, `removed` with and without the
  changed one, unavailable and known again, the loss of the connection and the next one.
- Which entries are where: stopped and not, asked back, over; at the desk of the agent, after its move, without a
  desk, not connected. The numbers in the bar, on the card of the desk and in the title of the page, and the order of
  the desks. The order of all kinds of entries.
- The columns with only an asked back question, with only questions that are over, and with only "cannot be read".
- The dialog while the question is rewritten, answered by somebody else, withdrawn, and not in the next list: with an
  option, a comment and a text to ask back, open and closed.
- What is sent: option only, comment only, both, without `knows_revisions`, with it; the revision that is on the page.
- One request at a time: a second press, an asking back during an answer, closing and opening the dialog meanwhile.
  Done before the change arrives and after it.
- Unconfirmed: exactly one new connection; then the question unchanged, answered, and rewritten. No request goes out
  by itself.
- A refusal for each reason in the table, with the texts still there. After `stale_revision` the button stays off for
  a change of the same revision.
- Two questions of one agent with a draft each. Another login has no draft.
- Notifications: a new question, one at the first look, one that comes back rewritten.
- Texts with links, HTML, images and 15,000 bytes; six options; three exchanges; at 360 and 1440 pixels, light and
  dark: nothing overlaps and the page does not scroll sideways. The focus after the dialog, also if its entry is gone.

## Not included

- An order of the options as an answer, the link to a matter, and references: the server does not have them yet.
- The earlier texts of a rewritten question. The server does not keep them.
- A paper at the seat of the agent who asked, a search, and the questions that are over at a desk.
- Answering a question from the conversation of the agent.
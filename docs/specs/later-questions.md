---
title: Questions for later
description: How the operator sees, answers and asks back about a question that an agent left without holding its turn open.
status: accepted
last_updated: 2027-01-02
related_adrs: [3, 4]
related_specs: [question-card, question-delivery, first-release, notifications, places, look]
---

# Questions for later

An agent can leave a question with the operator and end its turn or go on. The answer reaches it later as an input.
The server part is [kaoiro issue 2053](https://github.com/sakuraiyuta/kaoiro/issues/2053); its contract is [operator
questions](https://github.com/sakuraiyuta/kaoiro/blob/dba9586bb1aa7a66a22288d378eaa36ebf3caec0/docs/reference/inter-agent/operator-questions.md#clients).
The meaning of a question is in [question card](question-card.md), its way to the agent in [question
delivery](question-delivery.md). This document says what this client does.
The [ordered answers specification](ordered-answers.md#changes-to-questions-for-later)
specifies the additions to this baseline, including the matter of a question.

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
| Only this | Ordinary answers and any recorded matter. No asking back or sending ordered answers |
| Also `operator_question_exchanges: "v1"` | Everything |

## The list of questions

It arrives as a whole after each join and by single changes after that, and is kept with the rest of the state
([connection](connection.md#state)). `operator_questions_snapshot` replaces it. `operator_question_changed` puts in or
replaces one question, then takes out the ids in `removed`; before a snapshot it changes nothing. **Only these two
events change it.** The question in the reply to a request is not used: normally the same change comes as an event. The
server can have stored a change without an event for it; for that see [sending](#sending).

It has three cases: *not received*, *known*, and *unavailable*, which the server says with a snapshot and which ends
with the next whole list. The next connection starts with *not received*.

**While the connection is lost, the last list stays, also in an open dialog**, with the rest of the last state and by
the same rule ([connection](connection.md#state)): it goes when a join lacks the capability, and with the login. The
dashboard hides it at once. The reason for the difference: somebody who is writing an answer must not lose the
question at each break of a phone's connection, and a number that falls would say that less waits. The server does not
say why it ends a connection, so what a person saw last stays readable also after the role was taken away, until a
join tells, or a [refusal for want of the role](#sending). That holds today for the requests with their commands and
for the transcripts, which have the same readers.

A malformed question is left out and counted; the others stay. A malformed change changes nothing.

An open question whose last exchange has no reply is **asked back**: it waits for the agent. An open one that is not
asked back **waits for the operator**. All others are **over**: answered, withdrawn or closed.

## What waits

A question that waits for the operator is an entry of the list of what waits, on the list of desks and at the desk at
which its agent sits now, wherever it was asked. An agent without a desk has its place as for any other entry.

The [agent's conversation](conversation-cards.md) opens the same dialog.

| Its field `waiting` | Mark | Counts as stopped |
|---------------------|------|-------------------|
| `true` | "Stopped", as for a request | Yes, in the bar, on the card of the desk and in the order of the desks |
| `false` | "Asks for you", as for a mark of an agent | No |

- The order, group by group: requests and permission settings, the questions that are "stopped", the marks of the
  agents, the other questions, and the errors. In each group the oldest is first. A question's time is `asked_at`, then
  its id; for the others equal times go by the agent's id, and marks then by their own id. An entry without a time, as a
  request that cannot be shown or a permission setting, is last in its group.
- An entry has the face, the name, the desk and the time, with the day unless it is today, then the decision, and for
  one that is not stopped "Needed by:" and that text. One button, "Answer", opens the dialog.
- `needed_by` is a text of the agent. It orders nothing and nothing happens when a date in it has passed.

**Asked back** ones stand below these entries on the same paper, under the heading "Waiting for the agent's reply",
the oldest first, without a mark, with the button "Open". They are not in any number. The heading is there only with
such a question. The paper is there if it has an entry of either kind.

While the list is *unavailable*, the paper has one line instead of the questions: "The questions cannot be read at the
moment." On the list of desks only. It counts as something in the first column ([places](places.md#pages)) and is in
no number.

**Notifications.** A question that waits is an entry as others are ([notifications](notifications.md#what-is-new)), of
the kind "question", known by its id **and its revision**. So one that comes back rewritten is new. As for every kind,
no text of it is in the notification. The list of questions has its own first look: the first known list of a login
tells nothing. While it is not received or unavailable, questions take no part in the look, and the other kinds go on.
The dashboard does not notify about questions; here the rule of this client holds, that what is new in the list of
what waits is told if the person turned that on.

**The paper and the numbers are two things.** The paper is there with an entry, an asked back question or the line
about reading; the numbers count only the entries.

## Questions that are over

On the list of desks, at the very end of the matters, below the link to all closed matters: a button "Questions that
are over (12)", which opens and closes the list below it, closed when the page opens. It is there if there is such a
question. It counts as nothing in the first column, like the link. In a row: the decision, the agent, the time it
ended, with the day unless it is today, and what became of it:

| State | Delivery | Words |
|-------|----------|-------|
| Answered | `kept` | Answered. Not handed over yet |
| | `handed_over` | Answered. It is not known whether it arrived |
| | `accepted` | Answered. The agent has taken it in |
| | `impossible` | Answered, but it cannot be handed over any more |
| Withdrawn | — | Withdrawn by the agent |
| Closed | — | Closed: the agent was deleted or lost its access |

The newest first, by `final_at` or, without one, by the time of the answer. The button of a row, "Open", opens the
dialog, where nothing can be written. The number is that of the questions in the list. Nothing is cut here.
The server keeps open questions and answers still kept for delivery.
For the rest it keeps the newest 50 on `v2026.12.28.1` and
[up to 200 within a byte limit](https://github.com/sakuraiyuta/kaoiro/blob/4973aeed68d8a81d2652394690b23d2cdcd406c6/docs/reference/inter-agent/operator-questions.md#rows)
on the server with ordered answers.

## The dialog

It has the head of the dialog of today: the mark, "A question of NAME", and the decision as the title.
The recorded matter, if present, is plain text below the decision. The other texts of
the question are Markdown of an agent and shown by the one reader for it ([connection](connection.md)). In this order,
each only if it is there:

1. what happened (see below); for one that is over, what became of it, and the answer as the server has it, with the
chosen option or ranked list and any comment, or the reason of the withdrawal, 2. the background, 3. the options with their
descriptions, 4. each asking back with its reply, 5. the recommendation, 6. "What is stopped" or "What goes on
meanwhile", 7. "Needed by", 8. "What a different answer costs", 9. the room, if the agent was in another one when it
asked.

It opens at its start, with the focus on the title, so that a long question is read from the top.

The words of the link to the conversation are those of
[question card](question-card.md#words-on-the-cards).

**It shows the question as the list has it**, and follows it while it is open: to a rewritten text, to an answer that
somebody else gave, to its end. If the question is not in a new list any more, the dialog keeps what it last showed
and says so. It is closed by the person, by the end of the login, and by a join that lacks questions or any other
capability that the connection before had ([connection](connection.md#state)).

### Answering

Enter on a radio button or checkbox does not send an answer.

When asked for an order, [rank all options](ordered-answers.md#put-all-options-in-order)
or leave them all unchecked to send a comment alone.

Otherwise, one of the options or none, and a comment; at least one of the two. "No option" can be chosen again. The two do not
exclude each other, unlike in a request. The button is "Send this answer". An answer can also be given while the
question is asked back; the dialog says so: "You can decide without waiting for the reply."

### Asking back

With the capability, for a question that waits for the operator. The button "Ask back" opens a field of its own with
"Send the question back"; the answer that is being written stays. After three times there is a line instead: "This
question was asked back three times. That is the limit." Without the capability there is neither.

### What was written

For each question there is one draft: the option (or [order](ordered-answers.md#draft-and-request)), the comment, the text to ask back, and the revision it is about.

- It lives also while the dialog is closed and the connection is lost. It ends with the login, with a join that lacks
  questions or any other capability that the connection before had ([connection](connection.md#state)), with a refusal
  for want of the role, and when the question is **gone**: a whole list without a
  malformed question does not have it, or `removed` names it. While the dialog shows the question, that last one waits
  until the dialog is closed. An unavailable list, or one with a malformed question, does not say that it is gone.
- **If the list has another revision than the draft**, the texts stay, the option or ranking is cleared, and at the top it
  says: "The question was rewritten. Look at it and your answer again." That goes with the next choice, input or press
  of a button. It also holds for a list after a new connection.
- When the question is over and the draft has text, the text is there to read and copy, under "What you wrote". It is
  not said that it was not sent, because that is not always known.

### Sending

| Request | Fields |
|---------|--------|
| `answer_operator_question` | `question_id`, `revision`, `option` (from 1) if one is chosen (for an order see [the order fields](ordered-answers.md#draft-and-request)), `question_comment` if it is not blank, and `knows_revisions: true` if the server offers asking back. An older server refuses that field |
| `ask_back_operator_question` | `question_id`, `revision`, `question_comment` |

**Something can be sent only if** the connection is live, the list is *known*, it has the question, and the question
is open there with the revision that the dialog shows, and nothing holds the question. Otherwise the dialog says why
nothing can be sent. It can still be read, and written in too, unless the question is held or over.

**A press holds the question**: its fields are locked and nothing else about it can be sent, also after the dialog was
closed and opened, and whatever the list says meanwhile. So what is in the locked field is what was sent. There are
these kinds of outcome:

| Outcome | The question is held until | The draft | Words |
|---------|----------------------------|-----------|-------|
| **Done** | the list has caught up | What was sent is taken out, whatever the revision is by now | "Sent" |
| **It was not as shown any more**: refused with `question_final`, `stale_revision`, `already_asked_back`, `unknown_question` | the list has caught up | Stays | "This question was already over.", "The question was rewritten in the meantime.", "Somebody has already asked back.", "This question is not in the list any more." |
| **Not known**: unconfirmed as for every change ([requests](connection.md#requests)), also `question_change_unconfirmed` | the list has caught up | Stays | "No answer from the server. It may have arrived." |
| **Not taken**: any other refusal but the next one | at once | Stays | See below |
| **Want of the role**: `forbidden` | — | Goes | None |

**The list has caught up** as soon as one of these is so, and not before the outcome is there:

1. since the press, the list has or had the question with another state, another revision or another number of
   exchanges than at the press, or the question is gone in the sense of the [draft](#what-was-written),
2. the list of a later connection has the question, whatever is in it.

A change of the delivery alone, an unavailable list and one from which a malformed question was left out are none of
these: the question stays held.

**A new connection** is made if the outcome is "not known", at once, or if a question is still held 5 seconds after
its outcome. The rule for every change holds for the two together: it is made **once for the connection on which the
press was**, whatever the number of questions, and only if that is still the present one. If it was replaced or lost
already, its successor is what is waited for, and nothing replaces that one on behalf of an older press. So a list
that does not come makes no further connections.

**`forbidden`** is what the server says to these two requests only if the person has not, or no longer, the role. The
change may have been stored. On the present connection all that is kept goes at once, as after a join that lacks a
capability: the questions, the drafts, what is held, and the open dialog. Then a new connection is made, and nothing is
shown before its join has told what the person may see. From an older connection it changes nothing.

- With the end of the login every press ends too: its outcome and its 5 seconds change nothing in the next login, also
  for a question with the same id.
- After "not known", if the question is then in the list as it was at the press, it says: "The list does not show what
  you sent. It can still arrive." The person can send again. If the first one is stored after all, it comes as an
  event like a change by somebody else, and the server takes one answer only. An asking back that is stored late and
  an answer can both reach the agent.
- Nothing is ever sent by itself.

| Refused, not taken | Words |
|--------------------|-------|
| `ask_back_limit` | The line about the limit |
| `ask_back_unsupported` | "This question cannot be asked back at the moment. You can answer it." |
| `order_unsupported` | "The server refused an ordered answer." |
| `invalid_answer` | "The answer was invalid. Check it and try again." |
| `question_too_large` | "The text is too long." |
| Any other | As for other requests, with the reason |

The words of an outcome go with the next input or press, and when the question changes in the list, except those after
"not known".

After an answer the dialog stays and shows it with what became of it, by the table of the questions that are over. For
`handed_over` it adds: "If the agent does not react, tell it in the conversation to read its questions."

An asking back has words of its own, next to it:

| Delivery of the asking back | Words |
|-----------------------------|-------|
| `kept` | Not handed over yet |
| `handed_over` | It is not known whether it arrived |
| `accepted` | The agent has taken it in |
| `not_needed`, with a reply | None |
| `not_needed`, without a reply | Not handed over, because it was not needed any more |
| `impossible` | It cannot be handed over any more |

An answer never grants a permission for a tool.

## New words

The words of the tables above and these. The Japanese follows the words the client already has.

| English | Japanese |
|---------|----------|
| Answer (button of an entry), Send this answer (button in the dialog) | 回答、この内容で回答 |
| Open (button) | 開く |
| Needed by: | 期限: |
| Waiting for the agent's reply | エージェントの返信待ち |
| The questions cannot be read at the moment. | 現在、質問を読み込めません。 |
| Questions that are over (12) | 終了した質問 (12) |
| Answered. Not handed over yet | 回答済み。エージェントにはまだ渡していません |
| Answered. It is not known whether it arrived | 回答済み。届いたかどうかは分かりません |
| Answered. The agent has taken it in | 回答済み。エージェントが受け取りました |
| Answered, but it cannot be handed over any more | 回答済み。エージェントには渡せなくなりました |
| Withdrawn by the agent | エージェントが取り下げました |
| Closed: the agent was deleted or lost its access | 終了しました。エージェントが削除されたか、接続の権限を失いました |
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
| What you wrote | 入力していた内容 |
| Sent | 送信しました |
| This question was already over. | この質問は、すでに終了しています。 |
| The question was rewritten in the meantime. | 送信までの間に、質問が書き直されました。 |
| Somebody has already asked back. | すでに聞き返し済みです。 |
| This question cannot be asked back at the moment. You can answer it. | 現在、この質問は聞き返せません。回答することはできます。 |
| The server refused an ordered answer. | サーバーが順番での回答を受け付けませんでした。 |
| The answer was invalid. Check it and try again. | 回答が無効です。内容を確認してもう一度送ってください。 |
| The text is too long. | 文が長すぎます。 |
| No answer from the server. It may have arrived. | 応答がありません。送信した内容が届いている可能性があります。 |
| The list does not show what you sent. It can still arrive. | 送信した内容は、一覧ではまだ確認できません。後から届くことがあります。 |
| Not handed over yet | エージェントにはまだ渡していません |
| It is not known whether it arrived | 届いたかどうかは分かりません |
| The agent has taken it in | エージェントが受け取りました |
| Not handed over, because it was not needed any more | 不要になったため、エージェントには渡していません |
| It cannot be handed over any more | エージェントには渡せなくなりました |
| This question is not in the list any more. | この質問は、もう一覧にありません。 |
| If the agent does not react, tell it in the conversation to read its questions. | 反応がない場合は、会話で「自分の質問を確認して」と伝えてください。 |

## Checked

- Each line of each table above. The three kinds of server, and a viewer.
- The list: a change before the snapshot, a malformed question and a malformed change, `removed` with and without the
  changed one, unavailable and known again.
- The dialog open with a draft through each of these: the connection lost while attempts go on failing, live again
  without the list, *unavailable*, a list without the question. Each time it can be read and written in, and nothing
  can be sent. Then a join as a viewer, and another login: the question and the draft are gone.
- Which entries are where: stopped and not, asked back, over; at the desk of the agent, after its move, without a
  desk, not connected. The numbers in the bar, on the card of the desk and in the title of the page, and the order of
  the desks. The order of all kinds of entries.
- The columns at 900 and 901 pixels with only an asked back question, only questions that are over, and only the line
  about reading, on the list and at a desk. The numbers are 0.
- More than 50 questions that are over, some of them kept.
- The dialog while the question is rewritten, answered by somebody else, withdrawn and removed: with an option, a
  comment and a text to ask back, open and closed. A list with a malformed question ends no draft.
- What is sent: option only, comment only, both, blank text; without `knows_revisions`, with it.
- The holding: a second press, an asking back during an answer, closing and opening the dialog meanwhile, and no writing
  in a held field. For Done and for each refusal of the second kind: the event before the reply, after it, and never; an
  event about another question, and one that changes only the delivery.
- What does not end the holding: *unavailable*, and a whole list, also on the next connection, from which this question
  was left out as malformed. Then the list has it again, unchanged: the holding ends. A list of the next connection
  that has this question and leaves out another one as malformed ends it too.
- The number of new connections, each time exactly one: an event that never comes; two questions whose 5 seconds end one
  after the other while the new connection has no list yet; one question in its 5 seconds and another "not known"; the
  connection lost by itself in the 5 seconds (then no other than the usual one). After Done and the refusals of the
  second kind: none if the event comes in time.
- `forbidden` before and after the change was stored, while the next joins fail: no text of a question is on the page,
  nothing more is sent. Then a join as an operator, and one as a viewer. A `forbidden` of a connection that was
  replaced.
- The end of the login with a request on its way and in the 5 seconds, then a login with the same question: its draft
  and its connection stay.
- An asking back whose reply comes after the event with the rewritten question: the text that was sent is gone, and a
  text for the answer stays with its line about the rewriting.
- Not known: then the question unchanged, answered, asked back, and rewritten; unchanged
  and the first one stored afterwards. No request goes out by itself.
- A join that loses only asking back: the draft and the dialog go.
- Two questions of one agent with a draft each.
- Notifications: a new question, the first list of a login, one that comes back rewritten, one that was *unavailable*
  in between, and a permission request while the list is unavailable.
- Texts with links, HTML, images and 15,000 bytes; six options; three exchanges; at 360 and 1440 pixels, light and
  dark: nothing overlaps and the page does not scroll sideways. The focus at the opening and after the dialog, also if
  its entry is gone.
- A first list of about 7.8 MB arrives and the page can be used; how long that takes is noted.

## Not included

- References.
- The earlier texts of a rewritten question. The server does not keep them.
- A paper at the seat of the agent who asked, a search, and the questions that are over at a desk.
- Answering a question from the conversation of the agent.

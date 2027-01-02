---
title: Question card
description: What a question card contains, how the operator answers it, and how it is revised.
status: draft
last_updated: 2027-01-02
related_adrs: [1, 3, 4]
related_specs: [first-release, later-questions, look]
---

# Question card

A question card lets an agent ask the operator for one decision. This draft
covers what the card means. The wire format, storage and layout are not covered:
see [agent-ui-emission](../open-questions/agent-ui-emission.md) and
[card-lifecycle](../open-questions/card-lifecycle.md).

## Kinds

There are two kinds, waiting and non-waiting
([ADR-0003](../adr/0003-two-kinds-of-question-cards.md)). The agent states the
kind and the client shows the difference.

## Fields

| Field | Waiting | Non-waiting | Content |
|-------|---------|-------------|---------|
| Decision | required | required | One sentence, one decision |
| Background | required | required | Why the decision is needed now |
| Options and their differences | required | required | May be a comparison table. Omitted when the question only takes free text |
| Recommendation and reason | required | required | "None" is allowed, with the reason |
| Stopped work | required | — | What cannot go on |
| Provisional choice | — | required | What the agent assumes until the answer arrives |
| Needed by | — | required | When the answer is needed |
| Cost of a different answer | — | required | What has to be redone |
| References | optional | optional | Links to issues, files, commits |

A card with a missing required field is returned to the agent and not shown.
The instructions to the agent say that the card must be understandable without
the log.

## Answers

- Choose an option, write a comment, or both. A comment alone is a valid
  answer. A request with one choice is different: an option and own words
  exclude each other, and only the last of the two is sent.
- When the question asks for an order, return all options in order,
  with or without a comment, or a comment alone. See
  [ordered answers](ordered-answers.md).
- Ask back. The question goes to the agent, and the card stays open. It needs a
  text. Until the revision arrives the card does not count as waiting for the
  operator.
- An answer belongs to the revision that was shown. If the card changed in the
  meantime, the draft is kept and has to be confirmed again.
- On the card of a request that holds a turn open, Enter on a radio button or
  checkbox does not send an answer. A [question for
  later](later-questions.md#answering) has the same rule.

What this client does with a question that the agent does not wait for, including asking back, is specified in
[questions for later](later-questions.md).

## Revisions

- The agent answers a counter-question with a revision of the same card. The
  revision includes the counter-question and the reply.
- The client shows the latest revision and folds the earlier ones.

## Words on the cards

The words of a card tell what is happening and what to do next. This is
about the card of a request that holds a turn open (a question or a
permission) and the dialog of a [question for later](later-questions.md).
What a button does, when it can be pressed, what is sent and the server stay
as they are. The line of row 1 goes away sooner than today, and the label of
row 9 depends on the kind of question. Marks, counts and places stay.

| # | Where | Today | English and Japanese | Shown when | Why |
|---|-------|-------|----------------------|------------|-----|
| 1 | Line below the heading of a request card | "The agent waits until you answer." 回答するまで、このエージェントは待機します。 | The same words | With the mark "Stopped": only while the answer can be given. Not once it is on its way or passed on, not when the agent stopped waiting or it is not known, not without a connection | Beside "Passed on" it says the opposite |
| 2a | Status after "Decline to answer", while the agent still waits | "Passed on to the agent's computer. The agent has not gone on yet." ホストに渡しました。エージェントはまだ動き出していません。 | "You declined to answer. That was passed on to the agent's computer. The agent has not gone on yet." 回答しないことをホストに伝えました。エージェントはまだ動き出していません。 | The last send of this page for this request, with the content of the card, was "Decline to answer" and it was passed on. Not after a reload or in another tab, not after a lost reply or a refusal, not for "Deny" of a permission, not on a question for later. Nothing is stored to bring it back | "Passed on" does not say what was sent |
| 2b | The same status once the agent does not wait, or it is not known, also without a connection | "Your answer was passed on to the agent's computer. It is not known whether it counted." 回答はホストに渡しました。反映されたかどうかは分かりません。 | "You declined to answer. That was passed on to the agent's computer. It is not known whether it counted." 回答しないことはホストに伝えました。反映されたかどうかは分かりません。 | As 2a | "Your answer" says that something was answered |
| 2c | Changed content under the same question request id | “You answered this request before its content changed. That answer may already have settled it.” 内容が変わる前に、この依頼へ回答済みです。その回答で確定したかもしれません。 | “You chose to decline before this request changed. It is not known whether that settled it.” 内容が変わる前に、この依頼には回答しないことを送りました。それで確定したかどうかは分かりません。 | The last decision on this page for this agent and request was “Decline to answer” for different content. Show it while sending, after it was passed on or if the reply was lost. A refusal clears it | The choice is known even when its effect is unknown |
| 3 | Beside the buttons of a question card | "Every question needs an answer." すべての質問に回答してください。 | One question: "To send, answer the question." with options 選択するか入力すると、回答できます。 without options 入力すると、回答できます。 Several: "To send, answer every question." すべての質問で選択または入力すると、回答できます。 | As today: while a question has no answer and the card can be answered | It reads as a condition and no longer as an error. It is not hidden: the [design principles](../guides/design.md) keep the reason an action is unavailable visible. Showing it only on a partly filled card would never show it on a card with one question. In Japanese 回答する reads as pressing the button この内容で回答, so the sentence names what to do |
| 4 | Link to the conversation on a card and in the dialog of a question for later | "Write to NAME instead" 代わりに NAME へメッセージを送信 | "Open conversation with NAME" NAME との会話を開く | As today: a request card has it in every state while that conversation is not open. A question for later that is over keeps "Conversation" 会話を開く | It says only what the link does. The link is there when something was sent, when nothing waits any more and when it is not known |
| 5 | Button that sends | "Send the answer" on a request card, "Send this answer" on a question for later, both この内容で回答 | "Send this answer" この内容で回答 on both | As today | One action, one name. The text fields keep their own names (row 9): they do not behave the same |
| 6 | Mark of a question for later and of a mark that an agent raised | "Asks for you" 対応依頼 | Kept | — | The operator chose these words on 2026-12-29. The two rows differ by their buttons ("Answer" or "Conversation" and "Done"), and the notification titles already say "question" and "asks for you" |
| 7 | Mark on both kinds of question | "Stopped" 停止中 | Kept | — | It says how urgent, not which card. The card says its kind itself: "The agent waits until you answer." or "A question of NAME" |
| 8 | Numbers in the bar and on the tile of a desk | "1 stopped" "2 waiting for you" 停止中 1 件、対応待ち 2 件; in a narrow bar "1 stopped" "2 waiting" 停止 1、待ち 2 | Kept | — | The two parts are those of [look](look.md#states). The heading of what waits, the page title and the notification give the total only, which is the second number. A longer second part would widen the bar on a phone |
| 9 | Text field of a request card | "In your own words" 自由に入力して回答, on every question, without a word about the choice | A question with options that takes one of them: "Or write your own answer" または自由に入力して回答, and below it "Choosing an option clears your words, and writing clears the choice." 選択肢を選ぶと入力は消え、入力すると選択は外れます。 A question that takes several: "Your own words, with or without a choice" 自由に入力 (選択と併用できます). Without options: as today | By the kind of the question. A screen reader gets the sentence with the field | The card does not say that only the last of the two is sent |

The field of a question for later stays "Comment" コメント: it goes with an
option or stands alone. It does not replace one.

**The bundled dashboard** has these cards too. It shows no line while a question
lacks an answer, lets a choice and free text clear each other without saying
so, and names its buttons "Answer" and "Cancel". Nothing here changes what
a button does or when anything is sent.

| Try | Expect | It must not |
|-----|--------|-------------|
| A request card with nothing sent, while the agent waits | The mark "Stopped" and the line of row 1 | — |
| Sending, then passed on | Neither | Keep the line beside "Passed on" |
| A lost reply, and a refusal, while the same content still waits | Both stay | Hide the line while the card can be sent |
| The connection lost, also after a lost reply; the agent does not wait any more; it is not known; the open card still shows the old content after a change under the same id | Neither | Keep the line beside "no longer waiting" |
| A permission with cut input: "Allow this once" is off and "Deny" can be pressed | Both stay | Hide them because one button is off |
| Decline a question, then look at it while the agent waits and after it went on | The words of 2a, then of 2b | Say "Your answer" |
| Decline, then open changed content for the same agent and request id in both languages. Check while sending, after passing it on and after a lost reply | Show 2c in all three cases. Keep the existing rules for sending another decision | Say “answered”, claim delivery or wait for a successful reply before showing 2c |
| Keep the original content while sending and after a lost reply. Separately, have the server refuse the decline with the original or changed content | Keep the usual sending and lost reply messages for the original content. On refusal, remove 2c if present and follow the usual refusal rules | Label an unconfirmed decline as passed on or retain 2c after refusal |
| A new request id, another agent, a normal answer followed by a change, a reload, another tab, “Deny” of a permission or a question for later | Keep the usual wording | Carry a decline to a different request or call an answer a decline |
| Cards with one question, with and without options, and with two: nothing, one, all filled; in Japanese too | The sentence of row 3 for the number of questions and, for one, for its options; gone when all are filled | Hide it on a card with one question |
| One choice with two options: choose then write, write then choose, then empty the field. Several choices: both. No options | The sentence of row 9 only with one choice; emptying the field leaves the choice; with several, both are sent | Say "or" where both are sent |
| The link on a request card that waits, is sending, was passed on, is over, is not known and is without a connection; on a question for later that waits, was asked back, is over and is gone from the list; with the conversation open | The words of row 4, "Conversation" on a question for later that is over, no link while open | Say that something waits, or use "instead" |
| Chrome at 1440 and 360 px, English and Japanese, light and dark, state changes every 0.5 s, a long name of an agent | Nothing overflows sideways, the words wrap, the focus stays | Move the focus or the place |

Estimate for implementation: about 25 to 35 net added lines in `src/`. The
sample page (`docs/site/answer-a-question.md`, of issue 23) changes in the
same diff, once it has landed: the line while the agent waits, the name of
the field for own words, the send button, what declining says, the link to
the conversation and the picture of a question for later.

## Not decided

- The limits on the number of options and the length of each field.
- Changing a non-waiting card to a waiting one
  ([card-lifecycle](../open-questions/card-lifecycle.md)).
- Changing an answer after it was sent.

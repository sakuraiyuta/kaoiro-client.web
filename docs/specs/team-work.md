---
title: Team work
description: What each agent of a desk works on, read from the first line of its status line and shown as rows with the same parts.
status: draft
last_updated: 2026-12-28
related_adrs: [5]
related_specs: [desk, look, places]
---

# Team work

The operator asked on 2026-12-28 to have where the work stands and who does what on the desk early. The
[state sheet](desk.md#the-state-sheet) needs a store in kaoiro
([issue 2092](https://github.com/sakuraiyuta/kaoiro/issues/2092)). Until then the client uses what agents write today:
kaoiro asks each of them to begin its status line with

`<token> | <target> | work: <director or none> | next: <next action>`

The client reads these parts and shows them in the same place for every agent. Nothing new is asked of agents,
and nothing is sent. What it is not: it belongs to the agent and not to the matter, and nobody has checked it.

## Reading the line

The first line is what comes before the first line break of the beginning (`head`) that the client has. It is read
only if it is whole: the head has a line break, or the text is not cut.

It has **the form** if, split at every " | ", it has exactly four parts, and

1. the first is one of the six tokens, alone or followed by ": " and a text that is not empty,
2. the second is not empty,
3. the third is "work: " and a text that is not empty,
4. the fourth is "next: " and a text that is not empty.

Small and capital letters count. White space around a part is dropped after the split. Any other line, also one
that is nearly right, is shown as today, in the words of the agent. On 2026-12-28, 16 of 35 lines on the server of
the operator had the form, 6 of 8 in the team of this client.

## What is shown

For an agent whose line has the form:

| Part | Shown as |
|------|----------|
| Token | A word from the table below, and the text after the colon if there is one that the word does not say |
| Target | In the words of the agent, with its links |
| Work | "For NAME". Left out for "none" |
| Next | "Next:" and the words of the agent. Left out for "none" |
| The rest of the text | At the lead: below, as Markdown. At the others: behind "Show all" |

| Token | English | Japanese |
|-------|---------|----------|
| IDLE | No assignment | 割り当てなし |
| WORKING | Working | 作業中 |
| COORDINATING | Directing the work of others | 取りまとめ中 |
| WAITING: reply, review, CI, operator, quota | Waiting for a reply, a review, CI, the operator, a limit to reset | 返信待ち、レビュー待ち、CI 待ち、operator の対応待ち、利用枠の回復待ち |
| WAITING, also with any other text | Waiting | 待機中 |
| BLOCKED | Cannot go on | 続行できない状態 |
| DONE | Result returned | 結果を返却済み |

- The word is a label of the [look](look.md#text), without a colour, an edge or a shape. It is what the agent says about
  its work. The marks with a colour are for what the client knows itself, and only these count as something that
  waits.
- Target, work and next can have links and code in Markdown; anything else in them, such as a heading or a picture,
  is shown as the characters that were written. Links follow the same rules as everywhere else.
- The time of the line stays, as today.
- "Show all" is there if the text has more than the first line. If the client has the whole text, it opens at once;
  if not, it is asked for, as today. A new version of the line closes it.
- For the lead, the parts are in the paper "What NAME reports", and the rest of the text below them. If the text is
  cut, the rest is shown as far as it came, as today.

## The paper with the others

It keeps its place, its heading, the agents in it and their order. Its note is new: "Written by the agents
themselves and not checked. After a move, it can be about the desk before." The lead's paper has the same note.

In a wide window a row has two columns: the name with the time, and the rest. In a narrow one they are below each
other. A row takes the height that its text needs; nothing in it is cut, and a long word breaks.

A line that has not arrived, a list that came incomplete and an agent that wrote nothing are told apart, as today.

## New words

Besides the table of the tokens:

| English | Japanese |
|---------|----------|
| For NAME | 依頼元: NAME |
| Next: | 次: |
| Written by the agents themselves and not checked. After a move, it can be about the desk before. | エージェント自身が書いた内容で、確認はされていません。机を移った直後は、前の机での作業のことがあります。 |

## Checked

- Each line of the two tables. Each rule of the form, once broken alone: three parts, five parts, a small letter, an
  unknown token, a token followed by a colon without a text, an empty target, "work" and "next" exchanged. Each of
  these shows the words of the agent, all of them.
- A head that is cut inside the first line, and one that is cut after it.
- A target with a link, with code, with a picture, with HTML and with a link of a kind that is not allowed.
- A new version while the whole text is open or is being asked for.
- An agent that says it waits for the operator does not change the number of what waits.
- Long words, 360 and 1440 pixels, English and Japanese, light and dark: nothing overlaps, and the page does not
  scroll sideways.

## Not included

- The first line on the list of desks, an order by state, rows that are put together because they have the same
  target, steps of a plan, and a mark for what is new since the last look.
- Any rule for agents that goes beyond what kaoiro asks of them.

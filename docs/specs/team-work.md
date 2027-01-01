---
title: Team work
description: What each agent of a desk works on, read from the first line of its status line and shown as rows with the same parts.
status: accepted
last_updated: 2027-01-01
related_adrs: [5]
related_specs: [desk, look, places]
---

# Team work

The operator asked on 2026-12-28 to have where the work stands and who does what on the desk early. The [state
sheet](desk.md#the-state-sheet) needs a store in kaoiro ([issue
2092](https://github.com/sakuraiyuta/kaoiro/issues/2092)). This is separate from it and uses what agents write today;
it stays beside the [reports](desk-sheet.md) that the store brought. kaoiro asks each of them to begin its status
line with

`<token> | <target> | work: <director or none> | next: <next action>`

The client reads these parts and shows them in the same place for every agent. Nothing new is asked of agents, and
nothing new is asked of the server. What it is not: it belongs to the agent and not to the matter, and nobody has
checked it.

## Reading the line

The first line is what comes before the first LF of the beginning (`head`) that the client has. It is read only if it
is whole: the head has an LF, or the text is not cut.

It has **the form** if, split at every " | ", it has exactly four parts, and

1. the first is one of the six tokens, alone or followed by ": " and a text that is not empty,
2. the second is not empty,
3. the third is "work: " and a text that is not empty,
4. the fourth is "next: " and a text that is not empty.

Small and capital letters count. White space around a part is dropped after the split, and a part of white space alone
is empty. The split does not know code or links, so a " | " inside them gives a fifth part. White space that the whole
keeps but the parts have dropped, as two spaces before a " | " or a space at the end of the line, makes a difference,
and such a line stays as today.

**The parts are used only if nothing is torn.** The client reads Markdown with the one reader it has for every text of
an agent. It reads the text as a whole, as today, and it reads the parts and the rest one by one. If the parts, put
together again with " | " between them as one paragraph, and the rest after it give the same as the whole, the parts are
used. If not, or if the reader gives up on one of them, the line has no form. "The same" is said of what the reader
returns when it is done, with the refused links taken out and the names of the hosts put in: the same elements, texts
and addresses in the same order. Pieces of text with nothing between them are one text. "work: " and "next: " are still
in it. So a link whose address stands below, an emphasis over two parts, and a next line that makes a table or a
heading of the first need no rule of their own.

**If the text is cut**, the same is asked of the first line alone, because the client does not have the rest. What
stands behind the cut can change how the first line reads. So the parts have **no links then**: of a link they show its
words, as text. Links are there after "Read all of it", which reads the whole. That a code or an emphasis can still read
otherwise in the whole is accepted.

**A line without the form is shown as today**, in the words of the agent, all of it. So is one that is nearly right.

## What is shown

For an agent whose line has the form:

| Part | Shown as |
|------|----------|
| Token | A word from the table below, and the text after the colon if there is one that the word does not say |
| Target | In the words of the agent |
| Work | "For NAME". Left out for "none" |
| Next | "Next:" and the words of the agent. Left out for "none" |
| The rest of the text | Below the parts, for the lead and for the others |

| Token | English | Japanese |
|-------|---------|----------|
| IDLE | No assignment | 割り当てなし |
| WORKING | Working | 作業中 |
| COORDINATING | Directing the work of others | 取りまとめ中 |
| WAITING: reply, review, CI, operator, quota | Waiting for a reply, a review, CI, the operator, a limit to reset | 返信待ち、レビュー待ち、CI 待ち、operator の対応待ち、利用枠の回復待ち |
| WAITING, also with any other text | Waiting | 待機中 |
| BLOCKED | Cannot go on | 続行できない状態 |
| DONE | Result returned | 結果を返却済み |

- The word is a label of the [look](look.md#text), without a colour, an edge or a shape. It is what the agent says
  about its work. The marks with a colour are for what the client knows itself. What an agent says here changes no row,
  no order and no number of what waits.
- The words of a part are what the reader made of it, without "work: " or "next: " in front, which are cut off after
  the reading. In a text that is not cut, links lead where they lead today, and the same addresses are refused
  ([connection](connection.md)).
- The time of the line stays, as today. After it is [History](status-line-history.md#where).
- **The rest** is Markdown if the client has the whole text. If the text is cut, what came of the rest is plain text,
  because it can end inside a link, and "Read all of it" is there for the lead and for the others, also when nothing of the
  rest came. Open the fold first if the line is behind one.
- **"Read all of it"** asks as today and puts the whole text, first line and all, as Markdown in the place of the parts and
  the rest. It takes only the version that is shown: the same agent, time and number. If the answer has no such
  version, or none comes, the parts stay, and the page says that the text could not be read; it can be asked for again.
  A newer line, or that the line was cleared, ends the open text, and an answer that comes later changes nothing.

The view of one agent reads a line the same way, see [its section there](dashboard-gaps.md#1-the-status-line-in-the-agent-view).

## The lead's status line

While [the lead's report](desk-sheet.md#the-lead) is on the desk, press
"Status line of NAME" to read or hide the line. Closing removes the text
from the page. After reopening, ask again to read a cut line in full.
Without the report, the heading is plain and the line is always there,
even with a panel. The [fold](places.md#folds) is independent of the
other agents and keeps its state across changes to the line or report.

## The paper with the others

Each visit to a desk starts with this paper closed, for everyone at every width.
Only a reload that [opens the folds again](places.md#after-a-reload) shows it open,
if it was open before.
Only its heading is there. Press the button in the heading to show or hide the
all rows, including reports, panels and rows without seats. The [explanation mark](standing-explanations.md#inventory)
appears to the right of the fold button while it is open. Closing
removes them from the page. After reopening, ask again to read a cut line in full.

The [fold](places.md#folds) keeps its state across updates, reconnections
and changes of width. It has no effect on the lead or on what waits.
The explanation says who wrote the lines and warns that a line can refer to a
previous desk. The lead's paper has the same note once, even with a
[report](desk-sheet.md#the-lead).

In a window of more than 640 pixels a row has two columns: the name with the time, and the rest. In a narrow one they
are below each other. A row takes the height that its text needs; nothing in it is cut, and a long word breaks.

As today, three cases are told apart: the list has not arrived; the list is incomplete and has no line of this agent;
there is no line now, because it was cleared or a complete list has none.

## New words

Besides the table of the tokens:

| English | Japanese |
|---------|----------|
| For NAME | 依頼元: NAME |
| Next: | 次: |
| Written by the agents themselves and not checked. After a move, it can be about the desk before. | エージェント自身が書いた内容で、確認はされていません。机を移った直後は、前の机での作業のことがあります。 |

## Checked

- Each line of the two tables. Each rule of the form, once broken alone: three parts, five parts, also by a " | " in
  code, a small letter, an unknown token, a token with a colon and no text, an empty target, work and next, and "work"
  and "next" exchanged. Each shows the words of the agent as today, all of them.
- Nothing is torn: with the reader of the client itself, a text that has the form gives the same in parts as whole. Not
  in parts, but as today: a next line that makes a table or a heading of both or is only more text, also with a no-break
  space alone between them; two spaces before a " | ", and a space at the end of the line; an emphasis, code and a link
  over two parts, and an emphasis into a later line; a link
  whose address stands below. In parts: a first line alone, one with a paragraph and one with a list below, a link and
  code inside a part, "next: # x" with "# x" as words. A whole text in parts has no "Read all of it".
- A cut text with a link in its first line, with an address in brackets that is given another address behind the cut,
  and with a code that is opened in the first line and closed behind the cut: in parts, without a link, and the words
  of the link are there as text; "Read all of it" has the link, the other address and the code.
- A part that the reader gives up on: shown as today.
- A text cut inside the first line, directly before and directly after its LF, inside an address
  of the rest, and one of which nothing came. The cut address is no link. The whole text can be read for the lead and
  an other one.
- A link in a part to an address that is allowed, one that is refused, and one to this client itself.
- "Read all of it": the version that is shown; an answer with only other versions, also one with the same time and another
  number; a failure and a second try; a newer line and a cleared line while it is open and while it is asked for.
- The three cases without a line.
- An agent that says it waits for the operator changes no row, order or number of what waits.
- Long words, 360, 640, 641 and 1440 pixels, with and without something that waits, English and Japanese, light and
  dark: nothing overlaps, and the page does not scroll sideways.

## Not included

- The first line on the list of desks, an order by state, rows that are put together because they have the same target,
  steps of a plan, and a mark for what is new since the last look.
- Any rule for agents that goes beyond what kaoiro asks of them.

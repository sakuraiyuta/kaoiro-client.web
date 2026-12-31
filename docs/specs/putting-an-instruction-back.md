---
title: Putting an instruction back after a failed turn
description: The button at a turn that ended with an error, which puts the last instruction into the message field again.
status: accepted
last_updated: 2027-01-01
related_specs: [first-release, attachments, moving-around]
---

# Putting an instruction back after a failed turn

When a turn ended with an error, the operator can put the text of the last instruction before it
into the message field, and send it from there after a look at it.

**It sends nothing.** The transcript does not tell for certain which instruction a turn had: one
that still waits is written down as well. In the field the person sees the text before it goes.

## The button

- It stands at every entry "The turn ended with an error" in a conversation, while the message field
  is there. A viewer has neither.
- Its text is that of the nearest instruction (`log` with `kind: "user"`) before the error, among
  **all** entries of the transcript, also those that the filters hide.
- There is no button if no instruction is kept before the error, or if the nearest one has no text or
  is marked `truncated`. An older one is not taken instead, and nothing is said about it.
- It can be pressed only while the field is **empty**. Blanks and line breaks alone are a draft too, and
  a draft is never replaced or added to. Otherwise it is disabled, and the text below it says so first. This
  is the rule of ["Put back"](attachments.md) for a message whose files were refused.

A press puts the text into the field as it was, as if the person had typed it, and moves the focus
there with the caret at the end. Files that are chosen in the field stay. The files of the first
attempt do not come back: the text below the button says so, always and in sight, because the log
does not tell whether there were any. It works without a connection, because it asks nothing of the
server. From then on the text is an ordinary draft.

## Words

| Use | English | Japanese |
|-----|---------|----------|
| Button | Put the last instruction back in the field | 直前の指示を入力欄に戻す |
| Below it | Files do not come back. | ファイルは戻りません。 |
| Before that, while it is disabled | The field is not empty. | 入力欄に書きかけがあります。 |

All the text below is tied to the button with `aria-describedby`. The button is Plain and at least 40
pixels high. At 360 pixels its label can wrap.

## Differences from the bundled dashboard

The dashboard (kaoiro `1027267c`, `findRetryContext` in `protocol.ts`) sends the instruction at once,
and shows a number instead of the button if the agent wrote to other agents in that turn. Here the
text goes into the field, because it can be another instruction than the one that failed.

## Checked

| Area | Cases | Negative control |
|------|-------|------------------|
| Which text | Directly before; with tools, replies, messages and an earlier result between; two before; none; the nearest one empty or cut and an older whole one. An instruction, 60 replies and then the error, so that the instruction is kept but not drawn. An earlier instruction that arrives after the error, a nearer one in a replay after a reset, and entries that arrive in the reverse order | Look only at the entries that are drawn; take the older one when the nearest is cut; keep the order of arrival |
| Press | The field empty; with two blanks, with a line break and with a draft, where the button is disabled and the field stays as it is; and while a draft is being sent; with chosen files, which stay; without a connection. The text is equal to the letter, with its line breaks. No request in any case. Both sentences below the button while it is disabled | Drop the chosen files; leave out the sentence about files after the press; replace a draft; test the field after `trim()`; send |
| Who | A viewer; the role lost and regained; an agent without a message field; a second agent keeps its draft | Show the button without the field |
| Focus and layout | Focus and caret after the press; 360 and 1440 pixels, both languages | Leave the focus on the button |

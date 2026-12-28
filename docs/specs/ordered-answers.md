---
title: Ordered answers and the matter of a question
description: How to rank all options and read the matter recorded at asking.
status: draft
last_updated: 2026-12-29
related_adrs: [3, 4]
related_specs: [later-questions, desk, connection, phone-layout]
---

# Ordered answers and the matter of a question

For [questions for later](later-questions.md), let operators and admins
answer with an order and read the matter attached by the server.
Reuse the list, dialog and drafts. No new store, event, drag gesture,
matter history or change to a question holding a tool call open.

Follow the [server contract](https://github.com/sakuraiyuta/kaoiro/blob/4973aeed68d8a81d2652394690b23d2cdcd406c6/docs/reference/inter-agent/operator-questions.md#clients).
Reload older pages. They can mistake an order for a single choice and
show only the comment of an ordered answer.

## Changes to questions for later

| Existing part | Change |
|---------------|--------|
| Join and list | Read two optional fields independently. No new join declaration |
| Waiting, asked back and over | Show the recorded matter on each entry and in the dialog |
| Options and answer | For an order use checkboxes and show the saved ranking |
| Draft and sending | Keep a ranking, clear it on revision and acknowledge support on each ordered question |
| Questions that are over | Keep showing every retained row as the server limit grows |

Keep placement by the agent's current room, counts, notifications, asking
back, delivery, holds and reconnects. A viewer sees none of this.
Without `operator_questions: "v1"` there is no question UI. With it alone
ordinary answers work as before. The additional join reply capability
`operator_question_exchanges: "v1"` covers asking back and ordered
answers. Decide the kind from the row. A server with this capability
can send ordinary questions too. If an order question arrives without
exchange support, keep the inputs editable but disable Send, even for a comment alone.
Say "This kaoiro server does not take an order as an answer yet."
(この kaoiro のサーバーは、順番での回答にまだ対応していません。)
As usual, omit Ask back without that capability.

## Put all options in order

Only `content.order: true` requests an order. The server supplies two
to six options. The client does not enforce those bounds.
Show "Put all options in order" (全部の選択肢に順番を付ける).
Keep the list in place with each label and description. Replace the
radios and No option with initially empty checkboxes.

- Tick to append, untick to remove and close the gap. Show the position
  by each checked item. Tick 3, 1, 2, untick 1 and tick it again to get
  3, 2, 1. Start over (最初から) clears only the order. Disable it when
  empty. Neither operation submits the form.
- Tab between controls, Space to toggle, keyboard activation on buttons.
  Give each checkbox its label, original number, description and rank
  or unplaced state. Keep focus on the item. Announce the change and
  count ("2 of 3 placed") in a status region. After Start over focus
  the first checkbox. At 360 CSS pixels wrap text in one column with
  touch targets at least 40 pixels high.
- Explain that a comment alone is possible with **nothing checked**.
  For a partial order say how many remain. Both the button and the
  send path enforce this table and the existing
  [conditions for sending](later-questions.md#sending).

| Checked | Comment | Answer |
|---------|---------|--------|
| None | Blank | Disabled |
| None | Nonblank | Comment alone |
| Some but not all | Either | Disabled |
| All | Either | Complete order and any nonblank comment |

A complete order contains every original option number from 1 to the
number of options exactly once, integers only, first to last. As in the
bundled dashboard, omit a comment empty after trimming whitespace.
The [server's blank text rule](https://github.com/sakuraiyuta/kaoiro/blob/4973aeed68d8a81d2652394690b23d2cdcd406c6/docs/reference/inter-agent/operator-questions.md#invisible-text)
also rejects invisible-only text that can pass the button check.
Keep the draft on refusal. Send nonblank text intact.

## Draft and request

Keep ordered numbers in the draft by question ID and revision.
An order alone counts as writing for the rewrite warning.
Keep even a partial order through
closing, asking back, refusals, temporary loss and a reconnect at the
same revision, subject to the [usual lifetime](later-questions.md#what-was-written).
On any different revision, including a snapshot, clear both the single
choice and the order, retain the two texts and show the rewrite warning
for a draft with input. This includes a change of kind. Never apply old
numbers to new labels.

For `answer_operator_question` use `version: "0"`, `question_id`,
`revision` and the existing `knows_revisions` rule. For an order question
add `knows_order: true` **even for a comment alone**, never `option`.
Include `order` only for a complete ranking, `question_comment` only for
nonblank text. Omit both `order` and `knows_order` for ordinary answers
and asking back. Never send `matter`. No retry or downgrade to one choice.

Check exchange support again before sending any order question answer.
Lock the order and Start over with the other fields.
Success clears the sent order and comment. Asking back clears neither.
Treat `order_unsupported` and `invalid_answer` as "Not taken": unlock,
keep the draft and say respectively that the server refused ordered
answers or that the answer was invalid and should be checked. A stale
revision or competing answer still waits for the list to catch up.

## Reading the answer

Use the pushed row. Show `answer.order` as a numbered list of labels
in saved order, then any comment. A comment alone has no list.
Before "What you wrote", show "Order not recorded" (確定しなかった順番)
only for a question no longer open with a nonempty draft order of the
same revision that differs from the saved order (or none). Include
partial drafts. In both lists add the original option number and
description for repeated labels (exact match). Use the usual untrusted
Markdown reader.

Read null as absent for both `content.order` and `answer.order`.
Only these cases add to the existing malformed row and change rules:

- A non-null `content.order` is not true, or it is true without at
  least one option.
- A non-null `answer.order` is on an ordinary question or is not a
  complete permutation.

For an ordered question ignore any answer option. Show what is present
even if neither an order nor a comment was recorded.

## Matter at the time of asking

Read `matter` from the question even without a current list of matters.
Show it as plain text just below the decision in each entry and the
dialog, the size of the room and time line.

| On the question | Shown |
|-----------------|-------|
| Absent | No line. There may have been no matter or the question may predate this field |
| Null | Matter unknown (案件は分かりませんでした) |
| ID and title | Matter at asking (質問時の案件) and that title |
| ID and null or empty title | Same heading and the ID |

Ignore extra keys. Show Matter unknown for non-objects or an absent,
empty or non-string `id`. Use a valid ID for any unusable title.
Keep the question in all cases. Never infer a link by
room, time or title. The server reads room and matter separately.
A move or close can race that read. Keep the recorded value through
moves, renames, rewrites, answers and room deletion. Closing the matter
leaves its questions open.

## Not included

No question list on open or closed matters. The server retains only
a limited history across all matters. No link to a report or course step.

## Checked

Estimate for implementation, reusing the existing question form and
request handling: parsing and types +45/-5, draft and request +45/-10,
dialog and entries +100/-20, English and Japanese +30/-0. About 400
additional lines of tests.

- Stand-in server: each table row, both join capabilities together and
  separately, viewer, unavailable list, malformed rows, removal, two
  drafts, partial order with a comment, invisible text, exact outgoing
  fields for both kinds, asking back, both refusals, timeout and no
  replay. Rewrite in both directions with the dialog closed, open or
  reconnecting. Cross the final push and reply in both orders.
- Check both null orders, zero, one and seven options, empty answer
  text without an order and a stray option. Check missing, null and
  malformed matters, empty title and extra keys in waiting, asked back,
  over and dialog views.
- Real server and bundled dashboard: answer from each client and read
  from the other, including revision 2, a comment alone, competing
  answers, a renamed and closed matter and a moved agent. Check plain
  answers on `v2026.12.28.1` and a snapshot with over 50 finished rows
  on the new server.
- Browser: [design checks](../guides/design.md#before-a-change-of-the-page-lands),
  keyboard only and screen reader at 360 pixels. Two and six options,
  long text, duplicate labels, reset, partial and complete losing
  drafts, identical orders and a withdrawal. Check rank and count
  announcements, wrapping, focus and reachability of Send.
- Negative controls: accept a repeated number, omit `knows_order` on
  comment alone, keep ranks on rewrite and substitute the current
  matter title separately. Each must break a check above.

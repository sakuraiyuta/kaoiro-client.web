---
title: Review card
description: How the operator sends comments on a document's paragraphs as one answer.
status: draft
last_updated: 2026-12-30
related_specs: [later-questions, conversation-cards, desk]
---

# Review card

An operator can read the exact version of a document that an agent asked
them to review, comment on its paragraphs and return the comments together.

Each card holds an agent-requested review of one plain-text document.
This uses the [questions for later](later-questions.md) queue and
delivery. Outside this draft are diffs, Markdown or file rendering in the
document, selections within a paragraph, discussion threads, asking back,
[unsolicited comments](desk.md#pointing), and quoting conversation text in a
reply. The card uses client controls and needs no new A2UI component.

## Ask and read

The agent leaves a review without holding a tool call open. It gives the
usual question context and an ordered array of paragraphs. The server saves
this snapshot and returns the question ID and revision. The same wait marks,
ordering, desk and conversation entry points, and delivery states apply as
for questions for later. The entry opens the review dialog with “Review
document” (「文書をレビュー」). It identifies the agent, the request and the
revision above the document. Each paragraph is numbered in document order
from 1 and shown as plain text, preserving its line breaks. The paragraph's
position is defined by the array, even when several paragraphs have identical
text. Its address is the question ID, revision and paragraph number.

## Draft and send

Next to each paragraph, “Comment on paragraph N” (「段落 N にコメント」)
opens or focuses one editable note. The operator can edit or remove each
note, then check the revision and number of notes before confirming “Send
review” (「レビューを送信」). Notes appear in paragraph order. A review with
zero notes uses an explicit “Send review without comments”
(「コメントなしでレビューを送信」) confirmation. This records completion of
the review and grants no permission or approval. Enter in a note edits text.

A draft is local to the open page and keyed by question ID and revision. It
stays when closing the dialog or losing the connection. The operator can
edit while offline. Sending requires a live, authorized connection with the
review capability and a known open row for that exact revision. Logout,
loss of the capability or refusal for lack of role clears the review and
draft as for [questions for later](later-questions.md#what-was-written).

The card submits the entire batch once, with its question ID and revision.
The server validates every note and saves one answer or refuses the batch.
The first valid answer wins. The same [sending rules](later-questions.md#sending)
apply to locking the draft, reconciling against the ordered list after an
unknown outcome and manual retry. No automatic resend. A refusal keeps the
draft except on loss of access. If the row is final, unsent or unconfirmed
text can be copied while its draft is retained by the page. The card only
shows the answer saved by the server as sent. The agent gets the revision
and the whole batch as one input, with the same read-by-ID recovery and
receipt semantics as other questions.

## A new revision

The requesting agent can replace the entire document on the open card by
naming its current revision. This increments the revision under the same
question ID. The old revision is no longer answerable, including from a
client that has missed the change. If an answer wins the race, it completes
the old revision and the replacement is refused. A review of a document
edited after an answer needs a new request.

If a newer revision arrives while the operator is reading or writing, the
dialog keeps that view and marks it “Revision N has been replaced”
(「第 N 版は差し替えられました」). Sending from it is disabled. The operator
can read and copy any old notes and choose “Open new revision”
(「新版を開く」). It opens with an empty draft if it is still open, or shows
the recorded outcome if it has ended. Keep old notes associated with
their original revision, available to copy while the page retains the
question and drafts. A reload ends local drafts. A reconnect snapshot follows
the same rules as a live change. No note is copied or reattached by the
client, even if the text or paragraph number matches.

## Limits and compatibility

Ordinary questions currently allow 15,000 UTF-8 JSON bytes for
[content][content-limit], 5,000 for [one comment][answer] and 24,000 for a
[stored row without exchanges][limits]. In a sample split on blank lines
and encoded as UTF-8 JSON arrays of paragraphs, 48 of 58 English client
documents and 10 of 21 Japanese AI settings documents fit within 15,000
bytes. These counts cover the paragraph array alone.

Server design sets review-specific limits for content, the notes batch
and the final stored row using representative document and note sizes.
Reviews share the active and retained question counts. Count JSON overhead
and check storage and delivery at the chosen limits, including retained
rows. There is at most one nonblank note per paragraph. The server
refuses oversized input in full. The card explains the limit and keeps
oversized notes editable.

- Split an over-limit document by section and have the agent request each
  section as a separate review.
- Raise the review-specific limit so the document can be submitted as one
  review, after checking the larger storage and delivery budget.

Recommend splitting exceptional documents by section. Keeping the limit
sized for typical documents reduces the storage and delivery budget.

| Combination | Behaviour |
|-------------|-----------|
| Review-capable client and server | The client opts in to the new review capability. It shows and sends reviews only with the server's echo. Ordinary later questions continue as before. |
| Old server | Without the echo, the client has no review card. A capable wrapper reports that a review is unavailable and sends no ordinary question in its place. |
| Old client with a capable server | It gets no review rows, including in the completed list. If it tries to answer or ask back using a review ID, the server refuses even on revision 1. |
| Old wrapper with a capable server | It cannot create or claim a review. Kept reviews remain recoverable for a capable wrapper of the same agent. Ordinary questions keep their existing path. |

The server must supply typed review rows, match revisions, and keep the
batch through delivery and recovery. The baseline has only option, order
and [a single comment][answer]. Its rewrite is [a reply to an operator
counter-question][revise]. The [wrapper input][wrapper] carries the comment
without a paragraph position. The [channel contract][channels] describes
the existing paths this draft extends.

[limits]: https://github.com/sakuraiyuta/kaoiro/blob/5c677d63fef24fce0fc9de2b544cae7448d958f1/server/lib/kaoiro_server/question_rules.ex#L14-L46
[content-limit]: https://github.com/sakuraiyuta/kaoiro/blob/5c677d63fef24fce0fc9de2b544cae7448d958f1/server/lib/kaoiro_server/question_rules.ex#L290-L313
[answer]: https://github.com/sakuraiyuta/kaoiro/blob/5c677d63fef24fce0fc9de2b544cae7448d958f1/server/lib/kaoiro_server/question_rules.ex#L341-L368
[revise]: https://github.com/sakuraiyuta/kaoiro/blob/5c677d63fef24fce0fc9de2b544cae7448d958f1/server/lib/kaoiro_server/question_rules.ex#L143-L169
[wrapper]: https://github.com/sakuraiyuta/kaoiro/blob/5c677d63fef24fce0fc9de2b544cae7448d958f1/wrapper/agent-common/src/operator_questions.ts#L249-L273
[channels]: https://github.com/sakuraiyuta/kaoiro/blob/5c677d63fef24fce0fc9de2b544cae7448d958f1/docs/reference/protocol/channels.md#L30-L37

## Acceptance checks

| Try | Expect |
|-----|--------|
| Open a review from the wait list or conversation, comment on two identical paragraphs, edit and remove a note, then send | The same card opens. One answer carries the correct ID, revision and remaining paragraph numbers. Nothing is delivered before sending. |
| Confirm a review without comments | A deliberate submission delivers one empty batch. An untouched or merely closed draft sends nothing. |
| Replace while the dialog is open, then repeat with a reconnect and with an old send already in flight | The old draft is copyable and the new one empty. Replacement first makes the old send stale. Answer first finalizes only what was shown. |
| Send from two tabs, lose a reply, or disconnect the requesting agent | One batch is saved. The other draft survives refusal. The client reconciles without resending and the agent can read the saved batch after returning. |
| Send JSON at the byte limit and one byte over, including multibyte text and escaping; send a duplicate or out-of-range paragraph number | Valid content within all limits survives intact. Invalid input changes no row and queues no delivery. |
| Try ordinary answer and ask-back requests against a review, including revision 1, and send a review answer to an ordinary question | All are refused. The rows remain open and both valid answer paths still work. |
| Join as a viewer, demote an operator before a send, or reconnect without the capability | No review text or mutation for the viewer. Access loss removes the local review and stops sends. Existing ordinary questions remain available to authorized clients. |
| Read and type in Chrome at 1440, 1280, 390 and 360 px, in both languages and themes, with agent state updates every 0.5 s | Keyboard focus and reading position stay put during unrelated updates. The document and notes fit without page-wide horizontal scrolling. Markup in a paragraph is shown literally. |

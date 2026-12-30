---
title: Review card
description: How the operator sends comments on a document's paragraphs as one answer.
status: draft
last_updated: 2026-12-30
related_specs: [later-questions, conversation-cards, desk]
---

# Review card

An operator can read the exact document that an agent asked
them to review, comment on its paragraphs and return the comments together.

Each card holds an agent-requested review of one plain-text document.
This uses the [questions for later](later-questions.md) queue and
delivery. Outside this draft are diffs, Markdown or file rendering in the
document, selections within a paragraph, discussion threads, asking back,
[unsolicited comments](desk.md#pointing), and quoting conversation text in a
reply. The card uses client controls and needs no new A2UI component.

## Ask and read

The agent names the document, says what to review and provides its
paragraphs in order. The request states whether the agent has stopped for
the review, using the existing `waiting` flag. It says what has stopped
or what can go on meanwhile and can include a deadline. The agent leaves this
request without holding a tool call open. The server saves the document
with the request and returns the request ID. Changes to the document need
a new request with a new ID. The agent withdraws the earlier request if
it is still open.

Use the wait marks, ordering and delivery states of questions for later.
“Review document” (「文書をレビュー」) opens the same dialog from a wait list
or the agent's conversation. The dialog identifies the agent and request
above the document. Show paragraphs as plain text in document order,
numbered from 1, with their line breaks intact. A paragraph's address is
the request ID and paragraph number, even when another paragraph has the
same text.

## Draft and send

“Comment on paragraph N” (「段落 N にコメント」) opens or focuses one
editable note next to the paragraph, or below it on narrow screens. The
operator can edit or remove notes and check their count before confirming
“Send review” (「レビューを送信」). Notes appear in paragraph order.
Empty or whitespace-only notes count as absent and are omitted. A review with
zero notes uses an explicit “Send review without comments”
(「コメントなしでレビューを送信」) confirmation. This records completion of
the review and grants no permission or approval. Enter in a note edits text.

A draft is local to the open page and keyed by request ID. It stays when
closing the dialog or losing the connection. The operator can edit while
offline. Near the editor, say “Reloading this page clears unsent notes.”
(「ページを再読み込みすると、未送信のコメントが消えます。」) Sending
requires a live, authorized connection with the
review capability and a known open request with that ID. Logout, loss of
the capability or refusal for lack of role clears the review and draft as
for [questions for later](later-questions.md#what-was-written).

The card submits the entire batch once, with its request ID.
The server validates every note and saves one answer or refuses the batch.
The first valid answer wins. The same [sending rules](later-questions.md#sending)
apply to locking the draft, reconciling with the question list after an
unknown outcome and manual retry. No automatic resend. A refusal keeps the
draft except on loss of access. The agent gets the request ID and whole
batch as one input, with the same read-by-ID recovery and receipt semantics
as other questions.

A finished review opens read-only, with its original document, its outcome
and any saved notes alongside their paragraphs. If the request ends after
an answer elsewhere, a withdrawal or a close, unsent notes remain copyable
under “What you wrote” while the page retains the request and draft.
A new request starts with an empty draft even if paragraph text or
numbering matches.

## Limits and compatibility

Ordinary questions currently allow 15,000 UTF-8 JSON bytes for
[content][content-limit], 5,000 for [one comment][answer] and 24,000 for a
[stored row without exchanges][limits]. In a local sample, about half of
the Japanese documents exceeded 15,000 bytes as UTF-8 JSON paragraph
arrays alone. The sample was split on blank lines.

Server design sets review-specific limits for content, the notes batch
and the final stored row using representative document and note sizes.
Reviews share the active and retained question counts. Count JSON overhead
and check storage and delivery at the chosen limits, including retained
rows. There is at most one nonblank note per paragraph. The server
refuses oversized input in full. The card explains the limit and keeps
oversized notes editable.

- **Recommended.** Raise the review limit to fit typical documents and
  split only the documents still over the limit. This keeps related
  paragraphs together for most reviews. Check the larger storage and
  delivery budget in the server design.
- Keep the ordinary question budgets and split longer documents by section,
  with a separate request for each section.

| Combination | Behaviour |
|-------------|-----------|
| Review-capable client and server | The client opts in to the new review capability. It shows and sends reviews only with the server's echo. Ordinary later questions continue as before. |
| Old server | Without the echo, the client has no review card. A capable wrapper reports that a review is unavailable and sends no ordinary question in its place. |
| Old client with a capable server | The server signals that an agent has stopped for a review using a notice the client already displays. It sends no review rows, including in the completed list, and refuses ordinary answer and ask-back requests that name a review ID. |
| Old wrapper with a capable server | It cannot create or claim a review. Kept reviews remain recoverable for a capable wrapper of the same agent. Ordinary questions keep their existing path. |

The current server rejects the entire question store if its file contains
even one review row it cannot decode. Ordinary questions become unavailable
and the file remains in place. The server design will define downgrade
handling. [File validation][file] and [store recovery][recovery].

The server must supply typed review rows and keep the batch through
delivery and recovery. Ordinary answers support an option, an order or
[a single comment][answer]. The [wrapper input][wrapper] carries that
comment without a paragraph position. The [question channel contract][channels]
describes the paths this draft extends.

[limits]: https://github.com/sakuraiyuta/kaoiro/blob/5c677d63fef24fce0fc9de2b544cae7448d958f1/server/lib/kaoiro_server/question_rules.ex#L14-L46
[content-limit]: https://github.com/sakuraiyuta/kaoiro/blob/5c677d63fef24fce0fc9de2b544cae7448d958f1/server/lib/kaoiro_server/question_rules.ex#L290-L313
[answer]: https://github.com/sakuraiyuta/kaoiro/blob/5c677d63fef24fce0fc9de2b544cae7448d958f1/server/lib/kaoiro_server/question_rules.ex#L341-L368
[file]: https://github.com/sakuraiyuta/kaoiro/blob/5c677d63fef24fce0fc9de2b544cae7448d958f1/server/lib/kaoiro_server/question_file.ex#L20-L60
[recovery]: https://github.com/sakuraiyuta/kaoiro/blob/5c677d63fef24fce0fc9de2b544cae7448d958f1/server/lib/kaoiro_server/operator_questions.ex#L128-L173
[wrapper]: https://github.com/sakuraiyuta/kaoiro/blob/5c677d63fef24fce0fc9de2b544cae7448d958f1/wrapper/agent-common/src/operator_questions.ts#L249-L273
[channels]: https://github.com/sakuraiyuta/kaoiro/blob/5c677d63fef24fce0fc9de2b544cae7448d958f1/docs/reference/protocol/channels.md#L36-L37

## Acceptance checks

| Try | Expect |
|-----|--------|
| Open a review from the wait list or conversation. Add notes to two identical paragraphs, clear the note on a third and leave a whitespace-only note on a fourth | The same card opens. Only the two nonblank notes are counted and sent, under their distinct paragraph numbers and the correct request ID. |
| Confirm a review without comments | A deliberate submission delivers one empty batch marked as no approval. An untouched or merely closed draft sends nothing. |
| Withdraw a review with an unsent draft, then ask again with the edited document | The original document is read-only and its notes are copyable. The new request has a different ID and an empty draft. The server refuses a send to the withdrawn request. |
| Reopen an answered review or reload with an unsent draft | The answered review shows its original document, saved notes and outcome. Reload clears the unsent draft as the card explains. |
| Draft notes in two tabs and send the review from one | Both tabs show the saved answer. The other tab stops offering Send and keeps its unsent notes copyable under “What you wrote”. |
| Lose a send reply or disconnect the requesting agent | The client reconciles without resending. The agent can read the saved batch after returning. |
| Send JSON at the byte limit and one byte over, including multibyte text and escaping; send a duplicate or out-of-range paragraph number | Valid content within all limits survives intact. Invalid input changes no row and queues no delivery. |
| Try ordinary answer and ask-back requests against a review, and send a review answer to an ordinary question | All are refused. The rows remain open and both valid answer paths still work. |
| Join as a viewer, demote an operator before a send, or reconnect without the capability | No review text or mutation for the viewer. Access loss removes the local review and stops sends. Existing ordinary questions remain available to authorized clients. |
| Read and type in Chrome at 1440, 1280, 390 and 360 px, in both languages and themes, with agent state updates every 0.5 s | Keyboard focus and reading position stay put during unrelated updates. The document and notes fit without page-wide horizontal scrolling. Markup in a paragraph is shown literally. |

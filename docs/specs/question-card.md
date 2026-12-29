---
title: Question card
description: What a question card contains, how the operator answers it, and how it is revised.
status: draft
last_updated: 2026-12-29
related_adrs: [1, 3, 4]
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
  answer.
- When the question asks for an order, return all options in order,
  with or without a comment, or a comment alone. See
  [ordered answers](ordered-answers.md).
- Ask back. The question goes to the agent, and the card stays open. It needs a
  text. Until the revision arrives the card does not count as waiting for the
  operator.
- An answer belongs to the revision that was shown. If the card changed in the
  meantime, the draft is kept and has to be confirmed again.

What this client does with a question that the agent does not wait for, including asking back, is specified in
[questions for later](later-questions.md).

## Revisions

- The agent answers a counter-question with a revision of the same card. The
  revision includes the counter-question and the reply.
- The client shows the latest revision and folds the earlier ones.

## Not decided

- The limits on the number of options and the length of each field.
- Changing a non-waiting card to a waiting one
  ([card-lifecycle](../open-questions/card-lifecycle.md)).
- Changing an answer after it was sent.

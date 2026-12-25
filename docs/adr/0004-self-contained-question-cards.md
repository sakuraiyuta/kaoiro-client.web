---
title: Keep everything about a question on one card and answer a counter-question with a revision
status: accepted
date: 2026-12-26
opened: 2026-12-26
supersedes: []
superseded_by: null
related_specs: [question-card]
related_adrs: [1, 3]
---

# ADR-0004 — Keep everything about a question on one card and answer a counter-question with a revision

## Status

Accepted (operator decision, 2026-12-26)

## Context

- An agent that directs several peers has its exchanges with them in the same
  log as its questions to the operator. In real use the operator has to search
  the log for the text that belongs to a question.
- The operator often wants to ask back before answering.
- An agent that waits for an answer cannot explain anything in a separate
  conversation, because it is stopped on the question.

## Decision

- A card is self-contained: the operator can decide without reading the log.
- Required fields are checked when the agent sends the card. A card with a
  missing field is returned to the agent and not shown.
- A counter-question is returned to the agent as a kind of answer. The agent
  replies with a revision of the same card.
- The client shows the latest revision. Earlier revisions are folded. A
  revision carries the counter-question and the reply to it.

## Consequences

### Positive

- The history of a question stays on one card, without threads in the
  conversation.
- Asking back works the same for waiting and non-waiting questions.

### Negative

- The check covers whether a field is present, not whether it is clear.
- More required fields cost the agent more effort and tokens.

### Neutral

- Replacing a card is needed for non-waiting questions anyway
  ([card-lifecycle](../open-questions/card-lifecycle.md)).

## Alternatives considered

| Option | Reason rejected |
|--------|-----------------|
| Ask back in the normal conversation, quoting the card | The explanation is lost among exchanges with peers, and a waiting agent cannot take part |
| A small conversation inside each card | A second place to talk, and more to build |
| Threads in the conversation | Too costly for the benefit |
| Close the card and post an unrelated new one | Cards for the same question pile up |

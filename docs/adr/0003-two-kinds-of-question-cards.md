---
title: Treat waiting and non-waiting questions as two kinds of card
status: accepted
date: 2026-12-26
opened: 2026-12-26
supersedes: []
superseded_by: null
related_specs: []
related_adrs: [1, 2]
---

# ADR-0003 — Treat waiting and non-waiting questions as two kinds of card

## Status

Accepted (operator decision, 2026-12-26)

## Context

- kaoiro has a question dialog (`question_request` / `question_response`,
  kaoiro ADR-0027). It holds the agent's tool call open until the operator
  answers, and a disconnect of the agent drops the request.
- Questions that the operator answers hours later go through an external form
  service today, because the dialog would stop the agent for that time.
- The same question text means something different to the operator depending on
  whether the agent can do other work until the answer arrives.

## Decision

- Support both, as two separate kinds:
  - **Waiting question**: the agent cannot go on without the answer.
  - **Non-waiting question**: the agent posts the card and goes on with other
    work, or ends its turn. The answer arrives later.
- An agent states which kind it uses. The client shows the difference.
- Non-waiting is the normal kind. Waiting is for a question without whose
  answer the agent cannot take any further step.

## Consequences

### Positive

- The operator can see which answers an agent is stopped on.
- Non-waiting questions can replace form-based questions.

### Negative

- Non-waiting questions need new kaoiro server features: a store for open
  cards, withdrawal and replacement by the agent, and holding an answer for an
  agent that is offline.

### Neutral

- Storage, delivery and the change from one kind to the other are open
  ([card-lifecycle](../open-questions/card-lifecycle.md)).

## Alternatives considered

| Option | Reason rejected |
|--------|-----------------|
| Waiting only | Form-based questions would remain |
| Non-waiting only | The operator could not tell that an agent is stopped |
| One kind with a wait flag as a detail | The two differ too much in what the agent can do; the operator asked to treat them separately |

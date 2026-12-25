---
title: How long a card lives and how its answer returns to the agent
description: Decide where the state of a card is stored, what happens after a reload, a disconnect or a restart, and how a question changes from non-waiting to waiting.
status: open
urgency: high
blocks: [spec-0]
opened: 2026-12-26
decided: null
---

## Background

Waiting and non-waiting questions are two kinds of card
([ADR-0003](../adr/0003-two-kinds-of-question-cards.md)). Non-waiting questions
outlive the turn that posted them.

The same card is meant to appear in a conversation and in a list across all
agents ([roadmap](../plans/roadmap.md)), so its state cannot belong to one
screen.

The kaoiro server refuses an instruction to an offline agent today, so an answer
to such an agent needs a place to stay.

## Points to decide

- **Store**: what the server keeps, for how long, and whether it survives a
  server restart.
- **Withdraw and replace**: how an agent takes back a question that no longer
  matters, and what the operator sees.
- **Late answers**: how an answer reaches an agent that is busy, offline or in a
  new session.
- **Passed due date**: whether the provisional choice of a non-waiting question
  becomes final when its date passes.
- **From non-waiting to waiting**: an agent can run out of other work while a
  question is open. The proposal is to change the kind of the same card instead
  of posting a second one.

## Impact

Needs work in the kaoiro server, protocol and wrappers.

## Inputs needed

A design in the kaoiro repository, then operator decisions on what is visible.

## Interim policy

None.

---
title: Which components and functions the first catalog contains
description: Decide the initial kaoiro catalog on top of the A2UI basic catalog.
status: open
urgency: medium
blocks: [spec-0]
opened: 2026-12-10
decided: null
---

## Background

The A2UI basic catalog has 18 components (layout, display, input) and 14
functions. Candidate kaoiro-specific components: question card with choices,
approval request, diff view, agent status card.

The operator decided the order of the first cards on 2026-12-26: question card
with comparison, work report card, review card
([roadmap](../plans/roadmap.md)).

## Options

- Basic catalog only at first.
- Basic catalog plus a few kaoiro components chosen from concrete use cases.

## Impact

Every custom component needs client code and tests. Function permissions
(`allowedCallers`, `requiresUserActivation`) define what agents can trigger.

## Inputs needed

The content of the question card, after
[card-lifecycle](card-lifecycle.md) is decided.

## Interim policy

None.

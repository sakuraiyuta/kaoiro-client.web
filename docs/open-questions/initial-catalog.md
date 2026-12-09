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

## Options

- Basic catalog only at first.
- Basic catalog plus a few kaoiro components chosen from concrete use cases.

## Impact

Every custom component needs client code and tests. Function permissions
(`allowedCallers`, `requiresUserActivation`) define what agents can trigger.

## Inputs needed

Use cases from the operator (for example, replacing form-based questions to
the operator).

## Interim policy

None.

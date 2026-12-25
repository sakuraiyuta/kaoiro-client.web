---
title: What agent-made UI must not do
description: Decide the boundary between agent-made UI and the tool permission flow of kaoiro.
status: open
urgency: high
blocks: [spec-0]
opened: 2026-12-26
decided: null
---

## Background

ADR-0001 names approvals as one use of agent-made UI. kaoiro also has a tool
permission flow (`permission_request` / `permission_decision`) that decides
whether an agent may run a tool. If an agent can draw something that looks like
that prompt, the operator cannot tell which one is real.

## Options

- Agent-made UI never grants a tool permission. The client draws permission
  prompts itself, in a place and style that a card cannot imitate. An approval
  in a card is only an answer to the agent.
- Allow cards to trigger client-side operations from a fixed allowlist.

## Impact

Security boundary of the client. Limits the functions in the
[initial catalog](initial-catalog.md).

## Inputs needed

Operator decision. The proposal is the first option.

## Interim policy

No card grants a permission.

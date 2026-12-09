---
title: How the client relates to the bundled kaoiro dashboard
description: Decide whether the client replaces, coexists with, or extends the bundled dashboard.
status: open
urgency: high
blocks: [spec-0]
opened: 2026-12-10
decided: null
---

## Background

kaoiro ships a web dashboard (`dashboard/` in the kaoiro repository). This
client is a separate repository.

## Options

- Replace the bundled dashboard eventually.
- Coexist: this client focuses on agent-driven UI and other features stay in
  the dashboard.
- Extend: build the A2UI renderer here and embed it into the dashboard.

## Impact

Decides the scope of the first spec and whether feature parity with the
dashboard is a goal.

## Inputs needed

Operator decision.

## Interim policy

None.

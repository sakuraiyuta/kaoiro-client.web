---
title: What clients without card support and viewers see
description: Decide the text fallback for other clients and whether the viewer role sees cards.
status: open
urgency: medium
blocks: [spec-0]
opened: 2026-12-26
decided: null
---

## Background

The bundled dashboard and the Neovim client will not render every card. kaoiro
shows question contents to operators only; viewers get a state without
contents.

## Options

- Every card carries a text form, and a question can be answered as text.
- Cards are visible only in clients that support them.

For viewers: operator-only at first, or a card field that opens it to viewers.

## Impact

Decides whether an agent may rely on a card reaching the operator.

## Inputs needed

Operator decision. The proposal is a required text form, operator-only at
first.

## Interim policy

None.

---
title: Which UI framework renders the client
description: Choose the framework for the client shell and the A2UI renderer.
status: open
urgency: high
blocks: [spec-0]
opened: 2026-12-10
decided: null
---

## Background

A2UI 1.0 has official web renderers for React, Angular, and Lit. The bundled
kaoiro dashboard uses Svelte 5; a Svelte renderer for A2UI exists only as a
community project.

## Options

- React with `@a2ui/react`.
- Lit with `@a2ui/lit` (web components; usable from other frameworks).
- Svelte 5, matching the bundled dashboard, with Lit web components or an own
  renderer.

## Impact

Decides the toolchain, test setup, and how much renderer code this project
maintains if upstream stops.

## Inputs needed

- Relationship to the bundled dashboard
  ([dashboard-relationship](dashboard-relationship.md)).
- Operator preference.

## Interim policy

No code until decided.

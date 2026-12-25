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

As of `@a2ui/web_core` 0.19.1 (2026-12-24), the 18 components of the 1.0 basic
catalog are web components shared by the official renderers. Svelte can host web
components, so a Svelte client may not need a renderer of its own. This is not
tested yet.

## Options

- React with `@a2ui/react`.
- Lit with `@a2ui/lit` (web components; usable from other frameworks).
- Svelte 5, matching the bundled dashboard, with Lit web components or an own
  renderer.

## Impact

Decides the toolchain, test setup, and how much renderer code this project
maintains if upstream stops.

## Inputs needed

- A prototype that renders a 1.0 surface with the shared web components in
  Svelte 5.
- Operator preference. The relationship to the bundled dashboard is decided
  ([ADR-0002](../adr/0002-separate-next-generation-dashboard.md)).

## Interim policy

No code until decided.

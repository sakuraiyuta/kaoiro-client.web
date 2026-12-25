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
components, so a Svelte client does not need a renderer of its own.

### Prototype (2026-12-26)

A throwaway prototype used Svelte 5.63.0, `@a2ui/web_core` 0.19.1, `@a2ui/lit`
0.17.3 and Chrome, with the page served under a policy equal in script, style and
object rules to the one of the kaoiro server.

| Checked | Result |
|---------|--------|
| A question card written in Svelte, inside a layout from the basic catalog | Rendered |
| Choosing an option and answering | One A2UI `action` message with the choice |
| Changing the question while an option is chosen | The text changed and the choice stayed |
| A card with a missing or an unexpected field | Refused with a `VALIDATION_FAILED` message for the agent |
| A component name that is not in the catalog | Ignored without an error. The sender has to be checked elsewhere |
| Markup in a text field | Shown as text |
| Size of the script, compressed | 159 kB with the basic catalog and Lit; 114 kB with only the own card |

Not tested: many surfaces at once, phones, and the other two frameworks.

## Options

- React with `@a2ui/react`.
- Lit with `@a2ui/lit` (web components; usable from other frameworks).
- Svelte 5, matching the bundled dashboard, with Lit web components or an own
  renderer.

## Impact

Decides the toolchain, test setup, and how much renderer code this project
maintains if upstream stops.

## Inputs needed

- Operator preference. The relationship to the bundled dashboard is decided
  ([ADR-0002](../adr/0002-separate-next-generation-dashboard.md)).

## Interim policy

No code until decided.

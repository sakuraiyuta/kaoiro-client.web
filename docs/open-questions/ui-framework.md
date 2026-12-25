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

Many cards at once, time until all were shown (three runs each):

| Cards | Normal | Processor slowed to a quarter |
|-------|--------|-------------------------------|
| 10 | 29-31 ms | 35-42 ms |
| 50 | 50-70 ms | 128-177 ms |
| 100 | 66-89 ms | 239-297 ms |

Changing one card took at most 23 ms in all runs.

Not tested: a real phone, and the other two frameworks.

## Options

- React with `@a2ui/react`.
- Lit with `@a2ui/lit` (web components; usable from other frameworks).
- Svelte 5, matching the bundled dashboard, with Lit web components or an own
  renderer.

## Recommendation

Three agents recommend Svelte 5 (2026-12-26). The official components are web
components, so the main reason for React is gone, and the bundled dashboard uses
the same tools. Conditions:

- Render A2UI through the official web components, not a community renderer.
- Refuse unknown component names on the server, before the client sees them.
- Pin the exact versions of the A2UI packages.

## Impact

Decides the toolchain, test setup, and how much renderer code this project
maintains if upstream stops.

## Inputs needed

- Operator preference. The relationship to the bundled dashboard is decided
  ([ADR-0002](../adr/0002-separate-next-generation-dashboard.md)).

## Interim policy

No code until decided.

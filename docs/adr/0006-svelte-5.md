---
title: Build the client with Svelte 5 and the official A2UI web components
status: accepted
date: 2026-12-26
opened: 2026-12-10
supersedes: []
superseded_by: null
related_specs: []
related_adrs: [1, 2]
---

# ADR-0006 — Build the client with Svelte 5 and the official A2UI web components

## Status

Accepted (operator decision, 2026-12-26)

## Context

- A2UI has official renderers for React, Angular and Lit, and none for Svelte.
- As of `@a2ui/web_core` 0.19.1 (2026-12-24), the 18 components of the 1.0 basic
  catalog are web components shared by those renderers. Svelte can host web
  components.
- The bundled kaoiro dashboard uses Svelte 5.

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
| A component name that is not in the catalog | Ignored without an error |
| Markup in a text field | Shown as text |
| Size of the script, compressed | 159 kB with the basic catalog and Lit; 114 kB with only the own card |

Time until many cards were shown, three runs each:

| Cards | Normal | Processor slowed to a quarter |
|-------|--------|-------------------------------|
| 10 | 29-31 ms | 35-42 ms |
| 50 | 50-70 ms | 128-177 ms |
| 100 | 66-89 ms | 239-297 ms |

Changing one card took at most 23 ms in all runs. Not tested: a real phone, and
the other two frameworks.

## Decision

- Svelte 5 for the client and its own cards.
- Render A2UI through the official web components, not a community renderer.
- Refuse unknown component names on the server, before the client sees them,
  because the client ignores them silently.
- Pin the exact versions of the A2UI packages.

## Consequences

### Positive

- The client shares tools and knowledge with the bundled dashboard.
- If upstream stops, only the hosting code and the own cards need maintenance on
  the Svelte side.

### Negative

- Lit comes along as a dependency of the basic components.
- No official example covers this combination.

### Neutral

- Tests, build and lint tools are chosen with the first code.

## Alternatives considered

| Option | Reason rejected |
|--------|-----------------|
| React with `@a2ui/react` | Its main advantage, the official components, is now available as web components |
| Lit for the whole client | The shell would lose the shared knowledge with the bundled dashboard |
| A community Svelte renderer | One author, beta, and tied to another component library |

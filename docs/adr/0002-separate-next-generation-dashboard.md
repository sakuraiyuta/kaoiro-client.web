---
title: Build a separate next-generation dashboard next to the bundled reference dashboard
status: accepted
date: 2026-12-26
opened: 2026-12-10
supersedes: []
superseded_by: null
related_specs: []
related_adrs: [1]
---

# ADR-0002 — Build a separate next-generation dashboard next to the bundled reference dashboard

## Status

Accepted (operator decision, 2026-12-26)

## Context

- kaoiro ships a web dashboard (`dashboard/` in the kaoiro repository). kaoiro
  ADR-0007 defines it as a reference implementation and places other clients
  in separate repositories. kaoiro ADR-0020 leaves features beyond minimum
  practical use to custom clients.
- The bundled dashboard has grown beyond the minimum in practice.
- This client needed a stated relationship to it before a first spec: replace
  it, coexist with it, or be embedded in it.

## Decision

- This client is another dashboard UI for kaoiro, built and released as a
  separate client. "ng" stands for "new generation".
- Its goal includes the features of the bundled dashboard, and adds more
  ambitious presentation and features on top.
- The bundled dashboard stays the reference implementation: the minimum UI
  that shows the effect of server and protocol changes. It gets no large
  redesign.
- The kaoiro server is planned to gain a way to select which client it serves.
  That feature belongs to the kaoiro repository. Its design is open.

## Consequences

### Positive

- Ambitious UI work does not add weight to the reference implementation.
- It matches kaoiro ADR-0007 and ADR-0020, so neither needs a revision.

### Negative

- A protocol change may need work in two web clients.
- Covering the features of the bundled dashboard is a large goal that keeps
  moving while that dashboard changes.

### Neutral

- The order of work is in the [roadmap](../plans/roadmap.md).

## Alternatives considered

| Option | Reason rejected |
|--------|-----------------|
| Replace the bundled dashboard | The reference implementation is still needed to exercise the public protocol |
| Embed an A2UI renderer in the bundled dashboard | It would turn the reference into the feature-rich client and make this repository a component library |
| Coexist, limited to agent-driven UI | The operator wants a full dashboard, not a companion view |

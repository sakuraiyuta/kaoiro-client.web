---
title: Use the A2UI 1.0 wire format with a kaoiro-owned catalog
status: accepted
date: 2026-12-10
opened: 2026-12-10
supersedes: []
superseded_by: null
related_specs: []
related_adrs: []
---

# ADR-0001 — Use the A2UI 1.0 wire format with a kaoiro-owned catalog

## Status

Accepted

## Context

- The client should let agents show interactive UI (question cards,
  approvals, diff views) instead of only text, without letting agents run
  arbitrary code in the client.
- [A2UI](https://a2ui.org/) 1.0 (released 2026-11-11, Apache-2.0) is a
  declarative protocol for this. Agents send JSON that places components
  from a catalog the client registers; the client renders them with its own
  components. It has official web renderers (React, Angular, Lit) and agent
  SDKs (Python, TypeScript, Dart).
- A2UI is developed mainly by one vendor and was not under a neutral
  foundation as of 2026-12. Its versions 0.8, 0.9, and 1.0 each had breaking
  changes. A dependency on its continued development is a risk.
- Comparable options as of 2026-12:

  | Option | Model | Note |
  |--------|-------|------|
  | MCP Apps | Server-provided HTML/JS in a sandboxed iframe | Official MCP extension; strongest governance; web-only, heavier |
  | AG-UI | Event transport between agent and frontend | Not a UI format; can carry A2UI |
  | json-render | Catalog-constrained JSON, React-centred | Single-vendor lab project |
  | OpenUI (Thesys) | Compact streaming UI language | Startup with a hosted business |
  | Adaptive Cards | Declarative JSON cards | Mature; card-shaped, limited interaction |

## Decision

- Use the A2UI 1.0 wire format for agent-to-client UI messages.
- Define a small catalog owned by this project. Agents can use only its
  components and functions. Start from the A2UI basic catalog and add
  kaoiro-specific components only when a spec needs them.
- Pin the A2UI 1.0 schemas used by the project. Treat upstream renderer and
  SDK packages as replaceable: if upstream development stops, keep the pinned
  wire format and maintain the needed renderer code in this project.

## Consequences

### Positive

- Agents cannot run code in the client; the catalog is the allowlist.
- The wire format is an existing open spec, so agents and tools that already
  speak A2UI can be reused.
- A2UI can also run inside MCP Apps, so the MCP route stays open.

### Negative

- Custom components must be implemented in the client for each one added.
- Tracking or freezing upstream versions is ongoing work.

### Neutral

- How agents emit A2UI through kaoiro, and which UI framework renders it, are
  separate decisions ([open questions](../open-questions/README.md)).

## Alternatives considered

| Option | Reason rejected |
|--------|-----------------|
| MCP Apps only | Each UI is a full web app in an iframe; heavier, and less control over a consistent look |
| json-render / OpenUI | Similar idea but smaller ecosystems and the same single-vendor risk |
| Own format from scratch | Same work as A2UI without reuse of its tools and agents |
| Adaptive Cards | Card-shaped; weak fit for streaming, data-bound UI |

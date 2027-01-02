---
title: How agents emit A2UI messages through kaoiro
description: Decide the path from an agent to the client for A2UI messages and actions, and where validation happens.
status: open
urgency: high
blocks: [spec-0]
opened: 2026-12-10
decided: null
---

## Background

The client talks to the kaoiro server over Phoenix Channels V2 on WebSocket
(kaoiro `docs/reference/protocol/`). A2UI does not define a transport. User
actions in a surface must reach the agent that owns it.

The A2UI 1.0 MCP extension separates a reusable layout template from the data of
each call, with a plain text fallback in the tool result. The same split fits
kaoiro: a tool per card type takes typed content, and kaoiro owns the layout.
The agent then writes no layout, which keeps cards consistent across engines.

## Options

- An MCP tool exposed by kaoiro to agents (for example, a tool that sends A2UI
  messages), relayed by the server on the existing channel.
- A2UI messages embedded in the agent's normal output and extracted by the
  wrapper.
- A2UI over MCP Apps for hosts that support it.

For the first two, what the agent writes is a second choice: only the content of
a known card type, or a free layout from the catalog. For the conversation page the
operator chose the free layout on 2027-01-02, with the log always on the page
([ADR-0009](../adr/0009-log-always-on-the-conversation-page.md)). For cards such as
a question it is open.

## Impact

Touches the kaoiro protocol, server, and wrappers, not only this repository.
Decides where the payload is validated against the catalog (server, client,
or both).

## Inputs needed

- kaoiro protocol owners' view on adding message types.
- Catalog scope ([initial-catalog](initial-catalog.md)).
- The specification of the conversation page, to be settled with the operator next
  ([issue 2277](https://github.com/sakuraiyuta/kaoiro/issues/2277)).

## Interim policy

None.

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

## Options

- An MCP tool exposed by kaoiro to agents (for example, a tool that sends A2UI
  messages), relayed by the server on the existing channel.
- A2UI messages embedded in the agent's normal output and extracted by the
  wrapper.
- A2UI over MCP Apps for hosts that support it.

## Impact

Touches the kaoiro protocol, server, and wrappers, not only this repository.
Decides where the payload is validated against the catalog (server, client,
or both).

## Inputs needed

- kaoiro protocol owners' view on adding message types.
- Catalog scope ([initial-catalog](initial-catalog.md)).

## Interim policy

None.

---
title: How the client authenticates to the kaoiro server
description: Choose the authentication flow for a browser client.
status: open
urgency: medium
blocks: [spec-0]
opened: 2026-12-10
decided: null
---

## Background

The bundled dashboard and the Neovim client authenticate differently (the
Neovim client uses an OAuth device authorization grant). A browser client can
use a redirect-based flow.

## Options

- Reuse the dashboard's session mechanism.
- OAuth authorization code flow with PKCE.
- Token entry for development only.

## Impact

Security boundary of the client; affects deployment (same origin or not).

## Inputs needed

How the server will serve this client. The kaoiro server answers no CORS
preflight, and its WebSocket accepts configured origins only. Serving the client
from the same origin can reuse the session cookie; another origin needs server
changes.

## Interim policy

None.

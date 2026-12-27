---
title: Serve the client from its own origin and log in with the device flow
status: accepted
date: 2026-12-27
opened: 2026-12-10
supersedes: []
superseded_by: null
related_specs: [connection]
related_adrs: [2]
---

# ADR-0007 — Serve the client from its own origin and log in with the device flow

## Status

Accepted (decided by the directing agent on 2026-12-27; the operator delegated
the implementation)

## Context

- The client is a separate product next to the bundled dashboard
  ([ADR-0002](0002-separate-next-generation-dashboard.md)).
- The kaoiro server accepts web clients on listed origins since 2026-12-27
  ([kaoiro ADR-0089](https://github.com/sakuraiyuta/kaoiro/blob/2515afa66d732bf8b0a5ae73b9e764fe995fdf14/docs/adr/0089-trusted-web-origins.md)).
  They use the device login and a bearer token, never the session cookie.
- The way to select which client the server itself serves does not exist yet.

## Decision

1. The build is a set of static files, served from an origin that hosts nothing
   else.
2. The origin of the kaoiro server is fixed at build time. Its `https:` and `wss:`
   forms are the only foreign origins in the content security policy that the build
   writes into the page.
3. The login is the device flow. The token is kept in `sessionStorage`. The person
   can choose "stay logged in on this browser", which uses `localStorage`.

## Alternatives

- **Same origin as the dashboard, with its cookie.** Needs a server change, and a
  flaw in this client would have the dashboard's session.
- **A server address entered at run time.** The policy could then not name the
  server, and a link could point the client at a foreign one.
- **The token in memory only.** Every reload needs an approval in another page.
- **Always `localStorage`.** A script injected later could take a token that the
  person did not ask to keep.

## Consequences

- One build per kaoiro server.
- The operator lists the origin in `KAOIRO_TRUSTED_WEB_ORIGINS`.
- The device flow needs a server with https, a single backend, an OAuth provider and
  its own dashboard, where the approval happens.
- The page's own scripts can read the token. The build has no third-party script,
  and the policy allows none.

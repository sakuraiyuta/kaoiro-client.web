---
title: Ship one server bundle with cookie login and retain the device build
status: accepted
date: 2027-01-01
supersedes: []
superseded_by: null
related_specs: [connection]
related_adrs: [2, 7]
---

# ADR-0009 — Ship one server bundle with cookie login and retain the device build

## Status

Accepted. This partially supersedes [ADR-0007](0007-own-origin-device-login.md)
by adding the server bundle. ADR-0007 remains authoritative for the
separate-origin build and its device login.

## Context

The operator decided to distribute this client with kaoiro as its eventual
standard Web client, while keeping this repository separate. For the
first integration, the server must be able to serve both clients and
keep the dashboard as the default. Some installations use an OAuth
provider, others use shared tokens, and the standalone trial opens a
single-use launch URL on plain HTTP. These entries already establish a
server cookie. The external device flow needs HTTPS and an OAuth provider.

[ADR-0007](0007-own-origin-device-login.md) fixes the external client
destination at build time. It lets the CSP name one exact remote origin
and prevents a crafted link from redirecting login and requests to a
different server. External installations already have saved logins and
notification subscriptions tied to the deployed client origin.

## Decision

1. Publish one server-bundle artifact per ng version. The browser uses
   the serving origin and existing cookie-to-ticket flow. The server
   supplies the CSP, the isolated static path, and the local OAuth
   return selection defined in the
   [integration contract](../specs/server-bundle.md#what-a-server-that-ships-this-client-provides).
2. Keep the separate-origin build and device flow from ADR-0007.
   The build target selects the credential strategy. Only the separate
   build takes a deployment-specific origin at build time. Neither
   client takes its server destination or login strategy from navigation
   input or browser storage.
3. On coexistence, share the server cookie and logout signalling.
   Keep the dashboard as the notification owner at that origin for
   the initial integration. Restore ng notification support before it
   becomes the standard client. The migration of subscriptions and
   removal of the dashboard have their own design.

## Alternatives

- **Device flow for every installation.** It cannot use existing token
  or standalone launch logins and requires a provider and HTTPS.
- **Build a server bundle for each installation.** The artifact would
  have to be prepared and verified for each hostname and deployment,
  including installations that just downloaded the trial.
- **One binary with a browser-supplied server address.** A query,
  fragment or saved preference would introduce a new input at the
  credential boundary. A CSP that names one external destination needs
  an address set by the hosting or build authority.
- **Detect the mode by trying cookie and then device endpoints.**
  Missing endpoints and transient failures would affect which login UI
  appears. A fixed build target makes the effect of the same artifact
  stable and keeps the device build compatible with older servers.
- **Use a second origin for the bundled client.** Each installation
  would need another browser origin and a separate way to establish
  login there. The installed and trial flows depend on the server's
  own entry and cookie.

## Consequences

- Both co-hosted applications are trusted to run in the server origin.
  A path separates assets and worker scopes. It does not isolate the
  cookie, storage or script authority. The release pin and review cover
  code that will run with ambient cookie authority.
- The bundle and server have distinct build identities and their
  compatibility is tested together. Keeping a previous server image or
  using the legacy entry during coexistence requires no ng data migration.
- Device deployments preserve their fixed target, existing tokens,
  storage and workers. The server bundle and the external hosting guides
  describe the two supported release and deployment paths.

The [implementation plan](../plans/server-bundle.md) describes the three
reviews and the order of delivery.

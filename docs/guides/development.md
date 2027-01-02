---
title: Development
description: Commands, the structure of the source, and the rules for tests.
status: accepted
last_updated: 2027-01-02
---

# Development

Node 22 or newer. `corepack enable` provides pnpm.

| Command | Does |
|---------|------|
| `pnpm install` | Installs the dependencies |
| `KAOIRO_SERVER_ORIGIN=https://kaoiro.example.org pnpm dev` | Serves the client on `http://localhost:5173` |
| `KAOIRO_SERVER_ORIGIN=https://kaoiro.example.org pnpm build` | Builds the device client to `dist/` |
| `pnpm build:bundle` | Builds the server bundle to `dist-bundle/` |
| `pnpm verify` | Format, types, tests and the device build. CI runs the same |
| `pnpm format` | Formats the source |

Build the server bundle without setting `KAOIRO_SERVER_ORIGIN`.
Serve its output under `/web/` to check the assets at `/web/index.html`.
A compatible kaoiro server supplies the session endpoints and serves
the files at that path. See the
[bundle distribution procedure](deployment.md#distribute-the-server-bundle)
for the release archive.

The kaoiro server has to list `http://localhost:5173` in
`KAOIRO_TRUSTED_WEB_ORIGINS` ([deployment](deployment.md)).

## Structure

| Folder | Contents | May use |
|--------|----------|---------|
| `src/protocol/` | Types, checks at the entry, the state, the connection | Nothing of the others |
| `src/auth/` | Login, its storage, the HTTP calls | `protocol/` |
| `src/i18n/` | Texts in English and Japanese | `ui/clock.svelte.ts` |
| `src/workspace-app.svelte.ts` | Shared connection, workspace and page lifecycle | All |
| `src/app.svelte.ts` | Device login and notifications, with the shared workspace | All |
| `src/cookie-app.svelte.ts` | Same-origin login and its lifecycle, with the shared workspace | All |
| `src/main.ts`, `src/bundle.ts` | Mount the device and cookie pages, respectively | All |
| `src/diagram-worker.ts` | The web worker that draws one [diagram](../specs/diagrams.md) | Nothing of the others |
| `src/ui/` | Components | All |

`protocol/` and `auth/` do not depend on Svelte components. The cookie
session reads the browser location when it consumes a login return.

## Tests

- A test pins behaviour that a [spec](../specs/README.md) states.
- Payloads in tests have the form the server sends (`test/envelope.ts`).

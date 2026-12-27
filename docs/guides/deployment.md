---
title: Deployment
description: What the kaoiro server needs, how to build the client, and the headers its host adds.
status: accepted
last_updated: 2026-12-27
---

# Deployment

The reasons are in [ADR-0007](../adr/0007-own-origin-device-login.md).

## The kaoiro server

- It is reached over https and runs as a single backend.
- It has an OAuth provider, and it serves its own dashboard. The login of this
  client is approved there.
- `KAOIRO_TRUSTED_WEB_ORIGINS` contains the exact origin of this client, for example
  `https://desk.example.org`. A change needs a restart of the server.

If the origin is missing, the login says that there was no answer. The browser hides
the reason; its console names CORS.

## Build

```sh
KAOIRO_SERVER_ORIGIN=https://kaoiro.example.org pnpm build
```

`dist/` contains static files. A build belongs to one kaoiro server: its address is
in the script and in the content security policy of the page.

## Host

Serve `dist/` from an origin that hosts nothing else, over https, with these headers
on every response:

| Header | Value |
|--------|-------|
| `Content-Security-Policy` | `frame-ancestors 'none'` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `no-referrer` |
| `Strict-Transport-Security` | `max-age=31536000` |

Files under `assets/` have their hash in the name and can be cached for a year.
`index.html` and `notifications.js`, the service worker for the
[notifications](../specs/notifications.md), must be checked on every visit
(`Cache-Control: no-cache`). The second one has to be at the root of the origin and
served as JavaScript.

# Security Policy

This policy covers kaoiro://agents, the browser client for the kaoiro server.

## Status

This client is a research prototype. There is no security SLA: reports are
read on a best-effort basis, and fixes may take time or may not arrive.

## Reporting a vulnerability

Please report vulnerabilities through the server project's
[private vulnerability reporting][vulnerability-report] rather than a public
issue, so a fix can land before details become public. Include steps to
reproduce the problem.

[vulnerability-report]: https://github.com/sakuraiyuta/kaoiro/security/advisories/new

## Scope

The server authenticates accounts, assigns the operator or viewer role, and
enforces permissions. The client does not grant roles or replace server-side
checks.

The standalone build uses device login from its own origin. The server-bundled
build is served from the server's origin and uses its session cookie, but no
released server includes it yet. It shares that origin's browser credentials
and storage with the bundled dashboard, so treat both pages as one trust
boundary.

## Supported Versions

Fixes go to `develop` and to the next release. Older
[releases](https://github.com/sakuraiyuta/kaoiro-client.web/releases) are not
patched.

# Contributing to kaoiro://agents

Follow [the server project's contribution rules][server-contributing] and this
repository's [development guide](docs/guides/development.md).

Before implementing a behavior change, write or update its spec under
`docs/specs/`. Do not implement the change until an independent review of the
spec has no open must-fix findings.

Run `pnpm verify` before proposing a change. It checks formatting, types, tests,
and the build.

Keep repository text, examples, screenshots and logs free of operator-specific
environment details, including host names, internal domains, IP addresses,
user names and home paths.

[server-contributing]:
  https://github.com/sakuraiyuta/kaoiro/blob/develop/CONTRIBUTING.md

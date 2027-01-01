# Contributing to kaoiro://agents

Follow [the server project's contribution rules][server-contributing] and this
repository's [development guide](docs/guides/development.md).

Open an issue before a larger change. Behaviour is described in `docs/specs/`;
the maintainer reviews the spec before the implementation starts.

Run `pnpm verify` before proposing a change. It checks formatting, types, tests,
and the build.

Use a current Node 22 (22.22.2 or newer) to run `pnpm verify`.

Keep repository text, examples, screenshots and logs free of operator-specific
environment details, including host names, internal domains, IP addresses,
user names and home paths.

[server-contributing]:
  https://github.com/sakuraiyuta/kaoiro/blob/develop/CONTRIBUTING.md

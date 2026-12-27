# CLAUDE.md

## Project

kaoiro-client-ng — a next-generation web client for kaoiro. Agents can show
interactive UI (question cards, approvals, and similar) inside the client.
The UI payload uses the A2UI 1.0 wire format with a kaoiro-owned component
catalog ([ADR-0001](docs/adr/0001-a2ui-wire-format-own-catalog.md)). It is a
separate dashboard next to the bundled reference dashboard
([ADR-0002](docs/adr/0002-separate-next-generation-dashboard.md)).

Status: the [first release](docs/specs/first-release.md) is being implemented.

## Stack

- Language: TypeScript (web).
- UI framework: Svelte 5 with the official A2UI web components
  ([ADR-0006](docs/adr/0006-svelte-5.md)).
- Upstream: kaoiro server (Phoenix Channels V2 over WebSocket). The kaoiro
  repository's `docs/reference/protocol/` is the source of truth for the
  protocol.

## Documentation

- [docs/specs/](docs/specs/) — functional specs by topic (drafts)
- [docs/plans/](docs/plans/) — phase-by-phase implementation plans and the
  [roadmap](docs/plans/roadmap.md)
- [docs/open-questions/](docs/open-questions/) — unresolved decisions
- [docs/adr/](docs/adr/) — architecture decision records
- [docs/guides/](docs/guides/) — development and deployment

## Commands

`pnpm verify` checks the format, the types and the tests, and builds. The other
commands and the structure of the source are in the
[development guide](docs/guides/development.md).

## Workflow rules

- This repository will become public. Write ALL repository text in English:
  docs, code comments, commit messages, issues, and PRs. Never include
  operator-specific environment details (host names, internal domains, IP
  addresses, home paths).
- Commit messages: Conventional Commits (`type(scope): summary`).
- Never hardcode tokens or cookies.
- A part is implemented only after its spec exists under `docs/specs/` and an
  independent review of that spec has no open must-fix.

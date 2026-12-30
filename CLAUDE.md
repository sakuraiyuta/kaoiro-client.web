# CLAUDE.md

## Project

kaoiro-client-ng — a web client for kaoiro, built around the desk of a team
([ADR-0005](docs/adr/0005-matter-desk-as-main-screen.md)). It is a separate
dashboard next to the bundled reference dashboard
([ADR-0002](docs/adr/0002-separate-next-generation-dashboard.md)).
[docs/features.md](docs/features.md) says what is built.

[Read-only panels](docs/specs/panels.md) use the A2UI 1.0 wire
format with the v1 catalog of kaoiro
([ADR-0001](docs/adr/0001-a2ui-wire-format-own-catalog.md)).

## Stack

- TypeScript, Svelte 5 ([ADR-0006](docs/adr/0006-svelte-5.md)), Vite, Vitest. A
  static page; no server of its own.
- Upstream: the kaoiro server (Phoenix Channels V2 over WebSocket). The kaoiro
  repository's `docs/reference/protocol/` is the source of truth for the
  protocol. Check the server's source at the release you target before you rely
  on what it sends.

## Documentation

Read what the task needs, before the first edit:

| Task | Read |
|------|------|
| Anything on the page | [design principles](docs/guides/design.md), then the spec of the part |
| Find the spec of a function | [features](docs/features.md), [specs index](docs/specs/README.md) |
| Structure of the source, commands, tests | [development guide](docs/guides/development.md) |
| Build, headers, content security policy | [deployment](docs/guides/deployment.md) |
| Order of the work, server issues it waits for | [roadmap](docs/plans/roadmap.md) |
| Why something was decided | [ADRs](docs/adr/) |
| What is still undecided | [open questions](docs/open-questions/README.md) |

Each fact has one home; other places link to it. A document says how things are
now. History belongs to git and to the ADRs.

## Commands

`pnpm verify` checks the format, the types and the tests, and builds. CI runs
the same. Run it before you hand over a change.

## How a change is made

1. **Spec.** A function, or a change that a person can see, starts with its spec
   under `docs/specs/`. An independent review of the spec has to end with no
   open must-fix before the implementation starts. A repair that brings the
   source back to its spec needs no new one.
2. **Implementation.** Tests pin what the spec states. Documents that the change
   makes outdated, such as `docs/features.md`, change with it.
3. **Independent review** of the implementation, again until no must-fix is open.
4. **Landing** on `develop` as a fast-forward, with CI green. `develop` is the
   default branch.

A function that the bundled dashboard has too follows the behaviour it has
there. Ask the operator, with the differences side by side, before the spec
changes that.

Missing server features are filed as issues in the kaoiro repository. This
project does not change that repository.

## Rules

- This repository will become public. Write all of it in English: docs, code
  comments, commit messages, issues and pull requests. The exception is the
  Japanese text of the page and its word tables in the specs, and the Japanese
  pages of the website in `docs/site/ja/`.
- Never include details of an operator's environment: host names, internal
  domains, IP addresses, user names, home paths.
- Never hardcode tokens or cookies, and never log them.
- Text from the server and from agents is untrusted. It reaches the page as
  text, or as Markdown through `src/ui/markdown.ts`, and in no other way.
- Colours and sizes of text are names in `src/ui/base.css`; components have no
  values of their own.
- Every text of the page is in `src/i18n/`, in English and Japanese.
- Commit messages: Conventional Commits (`type(scope): summary`).

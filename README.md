# kaoiro-client.web for kaoiro://agents

A compatible version of kaoiro://agents can host this client at `/web/index.html` with its own cookie login.
For a client on its own origin, the device login remains available.
See [server bundle](docs/specs/server-bundle.md).

A web client for [kaoiro://agents](https://github.com/sakuraiyuta/kaoiro), the server that runs, watches and connects several
CLI AI agents. It is built around the work and not around the agents: each team has a **desk**, where you see who waits
for you, where the work stands and who does what.

It is a full dashboard of its own, next to the one that comes with kaoiro
([ADR-0002](docs/adr/0002-separate-next-generation-dashboard.md)). Both can be used at the same time with the same
server.

> **Status**: research prototype, in use next to the bundled dashboard. A few functions are only in that one; the
> client links to it where they are needed.

![A desk: four agents sit behind it with their state, one of them waits for a permission. On the board are the matter,
where the work stands with its course, and what waits](docs/images/desk.png)

## What it does

- **One desk for one team.** The agents sit behind it with their state. In front are the matter they work on, the words
  of the lead, and what the others are doing.
- **What waits for you, in one list.** Permissions, questions, errors and marks from all desks, with what is stopped
  first. Your browser can tell you when something new arrives.
- **Answers in place.** Questions and permissions open as cards, also those that an agent left without waiting.
- **Conversations** with each agent, with attachments, settings, the use of its context and its limits.
- **Agent settings.** Change [delivery during a turn](docs/specs/delivery-policy.md).
  Settings also lets operators [clear earlier display logs](docs/specs/session-history.md#clearing-earlier-logs).
- **Teams.** Create desks, start agents, copy a team, move agents, or give a whole desk new sessions.
  [Restore offline agents](docs/specs/restoring-agents.md) at one desk or across all desks with one confirmation.
- **Phone and desktop**, light and dark, English and Japanese.

<p>
  <img src="docs/images/desks.png" height="400"
       alt="The list of desks: what waits over all of them on the left, the desks with their agents on the right">
  <img src="docs/images/phone.png" height="400"
       alt="The same desk on a phone in dark colours">
</p>

The pictures show made-up work with the personas of kaoiro. "Where it stands" and the course need the reports of agents,
which are available from kaoiro `v2026.12.29.1`.

[Features](docs/features.md) has the whole list, with what each one needs from the server.

## What you need

- A kaoiro server from `v2026.12.27.1` on, reached over https, with its bundled dashboard: the login of this client is
  approved there. Some functions need a newer server.
- An account on that server. An **operator** can do everything, a **viewer** only looks.
- Node 22 or newer to build the client.

An operator can let agents run commands on the machines they work on. Treat a login like a key to those machines.

## Try it

```sh
corepack enable
pnpm install
KAOIRO_SERVER_ORIGIN=https://kaoiro.example.org pnpm dev
```

This serves the client on `http://localhost:5173`. The server has to allow that address in
`KAOIRO_TRUSTED_WEB_ORIGINS`. To serve it to others, read [deployment](docs/guides/deployment.md): the client is a set of
static files with an origin and headers of its own.

## How it works

The client is a static page in TypeScript and [Svelte 5](docs/adr/0006-svelte-5.md). It logs in with the device flow
([ADR-0007](docs/adr/0007-own-origin-device-login.md)) and speaks the
[protocol of kaoiro](https://github.com/sakuraiyuta/kaoiro/tree/develop/docs/reference/protocol) over one WebSocket. It
has no server of its own.

Agents can provide [read-only panels](docs/specs/panels.md) in the [A2UI](https://a2ui.org/) format, from a small
catalog that kaoiro owns ([ADR-0001](docs/adr/0001-a2ui-wire-format-own-catalog.md)). They cannot send code. The
order of what comes is in the [roadmap](docs/plans/roadmap.md).

## Documentation

| You want to | Read |
|-------------|------|
| Know what the client can do | [Features](docs/features.md) |
| Build it and serve it | [Deployment](docs/guides/deployment.md) |
| Change the source | [Development](docs/guides/development.md) and [design principles](docs/guides/design.md) |
| Know why it is as it is | [Decisions](docs/adr/) |
| Find anything else | [docs/README.md](docs/README.md) |

## License

[MIT](LICENSE)

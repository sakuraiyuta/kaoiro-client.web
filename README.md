# kaoiro://agents

kaoiro://agents is a web client for the kaoiro server, which runs, watches
and connects several CLI AI agents. It is built around the work and not
around the agents: each team has a **desk**, where you see who waits for you,
where the work stands and who does what.

Today you build this client and serve it from an origin of its own, and it
signs in with the device flow. A build that the server itself serves at
`/web/index.html`, with the server's session cookie, is prepared here, but no
released server includes it yet
([kaoiro issue 2212](https://github.com/sakuraiyuta/kaoiro/issues/2212)). See
[the server bundle](docs/specs/server-bundle.md).

It is a full dashboard of its own, next to the one that comes with the server
([ADR-0002](docs/adr/0002-separate-next-generation-dashboard.md)). Both can
be used at the same time with the same server.

> **Status**: research prototype, with no guarantees about maintenance or
> responses to issues. No release has been published, and the dashboard that
> comes with the server is still the standard client. Server settings are only
> there; see [Features](docs/features.md).

![Four agents at a desk; one waits for permission](docs/images/desk.png)

## What it does

- **One desk for one team.** The agents sit behind it with their state. In
  front are the matter they work on, the words of the lead, and what the others
  are doing.
- **What waits for you, in one list.** Permissions, questions, errors and marks
  from all desks, with what is stopped first. Your browser can tell you when
  something new arrives.
- **Answers in place.** Questions and permissions open as cards, also those
  that an agent left without waiting.
- **Conversations** with each agent, with attachments, settings, the use of its
  context and its limits.
- **Agent settings.** Change [delivery during a turn][delivery-policy]
  and [clear earlier display logs][clear-logs].
- **Teams.** Create desks, start agents, copy a team, move agents, or give a
  whole desk new sessions. [Restore offline agents][restore-agents] at one
  desk or across all desks with one confirmation.
- **Notifications.** Receive browser notifications, also with all tabs closed.
- **Home screen.** Install the client as an app on a phone or computer.
- **Phone and desktop**, light and dark, English and Japanese.

<p>
  <img src="docs/images/desks.png" height="400"
       alt="The list of desks and the items waiting across them">
  <img src="docs/images/phone.png" height="400"
       alt="A desk on a phone in dark colours">
</p>

The pictures show made-up work with kaoiro personas. See the
[Features](docs/features.md) page for the complete list and server requirements.

## What you need

- A kaoiro server v2026.12.27.1 or newer, reached over HTTPS, that allows the
  client's origin. You approve the login on the server's page.
- An account on that server. An **operator** can do everything; a **viewer**
  only looks.
- A current Node 22 (22.22.2 or newer) to build the client.

An operator can let agents run commands on the machines they work on. Treat a
login like a key to those machines.

## Get the source

Clone the repository:

```sh
git clone https://github.com/sakuraiyuta/kaoiro-client.web
cd kaoiro-client.web
```

## Try it

```sh
corepack enable
pnpm install
KAOIRO_SERVER_ORIGIN=https://kaoiro.example.org pnpm dev
```

This serves the standalone client on `http://localhost:5173`. The server has to
allow that address in `KAOIRO_TRUSTED_WEB_ORIGINS`. To serve it to others, read
[deployment](docs/guides/deployment.md): the client is a set of static files
with an origin and headers of its own.

## How it works

The client is a static page in TypeScript and Svelte 5. See
[ADR-0006](docs/adr/0006-svelte-5.md).
The standalone build uses the device flow. The build for the server uses the
server's session cookie instead. Both speak the
[server protocol](docs/specs/connection.md) over one WebSocket. The client has
no server of its own.

Agents can provide [read-only panels](docs/specs/panels.md) in the
[A2UI](https://a2ui.org/) format, from a small catalog the server owns
([ADR-0001](docs/adr/0001-a2ui-wire-format-own-catalog.md)). They cannot send
code. The order of what comes is in the [roadmap](docs/plans/roadmap.md).

See [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt) for third-party notices,
licenses and sign-in marks.

[delivery-policy]: docs/specs/delivery-policy.md
[clear-logs]: docs/specs/session-history.md#clearing-earlier-logs
[restore-agents]: docs/specs/restoring-agents.md

## Documentation

| Topic | Read |
|---|---|
| Client features | [Features](docs/features.md) |
| Build and serve | [Deployment](docs/guides/deployment.md) |
| Develop | [Development guide](docs/guides/development.md) |
| Design | [Design principles](docs/guides/design.md) |
| Contribute | [Contributing](CONTRIBUTING.md) |
| Report a vulnerability | [Security](SECURITY.md) |
| Decisions | [ADRs](docs/adr/) |
| Find anything else | [docs/README.md](docs/README.md) |

## License

[MIT](LICENSE)

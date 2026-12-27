---
title: Connection
description: Login, the connection to the kaoiro server, the state built from its events, and how requests report their outcome.
status: draft
last_updated: 2026-12-27
related_adrs: [2, 7]
---

# Connection

The contracts are those of the kaoiro repository, at the revision named in
[protocol revision](#protocol-revision). This document says what the client does
with them.

## Login

The [device flow](https://github.com/sakuraiyuta/kaoiro/blob/develop/docs/reference/protocol/device-authorization.md#web-clients)
with `client_id` `kaoiro-client-ng`.

| State | What the person sees | Next |
|-------|----------------------|------|
| Logged out | A button, and the choice to stay logged in on this browser | Requesting |
| Waiting | The user code, a link to the approval page, the remaining time, and the sentence "Approve only if the page shows the same code" | Logged in, denied, expired |
| Failed | The reason in words, and the button again | Requesting |
| Logged in | The desks, and `provider:uid` in the settings | Logged out |

- The client never opens the approval page by itself.
- Polling waits `interval` seconds, and five more after each `slow_down`. A network
  failure during polling is retried at the next interval until the code expires.
- Leaving the login stops the polling.
- The token is refreshed once half of its lifetime has passed, one refresh at a
  time. Below twelve hours of remaining life the client says that a new approval
  will be needed. A failed refresh other than 401 is tried again later.
- A 401 with `error="invalid_token"` ends the login: the token is deleted, the
  connection closed, drafts stay.
- Logging out deletes the token from both storages. Other tabs of the browser that
  used the kept token log out as well.
- The token never goes into a URL, a log or an error message.

## Connection

One object owns the whole life of a connection. **A socket is never reused**: each
attempt fetches a new ticket and builds a new socket, channel and state.

```mermaid
stateDiagram-v2
  [*] --> Connecting
  Connecting --> Live: joined and first snapshot
  Connecting --> Waiting: any failure
  Live --> Waiting: closed, error or heartbeat lost
  Waiting --> Connecting: delay over, online, or visible again
  Connecting --> LoggedOut: 401
  Live --> LoggedOut: log out
```

- The delays are 1, 2, 5, 10 and then 30 seconds, each with up to 30 % added at
  random. They start again after 30 seconds of being live.
- An attempt that is not live within 20 seconds counts as failed.
- Coming back to a page that was hidden for a minute or longer replaces the
  connection, because a sleeping computer can hide its loss.
- The automatic reconnect and rejoin of the Phoenix client are not used.
- Events of an attempt that was given up are ignored.
- The join declares the client's name and version
  ([connected clients](https://github.com/sakuraiyuta/kaoiro/blob/develop/docs/reference/protocol/channels.md#connected-clients)).

## State

- The state is a plain value, changed only by pure functions of the state and one
  event. It does not depend on Svelte or on the socket.
- Every attempt starts with an empty state. While it is not live, the view keeps
  the last live state, marked with the time it was current. When the attempt is
  live, its state replaces the old one as a whole. Nothing is merged across
  connections; what the server no longer has is gone.
- Within a connection, a live envelope that arrives before the history is merged
  with it. A transcript entry is identified as the bundled dashboard does it, and
  ordered by time, then sequence.
- Each event is checked at the entry. A malformed event, or a malformed row of a
  map or list, is dropped and counted; it never stops the others. Unknown events
  and fields are ignored.
- *Unknown is not empty.* Rooms, matters, markers and status lines each have the
  state "not received", and matters also "unavailable". An incomplete snapshot is
  marked as such.

## Requests

A request ends in one of three ways, and the caller has to treat each:

| Outcome | Meaning |
|---------|---------|
| Done | The server replied `ok` |
| Refused | The server replied with a reason. Nothing happened |
| Unconfirmed | Sent, and no reply came in time or the connection ended. It may have happened |

- A request made while not live is refused with `not_connected` and is not sent.
- **No request is ever repeated or queued by the client.**
- `ok` to an instruction means that it was passed on, not that the agent read it.

## Roles

A viewer receives less from the server. The client takes the role of an operator
as given when the join reply has the capability `action_marker`; without it, it
shows no control that changes anything. The server decides in any case.

## Persona images

Loaded with the token, shown as `blob:` URLs, held once per URL for the life of the
login, with the parameters the contract asks for. If an image is missing, the
`idle` image is used, then the initial of the name.

## Security

- The build writes a content security policy into the page: nothing by default,
  own scripts and styles, `blob:` images, and connections to the kaoiro server
  only. The deployment guide adds the headers that a page cannot set itself.
- Text from agents is untrusted. Markdown is turned into HTML and sanitised; links
  open only `http`, `https` and `mailto`, in a new page without opener or referrer.
  No image, frame, form, style or script comes from such a text.

## Protocol revision

kaoiro `2515afa66d732bf8b0a5ae73b9e764fe995fdf14` (2026-12-27). The types the client
uses are its own and cover only what it reads.

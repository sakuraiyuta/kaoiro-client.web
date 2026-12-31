---
title: Connection
description: Login, the connection to the kaoiro server, the state built from its events, and how requests report their outcome.
status: draft
last_updated: 2027-01-01
related_adrs: [2, 7, 9]
---

# Connection

Proposed for the first co-hosted release.

The contracts are those of the kaoiro repository, at the revision named in
[protocol revision](#protocol-revision). This document says what the client does
with them. "Operator" includes the role `admin`.

## Login

The [build and hosting mode](#build-and-target-selection) fixes which of the
following flows the page uses. The server is the authority for login, role
and expiry in both modes.

### On the kaoiro server's origin

| State | Page behaviour |
|-------|----------------|
| Opening | Probe the cookie with `GET /session/ticket` and read `GET /session/auth-methods` from the same origin. Display a checking state until the ticket outcome is known. |
| Signed out | Show only the OAuth providers and shared-token form the server reports. In standalone mode tell the person to open the trial from its launcher. With no methods configured, say that the server offers no login. |
| Refused | Show an invalid-token message for a rejected typed token, or localised copy for the server's known OAuth error code. Let the person try again. |
| No usable answer | Show an unavailable state and retry action. A timeout, 5xx, malformed response or missing endpoint is a connection or deployment error. |
| Signed in | Show the desks after the join. The join controls what viewers can see and do. |
| Ended | Clear the login's workspace and show the sign-in methods with a message that the session ended. |

- The token form sends `POST /session/new` as JSON with the token in the
  body, clears the field, and fetches a ticket after 204. Cookie requests
  use same-origin credentials and reject redirects, and carry no
  `Authorization` header. Existing `/?token=…` links still go through the
  server's root exchange. The SPA neither reads nor forwards a token query.
- OAuth is a top-level navigation to the server's `/auth/:provider?client=ng`
  for a supported provider listed by the server. Show only
  `provider_error`, `not_allowed` and `invalid_state` from the returned
  `auth_error` value, using a generic failure for other values. Scrub the
  parameter with history replacement. No callback URL or provider URL
  comes from a link into the client. The two clients share one pending
  OAuth state in the cookie. When another tab starts a newer OAuth
  request first, a stale callback can fail and the person can retry.
- The trial opens the existing single-use `/?launch_ticket=…` URL. The
  server redeems it and removes the credential in the redirect before the
  SPA starts. The page uses that cookie like any other cookie session. With
  an invalid or spent URL and no usable cookie, show the launcher
  instruction. An already valid session is kept. See
  [kaoiro ADR-0085](https://github.com/sakuraiyuta/kaoiro/blob/1027267cb08b417b7ebe5af274205a48263e8781/docs/adr/0085-standalone-trial.md).
- The browser holds the HttpOnly session cookie. The page holds a ticket
  only for its current socket attempt and never saves it. Every reconnect
  obtains a new ticket from the cookie. The optional opaque `user` in the
  response can detect an OAuth account change. It is never a display name
  or proof of role, and is absent for a shared-token login. The page shows
  a generic signed-in label without a user name. It offers no device code
  or stay-signed-in checkbox in this mode.
- The session slides with `GET /session/refresh` on entry and every twelve
  hours while open, as on the dashboard. A current ticket or refresh 401
  ends the local login. The server enforces the three-day sliding cookie
  and the absolute thirty-day end of the login. A failed network call does
  not end it. Revalidate when a suspended or cached page returns and
  reconnect with a fresh ticket. When the client revalidates a returning
  page or rejoins with the shared cookie, withhold the prior workspace
  until the current join and snapshot establish the new view. Cookie and
  ticket requests work on configured HTTPS and plain HTTP deployments.
- Persona lists, sprite files and operator-only details also use the
  same-origin cookie. Accept only the existing relative manifest file
  paths under `/personas/`, bound to the server origin. Blob URLs and
  other results belong to the current login. Recheck roles on a fresh
  join. The server still checks each HTTP or channel operation.

#### Cookie logout and other tabs

The confirmation says that signing out affects the dashboard and this
client in this browser. Discard workspace, drafts and cached images, abort
in-flight page work, stop refresh/reconnect and clear remembered launch
directories on the initiating ng page. Send the dashboard's
`BroadcastChannel("kaoiro-logout")` notification before `DELETE /session`
and again after a 204. Every cookie-mode ng tab listens before it probes the
cookie, tears down its login on receipt, and stops automatic reconnect until
a new login or explicit page entry. Device-mode tabs use their existing
logout handling. Every async continuation checks its login and attempt
before applying a result. This includes a late ticket, image, join or 401.

The server clears the cookie, ends its push lease and disconnects sockets
for the credential. This can briefly disconnect another browser or a
device using the same identity. A different browser with a valid login can
reconnect. An expired login does not disconnect another valid login of the
same identity. When the logout request cannot be confirmed, clear local
state and say that the shared logout could not be confirmed. Reconnect and
return-to-page probes cover tabs which missed the broadcast or have no
BroadcastChannel support.

The current server stores the session in the cookie. Ignoring a late
response in JavaScript protects page state, while a response that carries
`Set-Cookie` can still update the browser cookie. Check a refresh in one
client overlapping logout in the other with the real server, including a
fresh reload. The design inherits this server boundary. If a delayed
refresh restores the cookie, close that gap as a separate server decision
before switching the default client. A tab check alone does not prove the
cookie was cleared.

### On a separate origin

The [device flow for web clients](https://github.com/sakuraiyuta/kaoiro/blob/2515afa66d732bf8b0a5ae73b9e764fe995fdf14/docs/reference/protocol/device-authorization.md#web-clients)
with `client_id` `kaoiro-client-ng`.

| State | What the person sees | Next |
|-------|----------------------|------|
| Logged out | A button, and the choice to stay logged in on this browser | Requesting |
| Waiting | The user code, the remaining time, and the link to the approval page with this before it: "Approve only a login that you started just now yourself, and only if the page shows the same code" | Logged in, denied, expired |
| Failed | The reason in words, and the button again | Requesting |
| Logged in | The desks, and `provider:uid` | Logged out |

- The client never opens the approval page by itself. The link has to lead to the
  kaoiro server the build names.
- The choice to stay logged in says that such a login can last up to 30 days, and
  that the server's operator has to be asked if the device is lost.
- The two `POST` requests are plain forms without added headers. Requests with the
  token use `Authorization` and `GET`, also `PUT` and `DELETE` for
  [Web Push](closed-notifications.md). None sends credentials of the browser.
- Polling waits `interval` seconds, and five more after each `slow_down`. A network
  failure during polling is retried at the next interval until the code expires.
  `invalid_grant` ends the attempt, also when the answer to an earlier poll was lost.
- Leaving the login stops the polling.
- The token is refreshed once half of its lifetime has passed, or earlier for a
  push registration that needs a fresh token. Only the refreshing page renews an
  existing registration, even while hidden, except on refresh for PUT itself.
  Below twelve hours of
  remaining life the client says that a new approval will be needed. A failed refresh
  is tried again later.
- The token never goes into a URL, a log or an error message.
- A page whose origin the server does not list cannot read any answer. The browser
  does not tell this apart from a dead network, so the message names both.

### The life of a login

Every approval makes a login with an identifier of its own. A refresh keeps it.

- **An answer counts only for the login it was asked for.** A poll, refresh or ticket
  that arrives after a logout or for an earlier token changes nothing. An image belongs
  to the login and not to one token; it is dropped after a logout. A 401
  counts only if the request used the current token of this page and the answer names
  `invalid_token`; any other 401 is a failure like others. **It logs out this page
  only**, because another tab may hold a newer token of the same login.
- **The end of a login ends everything that belongs to it**: the socket, open
  requests, the state, images and drafts. The next login starts empty, also for the
  same person.

A login is stored in the tab or, if the person chose that, in the browser. Tabs share the
browser's storage without an order between a read and a later write, so **no write
depends on something read before**:

| Record in the browser | Written by | Removed by |
|-----------------------|------------|------------|
| `login.<id>`: the token and its times | The approval, and each refresh of this login | The logout, every page that finds the login ended, and any page 31 days after the approval |
| `ended.<id>` | The logout by the person, and nothing else | Any page, 31 days later, when no token of it can be valid |

- A login with an `ended` record is over, whatever `login.<id>` says. A late refresh can
  write its own `login.<id>` again but never touches `ended.<id>` or another login, so it
  neither brings a login back nor harms a newer one.
- When the person logs out of a kept login, every kept login found in the browser ends.
  Logging out of a login of the tab ends only that one.
- A page looks for a login in the tab first, then takes the kept login that is neither
  ended nor expired and was approved last. After that it stays with its login. It logs
  out when that login gets an `ended` record or its record disappears, without ending
  any other login, and takes the newer token when another tab refreshed it.
- If the browser refuses to write `ended.<id>`, the page logs out and says that the logout
  of the other tabs is not certain.
- A page that was logged out by a 401 leaves the kept record as it is. A reload tries
  the record again.
- The logout button says which login it ends. For a login of the tab it says that it
  logs out. For a kept one it says that it ends the login saved in this browser: a
  login that only another tab holds goes on.

### What a logout does, and what it does not

**A logout removes this browser's copy of the login without revoking it.**
The server keeps no list of tokens. Kept logout also stops Web Push locally,
keeping consent, and tries to delete the registration without waiting for it.
A copy of a token
stays valid for three days after it was issued or last refreshed, and refreshing it
keeps that up until thirty days after the first token of the login was issued. One
token cannot be revoked by itself. What can be done instead is in the guide:
[a lost device](../guides/deployment.md#a-lost-device).

The tab in which the person presses the logout button also removes, at once, the
directories remembered for all hosts, which name paths on those machines. It does so
for a login of the tab too. Other tabs remove nothing, and neither does a login that
ends in another way, such as a refused token. Another login that goes on in this
browser remembers the directory of a start of its own when that [request](#requests)
ends as done or unconfirmed: if that is after this removal, the directory is
remembered again, even if it was chosen and sent before. Nothing is promised where
the browser refuses its storage, or against a write of another tab at the same
moment. The choices about how things are shown stay (the two orders, the language,
the notification switch, the [custom CSS](own-css.md)), and so does the `ended` record, which the logout itself needs.

## Connection

Both modes use the same ticket-to-channel lifecycle. In the diagram,
a refusal of the current credential is a cookie 401 or a device-mode
`invalid_token` response, as specified above.

One object owns the whole life of a connection. **A socket is never reused**: each
attempt fetches a new ticket and builds a new socket, channel and state.

```mermaid
stateDiagram-v2
  [*] --> Connecting
  Connecting --> Live: joined and the start is there
  Connecting --> Waiting: any failure
  Live --> Waiting: closed, error or heartbeat lost
  Waiting --> Connecting: delay over, online, or visible again
  Connecting --> LoggedOut: current credential is refused
  Connecting --> LoggedOut: log out
  Waiting --> LoggedOut: log out
  Live --> LoggedOut: log out
```

- The delays are 1, 2, 5, 10 and then 30 seconds, each with up to 30 % added at
  random. They start again after 30 seconds of being live.
- An attempt is live when the join was accepted **and** the start has arrived: a
  well-formed `snapshot` with the agents, the list of rooms, and, where the join reply
  has the capability, the history (`action_marker`), the open matters (`matters`) and
  the questions for later (`operator_questions`). Each only has to be there:
  "unavailable" counts, and so does a list that the server cut or that lost a malformed
  row.
- The rest of the start may never come, and nothing promises the list of rooms. So an
  attempt waits 20 seconds for the join and the `snapshot`, and when both are there, one
  second for the rest instead. When the first wait runs out, the attempt counts as
  failed; when the second does, it is live with what is there. Nothing that arrives
  meanwhile makes a wait longer.
- The handlers are registered before the join. An attempt is given up completely
  before the next one starts: its timers, its transport, and each open request, which
  ends once as unconfirmed.
- Coming back to a page that was hidden for a minute or longer replaces the
  connection, because a sleeping computer can hide its loss.
- The client speaks version 2 of the Phoenix Channels protocol itself: one join, requests
  with their replies, and a heartbeat every 30 seconds, whose missing answer ends the
  connection. The Phoenix client is not used, because its sockets reconnect by
  themselves with an old ticket when a page is restored.
- Events of an attempt that was given up are ignored.
- The join declares the client's name and version
  ([connected clients](https://github.com/sakuraiyuta/kaoiro/blob/2515afa66d732bf8b0a5ae73b9e764fe995fdf14/docs/reference/protocol/channels.md#connected-clients)).
  Each join also declares [support for drawing panels](panels.md#connection)
  with `features: ["panels.v1", "panels.v2"]`, before the server replies with its capabilities.

## State

- The state is a plain value, changed only by pure functions of the state and one
  event. It does not depend on Svelte or on the socket.
- Every attempt starts with an empty state. While it is not live, the view keeps
  the last live state, marked with the time it was current. When the attempt is
  live, its state replaces the old one as a whole. Nothing is merged across
  connections; what the server no longer has is gone. The
  [state sheets](state-sheets.md#the-life-of-what-is-kept) are not kept that way: they
  go when the connection ends.
- When a join reply lacks a capability that the shown state had, that state is dropped
  at once, before the new one arrives.
- Each event is checked at the entry. A malformed event, or a malformed row of a
  map or list, is dropped and counted; it never stops the others. Unknown events
  and fields are ignored. [Panels](panels.md#two-lists-on-one-sheet) specify
  the exceptions to counting for their lists and change events.
- The latest state of an agent is its last state envelope, in the order received.
  Replies, logs, messages, tasks and results of requests never replace it.
- *Unknown is not empty.* Rooms, matters, marks, status lines and
  [questions for later](later-questions.md#the-list-of-questions) arrive on their own
  and may never come. A connection can be live without them ([above](#connection)).
  Each is "not received" until it does, "not offered" when the join reply lacks its
  capability, and marked when the server cut it. A missing membership means that the
  room is not known, not the lobby.
- Matters have a fourth case: the server can say at any time that they are
  *unavailable*. The open matters shown before are then dropped, and the view says
  "unavailable" and offers no action on them until a list arrives again.
- A status line is replaced only by one with a newer `(updated_at, seq)`; a cleared
  line is such a line too.

### Transcripts

There is one transcript for each agent, as in the server's `history`.

- A live message between agents goes to the sender and the receiver. A row of
  `history` or of `history_replay_envelope` goes to the agent it names, and to nobody
  else.
- `history` is the start of all transcripts. The server sends it before any other event
  about them, and it contains what the server keeps until then. Such events are ignored
  before it. An entry is identified and ordered as the bundled dashboard does it.
- `history_reset` empties the transcript of one agent; the replay fills it again.
  `history_cleared` keeps the entries of the named session, without the messages
  between agents up to the watermark. A session reset with mode `clear` leaves its
  own divider and no other. `agent_deleted` removes everything of the agent.
- The watermark of an agent hides **live** messages between agents only, up to and
  including its time. Rows of `history` and of a replay were already selected by the
  server and are shown whatever their time. Other entries are never compared with it.
- A cut history says that older entries are missing.
- The newest 1,000 entries of each agent are kept.

## Requests

| Outcome | Meaning |
|---------|---------|
| Done | The server replied `ok` |
| Refused | The server replied with a reason, and nothing happened. A refused [start of an agent](starting-agents.md#after-a-start) can leave an entry behind |
| Unconfirmed | It may have happened: no reply in time, the connection ended, or the server says itself that it does not know (`matter_change_unconfirmed`, `question_change_unconfirmed`, `room_change_unconfirmed` except for a start, which was then not passed on to the host, `rooms_unavailable` when creating, renaming or deleting a desk, moving an agent or setting or clearing a lead (memory stays unchanged but the write may surface after a server restart), `action_marker_unavailable` when clearing a mark, `persistence_failed` for a [permission](agent-permissions.md#what-is-said-about-the-own-request)) |

The refusals of the [deletion of an agent](changing-agents.md#delete) have a table of their own
there, which alone says what each of them means.

- A request made while not live is refused with `not_connected` and is not sent.
- **No request is ever repeated or queued by the client.**
- **What the server pushes is changed only by its pushes**: the state of the agents, the
  open matters, rooms and memberships, marks, status lines, questions for later. A reply never changes
  these views, and the client never changes them in advance. The one exception is the `ok` to
  the deletion of an agent: it counts like `agent_deleted`, so that nothing is offered for the
  agent in between.
- A reply to a question for data (closed matters, a preview, a status line in full)
  fills the view that asked, if that view still asks for the same thing on the same
  connection. The numbers in the reply to a move or a deletion are shown as its
  result.
- After an unconfirmed change the client reconnects, once for all changes of the affected
  connection and not if that is already replaced or lost, says that the change may or may
  not have happened, and shows what the server then has: for a matter the open ones
  and the closed ones of that room, for a room the memberships. A save can still
  arrive after that, so the note stays until the person closes it.
  [Resetting a desk](resetting-a-desk.md#the-result) does this later, and in its dialog.

`ok` does not mean the same everywhere:

| Request | `ok` means | The result shows in |
|---------|------------|---------------------|
| Instruction, interrupt, model, effort | Passed on to the agent's computer | The transcript and the state of the agent |
| Answer to a permission or question | Passed on. It can come too late | The request disappears from the state of the agent |
| [Changing or reapplying permissions](permission-recovery.md#reapplying) | Accepted, with a new revision | The agent's permission report |
| Start, restore, stop of an agent | Passed on to its host | The state of the agent, and what the host reports ([starting agents](starting-agents.md#what-is-known-after-a-request)) |
| Reading the models of an engine | Passed on to the host | The models in the list of the hosts; a failure in `catalog_result` ([starting agents](starting-agents.md#the-models-of-an-engine)) |
| Name of an agent | Saved | The directory, and the state of the agent |
| Deletion of an agent | Deleted | `agent_deleted` |
| Session reset | Accepted | `session_reset_completed` or `session_reset_failed`; without either, unknown |
| [Closing a conversation between agents](agent-conversations.md#closing-one) | Closed | The list of the conversations, which is read again. The confirmation itself shows a refusal or an unconfirmed result |
| Matter, room, mark | Saved | The next snapshot |

## Roles and capabilities

Each control needs the capability of the current join reply that names it: `matters`,
`action_marker_clear`, and `operator_questions` and `operator_question_exchanges` for
[questions for later](later-questions.md#what-the-server-offers). The controls without a capability of their own are shown when
the reply has `action_marker`, which only operators receive. A connection after
a change of the role starts with the new reply and an empty state, so nothing of the
old role stays. The server decides in any case.

## Persona images

Loaded with the login's credential, shown as `blob:` URLs, held once per URL for the life of the
login and released with it, with the parameters the contract asks for. If an image is missing, the
`idle` image is used, then the initial of the name.

While the image of a new state is being read, a face keeps the one that it shows; the word of the state changes at once.
The same holds when the persona stays and gets other images. When the reading ends, also without an image, the order
above applies again. A face that is given a persona with another id, also one with the same images, or whose image was
released, keeps nothing. The first image of a face can still come after the initial.

## Security

- For the server bundle the server sends the
  [content security policy](#what-a-server-that-ships-this-client-provides),
  including its own WebSocket origin. The separate-origin build writes
  the policy into the page with the exact baked HTTP and WebSocket
  destinations. Its host sends the same policy as a header with
  `frame-ancestors 'none'` added, as in the
  [deployment guide](../guides/deployment.md#host).
- Text from agents is untrusted. Markdown is turned into HTML and sanitised. No image,
  frame, form, style or script comes from such a text, and its links follow the rules
  below. The links that the client makes itself are not concerned.

### Links in agent text

- **Which links stay.** What counts is the `href` as the sanitised HTML holds it. A web
  link is `http://` or `https://` followed by something other than `/`, readable as a
  URL without a base. A mail link is, as a whole, `mailto:` (upper or lower case), a
  local part, `@` and a host, each of one character or more: ASCII letters, digits, `.`
  and `-` in the host; in the local part ASCII letters, digits, `.` and
  ``!$&'*+-/=^_`{|}~`` (the renderer percent-encodes ``^`{|}``, so an address with one
  of these is text). Whether the address is well formed or exists is not judged, and no
  URL parser is asked. Anything else is shown as text, and so is a link that holds no
  character other than white space, with nothing after it. A link that stays opens in a
  new page without opener or referrer.
- **None leads to the kaoiro server or to this client**, since the page that approves a
  login is there. An `http` or `https` address whose `hostname` is that of the server
  or of the page is shown as text. Both names are compared without a final dot, and
  scheme and port do not count, because `http:` leads on to `https:`.
- **After a link stands where it leads**, in an element of its own: the URL's `host`
  (ASCII, lower case, with a port that is not the default, never a user name), or the
  mail address. It is shown in parentheses in the quieter colour, is read as ordinary
  text and is never cut off. The link and this element are each isolated in direction,
  the element left to right, so that no character in the text reorders what it says.
- **It is left out only** if the link holds one piece of plain text and nothing else,
  all of it printable ASCII without spaces (`!` to `~`), and that text begins with
  `scheme://host` as above, followed by nothing, `/`, `?` or `#`; for mail, if that
  text is the address. Whatever is in doubt is shown.
- Neither rule stops a page elsewhere, or a look-alike entry, from leading the person
  to the approval page; against that there are only
  [rules for the person](../guides/deployment.md#rules-for-the-person). Nor does the
  client know other names that lead to the same server.

The server is `kaoiro.example.org` here and the client `desk.example.org`:

| In the text of an agent | Shown | After it |
|-------------------------|-------|----------|
| `[docs](https://docs.example/ref)` | link | `docs.example` |
| `https://docs.example/ref`, `https://docs.example:8443/ref` | link | nothing |
| `https://docs.example:443/ref` | link | `docs.example` |
| `HTTPS://Docs.example./ref` | link | `docs.example.` |
| `https://name@docs.example/ref` | link | `docs.example` |
| `https://bücher.example/` | link | `xn--bcher-kva.example` |
| `https://docs.example/ü` | link | `docs.example` |
| `[https://docs.example/](https://other.example/)` | link | `other.example` |
| `[https://docs.example/ more](https://docs.example/)` | link | `docs.example` |
| `[**https://docs.example/**](https://docs.example/)`, a line break in the link | link | `docs.example` |
| `[](https://docs.example/)`, `[ ](https://docs.example/)` | text | nothing |
| `[x](https://kaoiro.example.org@other.example/)` | link | `other.example` |
| `[x](https://KAOIRO.example.org./device)`, `[x](http://kaoiro.example.org:8080/)` | text | nothing |
| `https://desk.example.org/` | text | nothing |
| `[x](//docs.example/ref)`, `[x](/ref)`, `[x](https:ref)` | text | nothing |
| `[x](https://[2001:db8::1]/)`, `[x](https://docs.example\a)` | text | nothing |
| `a@b.example` | link | nothing |
| `[mail](mailto:a@b.example)` | link | `a@b.example` |
| `[mail](mailto:a..b@c.example)` | link | `a..b@c.example` |
| `[x](<mailto:"a b"@c.example>)` | text | nothing |
| `[x](mailto:a@b.example?subject=hi)`, `[x](mailto:a@b.example,c@b.example)` | text | nothing |
| `[x](mailto:?to=a@b.example)`, `[x](mailto:a%40b.example)` | text | nothing |

## Build and target selection

The server-bundle target (`pnpm build:bundle`) is built once per ng version
with no server origin and can be served by any compatible kaoiro server. The
[separate-origin deployment](../guides/deployment.md) retains its
`KAOIRO_SERVER_ORIGIN` build and configuration. Select the target at build
time. The target determines the login flow throughout the page and worker.
Reject a supplied server origin for the server bundle and reject a
missing or invalid one for the device build.
The server bundle uses the actual document origin for cookie HTTP and its
corresponding `ws:` or `wss:` origin for the socket. The separate-origin
build uses its exact compiled origin and omits cookies. A bundle served without the required same-origin API reports a
deployment error. Query, fragment, local storage,
message, referrer, server availability and redirects never select the mode
or set the connection address. No probe falls back to the other mode.

| Surface in the checked-in source | Server-bundle change |
|-----------------------------------|----------------------|
| `vite.config.ts`, `src/config.ts`, `index.html` | Emit a fixed cookie mode and a relative asset base for the bundle. Resolve the icon, Vite entries, chunk imports and the injected hashed own-CSS head script inside the client directory. The server supplies the bundle's CSP header. Preserve the separate build's baked origin and page CSP. |
| `src/app.svelte.ts`, `src/auth/api.ts`, `src/auth/session.ts`, `src/personas.svelte.ts`, `src/protocol/channel.ts` | Select the cookie session adapter at composition, keep HTTP APIs at the server root, and select the socket at `/client/websocket` with the existing Phoenix transport. Persona requests share that adapter and validate their paths. |
| `src/ui/markdown.ts` | Use the resolved server hostname and the page hostname in the existing host block. Apply the same canonicalisation, including case, final dots, scheme and port handling, and keep the sanitiser and destination labels. In cookie mode both names denote the serving host. |
| `src/ui/WaitingList.svelte`, `PermissionCard.svelte`, `AgentPermission.svelte`, `Notes.svelte` | Use the legacy dashboard's explicit entry `/index.html` at the server, while it is offered, so delegating a missing action there still works when `/` selects ng. Keep the device verification URL check bound to the compiled origin. |
| `vite.config.ts`, `src/notifier.svelte.ts`, `src/notifications.ts`, `src/push.svelte.ts`, `src/auth/enrollment.ts`, `src/auth/push.ts` | The device build and its worker use the same compiled origin, including wait lookup, record ownership and page messages. The first server bundle does not emit or register that worker and does not use the bearer push controller. |

### Coexistence and existing deployments

- Keep the `kaoiro-client-ng.*` namespace for ng preferences and per-tab
  navigation. Keep bearer login records in their existing keys and read
  them only in device mode. Cookie mode uses neither a saved token nor the
  device enrolment database (`kaoiro-push`). Dashboard state stays in its
  existing storage. A path on the same origin does not isolate storage or
  the cookie.
- During initial coexistence the dashboard owns system notifications and
  Web Push for that server origin, including established subscriptions.
  ng shows waiting items in the page. It does not request OS notification
  permission, register, adopt or remove a worker, or make push
  subscriptions. Keep the dashboard worker at
  `/notification-worker/sw.js` with scope `/notification-worker/`.
  A future ng worker would need its own `/ng/` scope and a reviewed change
  of notification ownership, including existing subscriptions and a path
  back to the dashboard. Decide and verify that handoff before making ng
  the default.
- Separate device deployments keep the same host, build input, storage
  keys, client ID, worker URL `/notifications.js` and scope `/`. Rehost
  an update at the same origin with its matching CSP as before. A saved
  login and its subscription remain usable within their existing lives.
  Moving to the bundled page uses the server cookie. The two origins do
  not copy tokens, settings, or subscriptions. A person can receive
  separate notifications when they keep both origins subscribed.

## What a server that ships this client provides

This is the boundary with
[kaoiro issue 2212](https://github.com/sakuraiyuta/kaoiro/issues/2212).
The companion server change supplies these pieces. The ng release supplies
the files and identity in the first item.

1. Consume `kaoiro-client-ng-<version>.tar.gz` from the fixed GitHub release
   tag `v<version>`, with `kaoiro-client-ng-<version>.tar.gz.sha256` as the
   published checksum (one SHA-256 digest and the archive basename). The
   archive root contains `index.html`, `icon.svg`,
   `assets/` (content-hashed JavaScript and CSS, including the CSS head
   script), `build-info.json`, `LICENSE` and `THIRD-PARTY-NOTICES.txt`.
   There is no enclosing `dist/` directory. The build-info fields are
   `version` (the package version, without `v`) and `revision` (full
   lowercase Git commit SHA). The tag, archive version, manifest, UI and
   channel declaration must agree. The ng release collects the licences and
   notices of code shipped in the built assets, including the bundled
   runtime, from its pinned build. The server pins both the version and
   archive SHA-256 in source and aborts before using bytes that fail the
   pin or expected archive layout. Allow only the named root files and
   regular assets under `assets/`, with no links or paths outside that
   layout. Use the same verified input for regular and trial images and include the ng notices in the distributed notices.
2. Serve the embedded files under `/ng/`. Redirect `/ng` to the fixed
   `/ng/` path and serve that entry from the archived `index.html`. Keep
   `/index.html`, `/assets/`, and `/notification-worker/` assigned to
   the current dashboard. The ng entry is revalidated on each use and
   content-hashed assets can be immutable. An unknown asset returns 404.
   Serve the built files byte for byte, including via a checkout-based
   dev setup using the same mount.
3. Set the ng entry's CSP before static delivery, including through the
   proxy: `default-src 'none'`, own scripts and styles, `img-src 'self' blob:`,
   `connect-src 'self'` plus the corresponding explicitly allowed same-host
   WebSocket origin from the server's configured origin logic,
   `base-uri 'none'`, `form-action 'none'`, and
   `frame-ancestors 'none'`. Retain the server's other browser headers,
   and the dashboard's and device page's separate policies. Use the
   [configured-origin logic](https://github.com/sakuraiyuta/kaoiro/blob/1027267cb08b417b7ebe5af274205a48263e8781/server/lib/kaoiro_server_web/security_headers.ex)
   so request headers do not become CSP sources. Proxies must not add a
   second policy that blocks ng's images or socket. Serve no ng worker
   header that widens a service-worker scope.
4. Keep the existing root cookie API and WebSocket, including JSON-only
   token exchange, established OAuth protection during root token
   exchange, absolute lifetime and server role checks. The plain-HTTP
   image must retain its non-Secure cookie and matching HTTP/WS settings.
   Keep the trial ticket's one-time exchange, failure behaviour and
   no-store response. After exchange, `RootRedirect` selects the
   deployment's configured entry with no credential in the destination.
   The first coexistence release keeps the dashboard as the default.
5. For OAuth, accept a fixed `client=ng` selector on the start request
   when ng is served. An ordinary dashboard start keeps its dashboard
   destination while that client is served. `device=1` takes precedence
   and preserves the existing resume parameters and approval routes.
   Persist the selected enum with the existing OAuth state and provider
   binding. Success and known failures redirect to that target's fixed
   local entry. Ignore a callback-supplied target. With no usable stored
   target, or if the selected client has been disabled, use the
   configured default entry or the existing expired-device path on
   approval-only servers. Give each co-hosted client a link to the other.
   Server selection changes entry routing and does not reinterpret a
   cookie or change persistent server data.
6. The client displays the ng version baked into its assets separately
   from the server's `build_version` from same-origin `/api/health`.
   Show both in the client's connection details. If health cannot be
   read, show the server version as unavailable.
   The pair is diagnostic information. A version is never a substitute
   for a join capability. This change does not require broadening CORS
   for health or changing existing device-mode requests.

## Review and verification

[Issue 34](https://github.com/sakuraiyuta/kaoiro-client-ng/issues/34) is
class L. The changes affect what the operator sees and touch the
authentication, release and public-output safety boundaries.

| Classification surface | Scope |
|------------------------|-------|
| Protocol | New agreement with the server for root selection, OAuth return and hosted files. No change to Phoenix channel messages or cookie API shapes. |
| Schema | New release metadata file. No saved-data schema or migration. |
| Permissions and authentication | New cookie-capable UI in the existing server trust boundary. The server continues to enforce credential, role, origin and lifetime. |
| Release and deployment | Public static asset, version and digest pin, serving path, headers, and inclusion in regular and trial images. |
| Shared fixtures and harness | Real-server compatibility test in the companion repo. Use the existing client and server verification paths. |
| Dependency lock | The planned design requires no new runtime dependency or dependency pin change. |

Concurrent tabs share browser cookies. Browser policy, configured proxy
origins, release publication and asset identity are external assumptions.
The expected implementation exceeds 200 changed lines across auth,
build, tests and docs. The design itself only changes this spec and its
ADR. Keep the channel contract, provider configurations, identity stores
and roles in scope only as existing interfaces. Client parity, push
ownership transfer, switching the default, removing the legacy dashboard,
public publication and deployment are separate steps.

The fixed source baseline for this design is client
`db0efec6cfaba61fd2b84cf685cfa253f97d5965` and server
`1027267cb08b417b7ebe5af274205a48263e8781`. The routes and build settings
above were read at those revisions. A local Chrome 157 fixture served
a relative script at `/ng/assets/`, read an HttpOnly root cookie on a
same-origin HTTP request, and applied the CSSOM stylesheet under the
proposed script and style restrictions. The blob image loaded with
`blob:` in `img-src` and was blocked without it. This fixture did
not exercise either application. Verify the proposed behaviour on a
disposable server and browser before publishing a release or selecting ng by
default. Release CI should exercise the packaged candidate before upload,
with test credentials and a disposable OAuth provider or the server's
existing callback test seam. Leave production settings and user data
untouched.

| Check through the real entry point | Failure or negative control |
|------------------------------------|-----------------------------|
| Use the same archive bytes on two different configured origins. Open `/ng`, load icon, code, styles and a persona image, and join a real server from HTTPS through its proxy and direct HTTP. Cover both the trial loopback address and a non-loopback HTTP endpoint. | Vary URL query and fragment, referrer and saved data toward another origin and observe every network target. Block the image or socket source in a test policy and verify the corresponding load fails. Check the dashboard's unchanged policy and that missing ng assets return 404. |
| Exercise OAuth success and known errors from ng and the dashboard, then the device approval OAuth redirect and resume. Exercise token form, legacy token URL and an issued trial launch URL. | Reject bad OAuth state, nonlocal target values, cross-origin token submission and an invalid token. Redeem a trial URL twice in fresh contexts, check the first cookie role, the second refusal and no secret in the redirect. Verify a valid current cookie survives the trial visit and that failed redemption cannot fall through to a shared token. |
| Reopen and refresh a session, join as viewer and operator, logout in each client with both open, and reconnect a separate browser that still has a valid cookie. Observe quiet and suspended tabs as well as a fresh reload. | Delay a ticket, image and join past logout. Delay a server refresh response that carries `Set-Cookie` past logout and inspect a new request in the browser. Test an expired or revoked session and a direct operator request from a viewer. Test a timed-out logout and a delivered logout without tab messaging. |
| Install the preserved device build over an existing device deployment on the same client origin, with a valid kept login and worker subscription. Exercise code approval, refresh and notifications. Also open both server clients with an existing dashboard subscription. | A foreign verification link is refused. No cookie is sent by the external client. An attempt to change target by link does not change traffic. Verify ng has no second registration, permission prompt or push PUT when co-hosted. |
| Build regular and trial images from the candidate archive, validate the manifest, UI and channel identities and inspect the notices and release bytes. | Corrupt the archive against the independent pin, mismatch the version, remove a required notice or supply an out-of-root entry. Each must fail before packaging. Check that only the expected manifest version and pin enter the image. |

Update the deployment and development guides, README, features, specs
index and notification guidance when this behaviour is implemented.
Use the existing device-approval and lost-device guidance for the
separate build, and document the dashboard notification ownership for
coexistence. Publish instructions only after the relevant gates pass.

## Protocol revision

The existing channel and device contract described here is based on kaoiro
`2515afa66d732bf8b0a5ae73b9e764fe995fdf14` (2026-12-27). The server-bundle
contract proposes the hosting and OAuth changes above against the design
baseline. A spec of a later function names the revision it follows. The
client's types cover what it reads.

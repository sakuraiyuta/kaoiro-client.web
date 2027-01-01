---
title: Connection
description: Login, the connection to the kaoiro server, the state built from its events, and how requests report their outcome.
status: accepted
last_updated: 2027-01-01
related_adrs: [2, 7]
---

# Connection

The contracts are those of the kaoiro repository, at the revision named in
[protocol revision](#protocol-revision). This document says what the client does
with them. "Operator" includes the role `admin`.

The [server bundle](server-bundle.md) spec covers same-origin hosting
and cookie login. The login below is for a device on a separate origin.

## Login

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

One object owns the whole life of a connection. **A socket is never reused**: each
attempt fetches a new ticket and builds a new socket, channel and state.

```mermaid
stateDiagram-v2
  [*] --> Connecting
  Connecting --> Live: joined and the start is there
  Connecting --> Waiting: any failure
  Live --> Waiting: closed, error or heartbeat lost
  Waiting --> Connecting: delay over, online, or visible again
  Connecting --> LoggedOut: current token is invalid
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
- The join declares the client's name, `kaoiro-client.web`, and version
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
  capability, and marked when the server cut it.
- The desk of an agent that the list of rooms does not name is not known if the list was cut, a
  row of it could not be read, or a viewer looks. The whole list of an operator names every agent
  of its time, and the server sends a new one for each change of a desk but none for a start in the
  waiting room. So an agent that it leaves out was started since and sits in the waiting room, as
  in the bundled dashboard. [The reset of a desk](resetting-a-desk.md#what-it-is-about) says so only of
  an agent in the list of the agents, and not of an id that only a conversation names. Two places want the membership itself: [the lead](desk-lead.md) and
  [the mark of a report](desk-sheet.md).
- Matters have a fourth case: the server can say at any time that they are
  *unavailable*. The open matters shown before are then dropped, and the view says
  "unavailable" and offers no action on them until a list arrives again.
- A status line is replaced only by one with a newer `(updated_at, seq)`; a cleared
  line is such a line too.

[Running work](running-work.md) is scoped to the current operator connection.
Its snapshot and live task reports leave the agent's state and session unchanged.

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
| Unconfirmed | It may have happened: no reply in time, the connection ended, or the server says itself that it does not know (`matter_change_unconfirmed`, `question_change_unconfirmed`, `room_change_unconfirmed` except for a start, which was then not passed on to the host, `rooms_unavailable` when creating, renaming or deleting a desk, moving an agent or setting or clearing a lead (memory stays unchanged but the write may surface after a server restart), `action_marker_unavailable` when clearing a mark, `status_line_unavailable` when [erasing status lines or setting how many are kept](status-line-history.md#the-two-questions), `persistence_failed` for a [permission](agent-permissions.md#what-is-said-about-the-own-request)) |

For `set_delivery_policy`, [Unconfirmed](delivery-policy.md#saving) also includes
`policy_unknown` and `persistence_failed`.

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
| [Clearing earlier logs](session-history.md#clearing-earlier-logs) (`clear_history`) | Earlier display logs cleared, keeping those of the session current when the server acts | The confirmation shows completion. The transcript follows `history_cleared` |
| [Changing delivery during a turn](delivery-policy.md#saving) (`set_delivery_policy`) | The new choice was saved and can still be awaiting application | The saved choice and application state come from `delivery_policy_changed` and `get_delivery_policy` |
| [Closing a conversation between agents](agent-conversations.md#closing-one) | Closed | The list of the conversations, which is read again. The confirmation itself shows a refusal or an unconfirmed result |
| Matter, room, mark | Saved | The next snapshot |
| Erasing status lines, how many are kept | Saved | `status_line`, `status_line_settings`. The [question](status-line-history.md#the-two-questions) shows that it was done |

## Roles and capabilities

Each control needs the capability of the current join reply that names it: `matters`,
`action_marker_clear`, `client_list` for the [connected clients](connected-clients.md), and `operator_questions` and `operator_question_exchanges` for
[questions for later](later-questions.md#what-the-server-offers). The controls without a capability of their own are shown when
the reply has `action_marker`, which only operators receive. A connection after
a change of the role starts with the new reply and an empty state, so nothing of the
old role stays. The server decides in any case.

## Persona images

Loaded with the token, shown as `blob:` URLs, held once per URL for the life of the
login and released with it, with the parameters the contract asks for. If an image is missing, the
`idle` image is used, then the initial of the name.

While the image of a new state is being read, a face keeps the one that it shows; the word of the state changes at once.
The same holds when the persona stays and gets other images. When the reading ends, also without an image, the order
above applies again. A face that is given a persona with another id, also one with the same images, or whose image was
released, keeps nothing. The first image of a face can still come after the initial.

## Security

- The build writes a content security policy into the page: nothing by default,
  own scripts, styles, icon, manifest and icons, `blob:` images, and connections
  to the exact `https:` and `wss:` origin of the kaoiro server. The host sends the
  same policy as a header, with `frame-ancestors 'none'` added.
- Text from agents is untrusted. Markdown is turned into HTML and sanitised. No image,
  frame, form, style or script comes from such a text, and its links follow the rules
  below. The links that the client makes itself are not concerned. A
  [diagram](diagrams.md) in a conversation is drawn by the client, in a worker, and shown
  as an image.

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

## Deployment

The kaoiro server has to run as a single backend behind https, with an OAuth provider,
with its own dashboard enabled (the approval happens there), and with the origin of
this client in `KAOIRO_TRUSTED_WEB_ORIGINS`. The client's origin hosts nothing else and
sends the [headers of the guide](../guides/deployment.md#host): the page's policy with
`frame-ancestors 'none'`, which a page cannot set for itself, and those that keep
other pages and unused features of the browser away.

## Protocol revision

kaoiro `2515afa66d732bf8b0a5ae73b9e764fe995fdf14` (2026-12-27) for what this spec says. A spec of a
later function names the revision that it follows. The types the client uses are its own and cover
only what it reads.

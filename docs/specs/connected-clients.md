---
title: Connected clients
description: A list, on request, of the clients that are connected to the server now.
status: accepted
last_updated: 2027-01-01
related_specs: [connection, agent-conversations, own-css, places, panels]
---

# Connected clients

An operator can look up which clients are connected to the server, and with which version.

The bundled dashboard has this list in the administration tab of its settings (kaoiro `1027267c`,
`SettingsDrawer.svelte`). The contract is
[connected clients](https://github.com/sakuraiyuta/kaoiro/blob/1027267cb08b417b7ebe5af274205a48263e8781/docs/reference/protocol/channels.md#connected-clients),
in kaoiro from `v2026.12.27.1` on, the oldest version that this client supports.

**Not included:** who uses a client, since when and from where, which the server does not tell;
ending the connection of another client, for which there is no request; and the devices of
[closed notifications](closed-notifications.md).

## Where

"Connected clients" stands at the bottom of every page beside [Custom CSS](own-css.md), after it in
the order of Tab. It is there only while the join reply has `client_list: "v1"`, which only
operators and admins get. It is rarely needed, and neither the bar nor the controls of the desks
have room for it. While the connection is lost the button stays, by the reply of the last
connection, and the dialog says that there is no connection.

It opens a [wide window](look.md#windows-over-the-page) with the heading, a note, Refresh, the list
and Close. The focus starts at the heading. A click outside and Escape close it.

## Reading

`list_clients` without fields of its own, by `request()`: a failure changes nothing, so it makes no
new connection.

- It is read on opening, on Refresh, and on each new live connection while the dialog is open. The
  server tells no changes, and the page never asks by a timer.
- Only the latest read on the present connection counts. Refresh stays available while one is on its
  way. A reply after the dialog closed is dropped.
- While it reads for the first time the dialog says so. During a refresh the rows stay until the
  answer, with the time they were read.
- When the connection ends, the rows go and the dialog says that there is no connection.
- The reply counts only as a whole: `clients` is an array, each row has a boolean `self` and a
  `declaration` that is null or has a text `name`, a text `version` and an array `features` of texts,
  and exactly one row is `self`. Anything else is a failure, since a list with an unreadable row could
  look complete.
- Losing the capability closes the dialog and drops the rows.

## A row

In the order of the server: this connection, then named ones, then those without a name.

- The first line has the name and the version as text, or the words for a client without a name. The
  own row has the mark "This connection" in words before it.
- The second line, only for a named client, says what it can draw: `panels.v1` and `panels.v2` in
  words, any other name as it is, separated by commas, or that there is nothing to name.
- Rows without a difference are not joined: two windows of one person are two rows. There is no link
  and no button in a row.

| Outcome | Said |
|---------|------|
| No reply, a refusal, a reply that cannot be read | The list could not be loaded. Refresh is there |
| Refused with `clients_unavailable` | The list could not be loaded, and reloading the page can be tried. Why is not known: this connection is not in the list, or the server has no list now |

## Words

| Use | English | Japanese |
|-----|---------|----------|
| Button and heading | Connected clients | 接続中のクライアント |
| Note | What each client says about itself, as read at {time}. | {time} に取得した一覧です。内容は各クライアントの自己申告です。 |
| Refresh | Refresh | 更新 |
| Reading | Loading… | 読み込み中… |
| Number, for screen readers | {n} clients; 1 client | クライアント {n} 件 |
| Own row | This connection | この接続 |
| Without a name | Unnamed client (text only) | 名前なし (テキストのみ) |
| `panels.v1`, `panels.v2` | Panels, Work tables | パネル、作業の表 |
| No feature | No recognized extra features | 判別できる追加機能なし |
| Failure | Could not load the client list. | 一覧を取得できませんでした。 |
| `clients_unavailable` | Could not load the client list. Try reloading the page. | 一覧を取得できません。ページの再読み込みを試してください。 |

The note stands only when there are rows. "Refresh" is the word of the
[conversations between agents](agent-conversations.md). A result is told by one polite status with
the number of clients or the failure, so that a refresh is heard without the whole list being read
out. The number is only for screen readers.

At 360 pixels name, version and features wrap, also a name of 64 characters without a gap. The
window scrolls, and nothing scrolls sideways.

## Differences from the bundled dashboard

| | Bundled dashboard | This client | Why |
|---|---|---|---|
| Place | A tab of the settings | The bottom of every page | This client has no page of settings |
| During a refresh | The rows go | The rows stay, with their time | As in its other lists |

## Checked

| Area | Cases | Negative control |
|------|-------|------------------|
| Who | Operator with and without the capability, viewer, role lost while the dialog is open and while it reads | Show the button by the role alone |
| Reading | Opening, two refreshes answered in reverse, a refresh across a reconnect, a reply after closing, nothing for ten seconds, each refusal. Number of requests; none without a press or a new connection; no new connection after a failure | Take an older reply; use `change()` |
| Reply | Null and named declarations, equal rows, an unknown feature, no feature; no array, no `self`, two of them, a number as the version | Drop only the broken row |
| Page, in Chrome | 360 and 1440 pixels, both languages, a long name, 1 and 40 rows, keyboard only, focus after closing | Let a long name widen the window |

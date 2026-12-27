---
title: Notifications
description: How the client tells a person who looks elsewhere that something new waits for them.
status: draft
last_updated: 2026-12-28
related_adrs: [7]
related_specs: [first-release, connection, phone-layout]
---

# Notifications

**Purpose.** A person who has the client open but looks elsewhere learns that something
new waits for them.

There is one source: the list "waiting for you" of the
[first release](first-release.md). What is not in it is not told, so the list, the count
in the bar and the notifications never disagree about what waits.

## What is built

1. The title of the page shows how many things wait.
2. A switch in the bar, off at first, turns on notifications of the browser for new
   entries of the list.

Not built: notifications while no page of the client is open, a sound, a choice of kinds,
desks or agents, the end of a turn, a preview of texts.

The first of these needs the server. Its Web Push belongs to the login of the bundled
dashboard and takes no device access token
([kaoiro issue 2077](https://github.com/sakuraiyuta/kaoiro/issues/2077)).

## The title

`(2) kaoiro` while two things wait, `kaoiro` otherwise. It is the number in the bar, so it
is not there for a viewer or without a login. It does not depend on the switch.

## The switch

| The browser | What the person sees |
|-------------|----------------------|
| Has no notifications or no service worker | The switch cannot be used, with the words "not available in this browser" |
| Refused them for this site | The switch is off, with the words that the settings of the browser block them. A press asks again; the browser decides whether it shows a question |
| Allows them, or has not asked yet | The switch as the person left it |

- The browser is asked only by a press of the switch. If the person closes its question
  without an answer, the switch stays off.
- The choice is kept in the browser and counts for all its tabs and logins. It is on only
  if it was turned on **and** the browser allows it now.
- A viewer has no list and no switch.

## What is new

An entry is identified by what it is about, not by its text: a request by agent, kind and
id; a mark by agent and id; an error by its place in the transcript; a request that cannot
be shown and a permission recovery by agent and kind.

The list is **read** only while the connection is live and the states of the agents, the
marks and the transcripts have all arrived on it. A part that is missing would make old
entries look new when it comes.

- The first reading of a login makes everything in it known, and tells nothing: the person
  has just opened the page.
- At each later reading, an entry that is not known is new, and becomes known.
- A known entry that a reading does not contain is forgotten. If it comes back, it is new.
- What is known outlives a lost connection. So an entry that came up while there was no
  connection is told after it is back.

It does not matter for this whether the switch is on or whether somebody is looking. An
entry that was new while the person looked at the page is not told later.

## What is told

New entries are told if the switch is on and no page of the client in this browser has the
focus.

- There is one notification at most. A newer one takes its place and alerts again.
- **Title**: the name of the agent and the kind of the entry in the words of the list, for
  example "Aki: question". If several are new at once, it is the first in the order of the
  list, which starts with the agents that cannot go on.
- **Text**: how many things wait in all at that moment.
- It never contains the text of a question or a mark, the name of a tool or the text of an
  error: it can appear on a lock screen.
- The language is that of the page that tells it.

It is closed when a page of the client gets the focus, when a reading finds nothing that
waits, when the switch is turned off, and when the login ends or the person loses the role.

A click brings a page of the client to the front, or opens one if there is none. It does
not go to another place on that page, where the person may be in the middle of something:
the count in the bar leads to the list.

**Several tabs.** Each tab reads its own list. The same new entry told by a second tab
while the notification about it is there changes nothing. That is decided in the service
worker, one message after the other.

## The service worker

Pages on Android cannot show a notification without one, so it is the only way, on every
system. It is a file of its own at the root of the client, does nothing but show, close and
answer the click of this one notification, and never handles a request of the page or
keeps a file. It holds no token and asks no server. It is registered when the switch is on.

## Limits

- The page has to be open. A browser can pause a page in the background; phones do that
  after a while. Then nothing is told until the page runs again.
- If marks or transcripts never arrive, nothing is told. The count in the bar and the title
  still show what is known.
- Whether the system shows a notification that the browser accepted (a mode without
  disturbance, for example) is not known and not said.

## Measured before it is built

Chrome 157 on Linux with its normal throttling, the built client with its policy, a stand-in
for the server, and a script in the place of the reading:

| Premise | Found |
|---------|-------|
| The policy of the page lets the service worker be registered, and a hidden page gets a notification shown | It does |
| A page that was hidden for long still tells | After 30 s, 6.5 and 11 minutes, each within 40 ms of the message of the server |
| Its connection holds | After about four minutes the heartbeat comes every 60 s instead of 30 s. A server that closes a silent connection after 60 s kept it here, but only just. If one is lost, the reading after the next connection tells what came up meanwhile |

Nobody clicked in this, and a page that a phone has paused was not measured.

## Verification

- Tests of the reading: first reading, parts that arrive in every order, a loss of the
  connection with an entry that came, went or stayed meanwhile, an entry that comes back,
  a change of text under the same id, a new login, a lost role.
- Tests of the telling: focus of this page and of another one, switch, permission of the
  browser taken back, several new entries, the words without any text of the entry, each
  way of closing.
- Tests of the service worker file itself with a stand-in for its surroundings: two tabs
  with the same entry, a newer entry, the click with and without an open page.
- The built client in Chromium with a stand-in for the server, also on 360 pixels.
- On a real computer and a real Android phone by the operator: the alert and the click.

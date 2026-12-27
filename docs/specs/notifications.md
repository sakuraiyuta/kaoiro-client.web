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
[first release](first-release.md). What is not in it is not told.

## What is built

1. The title of the page shows how many things wait.
2. A switch in the bar, off at first, turns on notifications of the browser for new
   entries of the list.
3. An error counts as looked at only while its page has the focus, see below.

Not built: notifications while no page of the client is open, a sound, a choice of kinds,
desks or agents, the end of a turn, a preview of texts.

The first of these needs the server. Its Web Push belongs to the login of the bundled
dashboard and takes no device access token
([kaoiro issue 2077](https://github.com/sakuraiyuta/kaoiro/issues/2077)).

## The title

`(2) kaoiro` while two things wait, `kaoiro` otherwise. It is the number in the bar, so it
is not there for a viewer or without a login. It does not depend on the switch.

## Errors and the focus

The list has the last error of an agent until the person opens its conversation. So far an
open conversation is enough. A person who left it open and went elsewhere has not seen the
error. From now on **it counts as looked at when the conversation is open and the page has
the focus**, or as soon as it has it again.

## The switch

It is on only if the person turned it on **and** the browser allows notifications now.
Otherwise it is off, whatever was chosen before.

| The browser | A press while it is off |
|-------------|-------------------------|
| Allows them | Turns it on |
| Has not been asked | The browser asks. It is on if the person allows them there, and stays off otherwise |
| Refused them for this site | Nothing. Next to the switch it says that the settings of the browser block them |
| Has no notifications or no service worker | It cannot be pressed, with the words "not available in this browser" |

- The browser is asked only by such a press.
- The choice is kept in the browser and counts for all its tabs and logins.
- A viewer has no list and no switch.

## What is new

The list is **read** only while the connection is live and the states of the agents, the
marks and the transcripts have all arrived on it. A part that is missing would make old
entries look new when it comes.

The first reading of a login tells nothing: the person has just opened the page. At each
later reading an entry is new

| Entry | If |
|-------|----|
| A question or a permission, by agent, kind and the id of the request | No reading of this login had it |
| A mark, by agent and its id | No reading of this login had it |
| An error | It is later than every result of this agent that a reading of this login had, also than one without an error |
| A request that cannot be shown, a permission recovery, by agent and kind | The reading before did not have it |

- What was read is kept for the whole login, also while there is no connection. So an entry
  that came up meanwhile is told after the connection is back, and one that only went out of
  sight, because an agent was away, a list was cut or a transcript was sent again, is not.
- The last row has no id to go by. One that ended and began again without a connection is
  not told.
- It does not matter for this whether the switch is on or whether somebody is looking. An
  entry that was new while the person looked at the page is not told later.

## What is told

New entries are told if the switch is on and no page of the client in this browser has the
focus.

- There is one notification at most. A newer one takes its place, and the browser is asked to
  alert again.
- **Title**: the name of the agent and one of these: question, permission, asks for you,
  ended with an error, needs its permission again, a request that cannot be shown here. If
  several are new at once, it is the first in the order of the list, which starts with the
  agents that cannot go on.
- **Text**: how many things wait in all.
- It never contains the text of a question or a mark, the name of a tool or the text of an
  error: it can appear on a lock screen.
- It says what was the case when it came, and is not changed afterwards.

It is closed when a page of the client gets the focus, when nothing waits any more, when the
switch is turned off, and when the login ends or the person loses the role.

A click brings a page of the client to the front, or opens one if there is none. It does
not go to another place on that page, where the person may be in the middle of something:
the count in the bar leads to the list.

**Several tabs.** One tab of the browser does the telling, and closes what it told. It holds a
lock of the browser for that (Web Locks); when it is closed, the next one takes over. Every
tab with a login reads all the time, so the next one tells nothing twice. A browser without
these locks counts as one without notifications.

## The service worker

Pages on Android cannot show a notification without one, so it is the only way, on every
system. It is a file of its own at the root of the client. It shows and closes this one
notification, answers its click, and looks before it shows it whether a page of the client
has the focus. It never handles a request of the page, keeps nothing, holds no token and asks
no server. So a new version takes the place of the old one at once, and it counts every open
page of the client, also one that was there before it. It is registered when the switch is on.

## Limits

- The page has to be open. A browser can pause a page in the background; phones do that
  after a while. Then nothing is told until the page runs again. If the browser drops the page
  and loads it anew, that is a first reading.
- If all pages are closed, a notification that is there stays until somebody closes it.
- If marks or transcripts never arrive, nothing is told. The count in the bar and the title
  still show what is known.
- With two logins of different people in one browser only one tab tells, about its own login.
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

- Tests of the reading: each row of the table; the first reading; parts that arrive in every
  order; an entry that came, went or stayed while there was no connection; an agent that went
  away and came back with the same request; a transcript that is emptied and sent again from
  its oldest entry, with an old error before a later result; a cut list; a change of text under
  the same id; a new login; a lost role.
- Tests of the errors: a conversation that is open without the focus, and the focus after it.
- Tests of the title and of the switch: each row of its table, the choice of another tab, a
  viewer, the permission of the browser taken back.
- Tests of the telling: focus of this page and of another one, one entry that was new while
  somebody looked, several new ones, one after the other, the words without any text of the
  entry, each way of closing, a second tab that waits and takes over.
- Tests of the service worker file itself with a stand-in for its surroundings: showing with and
  without a page that has the focus, closing, the click with and without an open page, and that
  it handles no request.
- The built client in Chromium with a stand-in for the server: two tabs, and 360 pixels.
- On a real computer and a real Android phone by the operator: the alert and the click.

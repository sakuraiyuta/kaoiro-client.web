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
waits for them.

There is one source: the list "waiting for you" of the
[first release](first-release.md). What is not in it is not told. A notification is a hint to
look at that list, not a record: one can be missing or come twice, see [Limits](#limits).

## What is built

1. The title of the page shows how many things wait.
2. A switch in the bar, off at first, turns on notifications of the browser for new
   entries of the list.
3. An error counts as looked at only while its page has the focus, see below.

Not built: notifications while no page of the client is open, a sound, a choice of kinds,
desks or agents, the end of a turn, a preview of texts, and an arrangement between several
tabs about which one tells.

The first of these needs the server. Its Web Push belongs to the login of the bundled
dashboard and takes no device access token
([kaoiro issue 2077](https://github.com/sakuraiyuta/kaoiro/issues/2077)).

## The title

`(N) kaoiro` while N things wait, `kaoiro` while nothing does. It is the number in the bar, so
it is not there for a viewer or without a login. It does not depend on the switch.

## Errors and the focus

The list has the last error of an agent until the person opens its conversation. So far an
open conversation is enough. A person who left it open and went elsewhere has not seen the
error. From now on **it counts as looked at when the conversation is open and the page has
the focus**, or as soon as it has it again.

## The switch

It is on only if the person turned it on, the browser allows notifications now, **and** the
[service worker](#the-service-worker) of the client is active. Otherwise it is off, whatever
was chosen before.

| The browser | A press while it is off |
|-------------|-------------------------|
| Allows them | Sets up the service worker, and turns the switch on when that is active |
| Has not been asked | The browser asks. If the person allows them there it goes on as above, and stays off otherwise |
| Refused them for this site | Nothing. Next to the switch it says that the settings of the browser block them |
| Has no notifications or no service worker | It cannot be pressed, with the words "not available in this browser" |

- The browser is asked only by such a press.
- While the service worker is being set up the switch says so and is not on yet. If that fails,
  or it is not active after 10 seconds, the switch is off and says that it could not be set up.
  The next press tries again.
- The choice is kept in the browser and counts for all its tabs and logins. A page that opens
  with the choice "on" sets the service worker up again in the same way.
- A viewer has no list and no switch.

## What is new

An entry is **new** if this login sees it for the first time, and not at its first look. That
says nothing about when it came up.

The page looks at the list each time it changes, but only while the connection is live and
the states of the agents, the marks and the transcripts have each arrived on it. The first
look of a login tells nothing: the person has just opened the page.

| Entry | Seen before if an earlier look of this login had |
|-------|--------------------------------------------------|
| A question or a permission | One with the same agent, kind and id of the request |
| A mark | One with the same agent and id |
| An error | This result of the agent or a later one, with or without an error. Later is what the conversation has below it: by time, then by number |

- What was seen is kept for the whole login, also while there is no connection. So an entry
  that came up meanwhile is told after the connection is back, and one that was out of sight
  for a while is not told again.
- It does not matter whether the switch was on or somebody was looking. What was new while the
  person looked at the page is not told later.
- **A permission that has to be given again and a request that cannot be shown here are not
  told.** They have no id, so a new one looks like the one before. They count in the bar and in
  the title.

## What is told

If the switch is on and the page does not have the focus, it asks the service worker to tell
its new entries. That does nothing if another page of the client in this browser has it.

- There is one notification at most. Another one takes its place.
- **Title**: the name of the agent and one of these: question, permission, asks for you, ended
  with an error. If several are new at once, it is the first in the order of the list, which
  starts with the agents that cannot go on.
- **Text**: how many things wait in all.
- It never contains the text of a question or a mark, the name of a tool or the text of an
  error: it can appear on a lock screen.
- It says what was the case when it came, and is not changed afterwards.

It is closed when a page of the client gets the focus. A page also closes the one that it asked
for when nothing waits there any more, when the switch is turned off, and when its login ends or
the person loses the role.

A click brings the page that asked for it to the front. If that page is gone, the client is
opened anew, which leads to the login if there is none; another open page may belong to another
login. The click does not go to another place on the page, where the person may be in the middle
of something: the count in the bar leads to the list.

**Several tabs.** Each one tells for itself, about its own login. A notification has a mark
(`tag`) made from its entry, so the same one from two tabs is one for the browser, which does
not alert again while the first is still there.

## The service worker

Pages on Android cannot show a notification without one, so it is the only way, on every
system. It is a file of its own at the root of the client. It shows and closes notifications,
answers their click, and looks before it shows one whether a page of the client has the focus.
**It does one thing after another, in the order in which it was asked.** So what a page closes,
it closes after all that this page asked to show before.

It never handles a request of the page, keeps nothing, holds no token and asks no server. So a
new version takes the place of the old one at once, and it counts every open page of the client,
also one that was there before it.

## Limits

- The page has to be open. A browser can pause a page in the background; phones do that
  after a while. Then nothing is told until the page runs again. If the browser drops the page
  and loads it anew, that is a first look.
- If a page goes away without a chance to close its notification, that stays until the person
  or a page of the client that gets the focus closes it.
- What a cut list left out, and an old error of a transcript that was being sent again at the
  first look, can be told as new later.
- Two tabs can tell the same thing twice, for example if the second one hears of it after the
  person closed the first notification, or if they see several entries in another order. One
  open tab is enough.
- If marks or transcripts never arrive, nothing is told. The count in the bar and the title
  still show what is known.
- A page of another login that has the focus keeps this one from telling, too.
- Whether the browser could show what it was asked for, and whether the system showed it (a mode
  without disturbance, for example), is not known and not said.

## Measured before it is built

Chrome 157 on Linux with its normal throttling. First the built client with its policy, a
stand-in for the server, and a script in the place of the look at the list:

| Premise | Found |
|---------|-------|
| The policy of the page lets the service worker be registered, and a hidden page can use it | It does. The notification was in the list of the browser afterwards |
| A page that was hidden for long still tells | After 30 s, 6.5 and 11 minutes the service worker asked the browser to show it within 40 ms of the moment when the stand-in was told to send |
| Its connection holds | After about four minutes the heartbeat comes every 60 s instead of 30 s. A server that closes a silent connection after 60 s kept it here, but only just. If one is lost, the look after the next connection tells what came up meanwhile |

Then a plain page and a service worker like the one above, both pages hidden:

| Premise | Found |
|---------|-------|
| What is closed right after it was asked for does not stay | 15 times none was left. As a control, a service worker that does not wait for the one before left it 15 times |
| The same `tag` from two pages | One notification, of the second page. The first page, which closes only its own, leaves it |
| The page that asked is found by its id | Yes, and not after it was closed |
| A file for the service worker that is not there | Registering it is refused |

How long the system takes to show one, the alert and the click were not measured, and neither
was a page that a phone has paused.

## Verification

- Tests of the look at the list: each row of the table; the first look; parts that arrive in
  every order; an entry that came, went or stayed while there was no connection; an agent that
  went away and came back with the same request; a transcript that is emptied and sent again
  from its oldest entry, with an old error before a later result; two results of the same time;
  a cut list; a change of text under the same id; the two kinds that are not told; a new login;
  a lost role.
- Tests of the errors: a conversation that is open without the focus, and the focus after it.
- Tests of the title and of the switch: each row of its table, a service worker that cannot be
  registered, one that does not become active, the press after that, the choice of another tab,
  a viewer, the permission of the browser taken back.
- Tests of the telling: focus of this page, one entry that was new while somebody looked, several
  new ones, one after the other, the words without any text of the entry, each way of closing.
- Tests of the service worker file itself with a stand-in for its surroundings: showing with and
  without a page that has the focus, closing while the showing before it is still on its way,
  closing only what the page asked for, the click with that page open and with only another one
  open, and that it handles no request.
- The built client in Chromium with a stand-in for the server: two tabs, and 360 pixels.
- On a real computer and a real Android phone by the operator: the alert and the click.

When this is built, the [first release](first-release.md) points here for when an error counts
as looked at.

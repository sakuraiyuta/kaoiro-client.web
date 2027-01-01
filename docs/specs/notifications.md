---
title: Notifications
description: How the client tells a person who looks elsewhere that something new waits for them.
status: accepted
last_updated: 2027-01-02
related_adrs: [7]
related_specs: [first-release, connection, phone-layout, notification-sound]
---

# Notifications

**Purpose.** A person who has the client open but looks elsewhere learns that something
waits for them.

The list "waiting for you" of the [first release](first-release.md) and
[live turn ends](page-notification-choices.md#turn-end-handoff) supply the notices.
Only the list contributes to the count. Notices can be missing, late or duplicated. See
[Limits](#limits).

**This spec says what a page of the client and its service worker do.** When the browser lets
them run, when it passes on what one of them told the other, and what it then shows, closes or
opens is up to the browser, and nothing here promises it.

The [server bundle](server-bundle.md#coexistence) offers the page switch with
a worker under `/web/`. Its worker checks focus only among `/web/` windows.

## What is built

1. The title of the page shows how many things wait.
2. A switch in the [menu of the bar](phone-layout.md#bar-at-the-top), off at first, turns on notifications of the browser for new
   entries of the list and turn ends selected in [Notification items](page-notification-choices.md).
3. An error counts as looked at only while its page has the focus, see below.

A [sound](notification-sound.md) comes with a notification, with a switch of its own.

Outside this page switch: notifications with tabs closed, a choice of
desks or agents, a preview of texts, and an arrangement between several
tabs about which one tells.

The server accepts Web Push registrations from trusted web clients.
In either build, use [Notifications with tabs closed](closed-notifications.md)
beside the page switch to set up Web Push independently.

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

At an insecure address the switch is disabled. Its [explanation](dashboard-gaps.md#4-the-words-that-say-why)
points to [Sound](notification-sound.md#at-an-insecure-address), which works independently.
At a secure address on iPhone and iPad the words explain how to use notifications from the client on the
home screen. See [Add to the home screen](home-screen.md#on-iphone-and-ipad) for the exact
text.

- The browser is asked only by such a press.
- While the service worker is being set up the switch says so and is not on yet. If that fails,
  or it is not active after 10 seconds, the switch is off and says that it could not be set up.
  The next press tries again.
- The choice is kept in the browser for all its tabs and logins; another open page follows it
  when it learns of it. A page that opens with the choice "on" sets the service worker up
  again in the same way.
- Turning it off, here or in another tab, also ends what this page began before it: an answer
  of the browser or a service worker that comes later turns nothing on.
- A viewer has no list and no switch.

## What is new

A waiting entry is **new** if this login sees it for the first time, and not at its first look. That
says nothing about when it came up.

The page looks at each change of what it has from the server, also at one that leaves the
list as it was, such as a turn that ended well. It does so only while the connection is live
and the states of the agents, the marks and the transcripts have each arrived on it. The first
look of a login tells nothing: the person has just opened the page.

| Entry | Seen before if an earlier look of this login had |
|-------|--------------------------------------------------|
| A question or a permission | One with the same agent, kind and id of the request |
| A mark | One with the same agent and id |
| A [question for later](later-questions.md) that waits for the operator | One with the same id and revision: one that comes back rewritten is new |
| An error | This result of the agent or a later one as the last of its transcript, with or without an error. Later is what the conversation has below it: by time, then by number |

- The list of the questions for later has a first look of its own: the first known list of a login tells nothing.
  While it is not received or unavailable, questions take no part in the look, and the other kinds go on.
- What was seen is kept for the whole login, also while there is no connection, and counts for
  the looks after the next connection as for any other. So an entry that was out of sight for a
  while is not new again. One that came and went without a connection was never seen, and is not
  told.
- It does not matter whether the switch was on or somebody was looking. What was new while the
  person looked at the page is not told later, also right after a new connection.
- **A permission that has to be given again and a request that cannot be shown here are not
  told.** They have no id, so a new one looks like the one before. They count in the bar and in
  the title.

## What is told

If the switch is on, as far as this page knows, and the page does not have the focus, it asks
the service worker to tell its first enabled new waiting entry. The service worker does nothing then if it finds
another page of the client that has the focus.

- Before showing a waiting entry, the service worker closes those that are there with
  another `tag`. One with the same `tag` it leaves, for the browser to replace.
- **Title**: the name of the agent and one of these: question, permission, asks for you, ended
  with an error. If several are new at once, it is the first enabled entry in the order of the list, which
  starts with the agents that cannot go on.
- **Text**: how many things wait in all.
- With a matching, unexpired push registration for this person, permissions and
  immediate questions use the [shared title, text and tag](closed-notifications.md#showing-a-wait).
  Other waiting entries keep the page format. A separate worker message handles
  [turn ends](page-notification-choices.md#display-and-cue), including those without a result.
- It never contains the text of a question or a mark, the name of a tool or the text of an
  error: it can appear on a lock screen.
- It says what was the case when it came, and is not changed afterwards.

A page that gets the focus, and one on which the switch is turned off, asks the service worker
to close all of them. An empty list closes only this page's waiting notice.
Turning the switch off elsewhere closes both kinds for this page. Logout and
role loss close both kinds for this page or, in the bundle, for all pages.

At a click the service worker closes the notification and asks the browser to bring the page
that asked for it to the front, whatever login that page has by then. If it does not find that
page, it asks the browser to open the start of the client. It does not choose another page,
which may belong to another login, and does not lead to a place on the page, where the person
may be in the middle of something: the count in the bar leads to the list.

**Several tabs.** Each one tells for itself, about its own login. A notification has a mark
(`tag`) made from its entry and does not ask to alert again under the same one. So two tabs
that tell the same entry ask the browser for one notification.

## The service worker

Pages on Android cannot show a notification without one, so it is the only way, on every
system. It is a file of its own at the root of the client. It shows and closes notifications,
answers their click, and looks before it shows one whether a page of the client has the focus.
**It queues display, close and clicks in arrival order** and waits for the browser's
answer before the next one. These operations never wait for storage or a subscription.

It never intercepts network requests. Showing and closing page notifications and handling
clicks need no saved record or server. Both workers handle
[Web Push](closed-notifications.md); the separate-origin worker uses a limited
key, while the bundle uses its cookie and digest.
A new version asks the browser not to wait until the pages of the old one are closed; when it
takes over is up to the browser. It looks at every open page of the client for the focus, also
at one that was there before it.

## Limits

- The page has to be open. A browser can pause a page in the background; phones do that
  after a while. Then nothing is told until the page runs again. If the browser drops the page
  and loads it anew, that is a first look.
- If a page goes away or is paused before it asks to close its notification, that can stay. So
  after the switch was turned off, a page that has not learned of it can still ask for one, and
  that one can stay.
- What a cut list or a cut transcript left out, and an old error of a transcript that is being
  sent again while the page does not know a later result, can be told as new.
- Two tabs can tell the same thing twice, for example if the second one hears of it after the
  person closed the first notification, or if they see several entries in another order. One
  open tab is enough.
- If marks or transcripts never arrive, only turn ends can be told. The count in the bar and the title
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
| Its connection holds | After about four minutes the heartbeat comes every 60 s instead of 30 s. A server that closes a silent connection after 60 s kept it here, for 11 minutes, but only just |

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
  from its oldest entry, with an old error before a later result, also if that result was the
  only change since the look before; two results of the same time;
  a cut list; a change of text under the same id; the two kinds that are not told; a new login;
  a lost role.
- Tests of the errors: a conversation that is open without the focus, and the focus after it.
- Tests of the title and of the switch: each row of its table, a service worker that cannot be
  registered, one that does not become active, the press after that, the choice of another tab
  before and after this page learns of it, a press that is answered after the switch was turned
  off, here and in another tab, a viewer, the permission of the browser taken back.
- Tests of the telling: focus of this page, one entry that was new while somebody looked,
  several new ones, one after the other, an entry that is told again under the `tag` of the
  notification that is there, the words without any text of the entry, each way of closing.
- Tests of the service worker file itself with a stand-in for its surroundings: showing with and
  without a page that has the focus, closing while the showing before it is still on its way,
  closing only what the page asked for and closing all, a page that asks to show after another
  one asked to close all, the click with that page open and with only another one open, and
  that it handles no request.
- The built client in Chromium with a stand-in for the server: two tabs, and 360 pixels.
- On a real computer and a real Android phone by the operator: the alert and the click.

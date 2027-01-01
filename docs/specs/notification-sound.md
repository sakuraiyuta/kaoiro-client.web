---
title: Sound of a notification
description: A short sound with a page notification, its switch, and how several tabs share it.
status: accepted
last_updated: 2027-01-02
related_specs: [notifications, closed-notifications, bundled-notifications, later-questions, standing-explanations]
---

# Sound of a notification

**Purpose.** A person who does not look at any screen hears that something waits, and whether an agent is stopped.

At a secure address it belongs to the [notifications of an open page](notifications.md): a sound comes with one of them and not alone, but for
[trying it](#the-switch). The server takes no part. Only operators have those notifications.

**Not included:** sounds with all tabs closed, where no page can play one; a volume; other sounds or a choice for each
agent; one sound for each entry.

## The switch

"Sound" stands above the [item choices](page-notification-choices.md) in both builds,
even with page notifications off. It starts on in a secure context and off elsewhere. The
choice is kept in the browser beside the other one, and another tab follows it in the same way.

**Trying it.** Turning it on by hand with page notifications on or at an insecure address plays the sound of a stopped agent once in that page, although the person looks at
it. Nothing else plays it: not the start of the page, not notifications that come on again, not the choice of another tab.

**After the page was loaded** a browser can hold sounds back until the person does something in it. The
[mark](standing-explanations.md) beside the switch explains that. It says so at any time and not only while it is the
case. The page prepares audio even if the dialog stays closed. The notification
itself comes in any case.

## The sounds

Two, like the bells of the dashboard (`sounds/permission.wav` and `sounds/input.wav`). Each is at most 2 seconds long.

| Told | Notes |
|------|-------|
| An agent is stopped: a permission, an immediate question, or a [question for later](later-questions.md) that it waits for | C6, E6, G6 |
| Everything else | E6, G6, C7 |

**They are made in the page with Web Audio and no file is loaded.** A file would need `media-src 'self'` in the policies
of both builds and in that of the server, and every host of the client would have to change its header. The page makes
three sine tones one after the other, each dying away. That also leaves no question about the origin of a recording. Between two sounds the page suspends its
audio, since the browser goes on working for one that only falls silent.

## At an insecure address

When `window.isSecureContext` is false, Sound works independently of browser
notifications. Turning it on by hand previews the stopped sound. A saved On
waits for a press or key on this page. Earlier events are consumed silently.
Only a signed-in operator without focus can get automatic sounds. Recheck
after audio resumes. Loss of login or role cancels pending playback.

Each tab uses the [item choices](page-notification-choices.md) and keeps two
intervals, one for turn ends and one for all other entries. Allow at least
3000 ms between automatic playback starts in each group. A skipped event
neither moves the clock nor plays later. The preview is independent.

## When it sounds

The following worker rules apply only at a secure address.

1. The page asks the [service worker](notifications.md#the-service-worker) to show a notification, as now. If its sound and the matching row's sound are
   on and can play at that moment, it sends a port of its own with this request.
2. The worker does as now, one request after the other, and nothing if it finds a page of the client with the focus. Only
   after the browser **accepted** the notification does it answer on that port, and **it gives such an answer at most once
   in 3 seconds per group** (turn ends and all other entries). It keeps the time of the last answer in its memory.
3. The page plays when the answer comes, if it comes **less than 1 second** after the request and the sound can
   still play. The kind of sound is that of the entry it asked for.

The page closes the port, and a later answer is dropped, when the second is over, when the notifications or the sound are
turned off, when it gets the focus or closes its notification (emptying the list spares turn ends), and when its login or the role ends. Turning something on
again does not bring it back. A page that was paused looks at the time when it goes on.

Without an answer there is no sound: an old worker, one that is being replaced, a notification that was left out or
refused. Nothing is asked again for the sake of a sound, and the worker never waits for a page. Push and the other
messages of the worker get no such answer. A failure of the sound changes nothing else and is not reported.

**Limits.**

- **The one promise is the time between two answers of one worker in the same group: at least 3 seconds.** It is not one sound for each
  entry. An entry whose answer would come earlier is silent, also if it is the more urgent one or if the page dropped the
  answer before it. The same entry can sound twice, if two answers for it are 3 seconds or more apart, or if the browser
  ended the worker and started it anew.
- How long a sound takes to reach the ear is up to the browser and the system, so two can still overlap.
- Whether the system showed the notification is not known, and a tab can get the focus after the worker looked.
- The system can play its own sound for a notification; then there are two, and either can be turned off.
- The dashboard, or a client of the other build, sounds for itself.
- A paused page is silent, as it tells nothing.

## Words

| Use | English | Japanese |
|-----|---------|----------|
| Switch | Sound | 通知音 |
| Explanation | After this page is loaded, sounds can stay silent until you press something on it. | ページを読み込んだ後は、何か操作するまで音が鳴らないことがあります。 |

## Differences from the bundled dashboard

This comparison covers secure addresses. For HTTP see [the sound rules](#at-an-insecure-address).

| | Dashboard | Here | Why |
|---|---|---|---|
| While the person looks at the page | Sounds | Silent | The sound goes with the notification, which does not come then |
| Several tabs | Each sounds | One answer per group in 3 seconds | They would sound on top of each other |
| Volume | A slider | None | The system has one, for each program |
| Without the permission of the browser for notifications | Sounds | Silent | One switch for telling, and one for its sound |
| End of a turn | Sounds if told | Ordinary cue if enabled | Separate choices for your requests and turns between agents |

## Measured

Chrome 157 on Linux, a page with the policy of the client, started so that sounds need an action of the person.

| Premise | Found |
|---------|-------|
| A file plays under the policy | No: refused by `media-src`. Without the policy the same file plays |
| Web Audio plays under the policy | Yes, with a level above 0 at its output |
| Audio that is left running after a sound | It costs 3.3 to 4.3% of a processor for all of the browser, also 35 to 50 seconds later. Suspended, as without any audio: below 0.5% |
| Hidden pages play, and one of two | In both builds one of two hidden tabs of a login played, 19 to 176 ms after the event of the server. With the 3 seconds taken out, two tabs of the bundle without the focus both played |
| A page that was only loaded can play | No: suspended, also after asking to go on. After one press it runs. After a reload it is suspended again |

Chrome as people have it, Firefox, Safari, a phone, and a page that is hidden for long were not measured.

## Checked

| Case | Negative control: this has to make a test fail |
|------|------------------------------------------------|
| The worker: the same and another entry from two pages, 2,999, 3,000 and 3,100 ms after the last answer: none, one, one. Requests 3,100 ms apart whose answers would be 2,700 ms apart: one | Answer every request; count from the request |
| A page with the focus, a browser that refuses, a request without a port: no answer, and the next request has one | Answer although nothing was shown; count a request as an answer |
| The common tag and the others; push before and after a page's request: only the page is answered | Answer in the part that both use |
| The page: each kind gives its sound, a question for later by whether the agent waits; answers at 999, 1,000 and 1,001 ms: only the first plays; two answers; none | Play without the limit; play when asking |
| Notifications off, sound off, focus, the end of the login or the role, each before the answer, then on again: silent | Leave the port open |
| An old worker with this page, and an old page with this worker: the notification comes, silent | - |
| The switch: on at first; by hand plays once, also with the focus; another tab, a reload and notifications that come on again play nothing | Play whenever it becomes on |
| Held back: nothing is asked for until the audio runs after an action, and nothing is played later | Take the end of the request to go on for its success; keep the sound for the next action |
| A sound that fails: the next notification, its closing and the registration for push go on | Let the failure through |
| The built client in Chrome, two hidden tabs of one login: the sounds counted at the output | Remove the 3 seconds |
| By the operator: both sounds on a real computer | - |

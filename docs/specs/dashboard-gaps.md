---
title: The last gaps before the bundled dashboard is removed
description: The status line in the agent view, the first effort of a start, sounds at an address that is not secure, and the words that say why.
status: draft
last_updated: 2027-01-02
related_specs: [team-work, starting-agents, notification-sound, page-notification-choices, notifications, closed-notifications, notification-setup-hint, status-line-history, phone-layout, home-screen]
---

# The last gaps before the bundled dashboard is removed

**Purpose.** Four things that the bundled dashboard does and this client does not
([issue 79](https://github.com/sakuraiyuta/kaoiro-client.web/issues/79)). Each follows the
dashboard unless a reason is given. The server does not change and no dependency is added.

An **insecure address** below is a page with `window.isSecureContext` false, such as plain HTTP
on a host other than `localhost`. A **narrow** window is up to 640 pixels wide, as in
[phone-layout](phone-layout.md).

## 1. The status line in the agent view

The agent view (the panel of one agent) gets a section under the usage lines and above the
Settings and filters row. Where there is little room (below) the usage lines are in the settings
dialog, so the section follows the head. It is shown to operators and viewers, also for an agent that is not
connected. It holds the line [as at a desk](team-work.md#what-is-shown), with the same component,
so the text of an agent reaches the page only through the Markdown reader.

A window has **little room** if it is narrow or at most 800 pixels high, and **room** otherwise.

### Little room

The use of the context and the [limits](usage-limits.md) are in the
[settings dialog](agent-settings.md), as on a phone, and the head has the marks of the seat. The
usage is in one of these places at a time, also when the window changes while the dialog is open.
It is not sent to a viewer ([usage limits](usage-limits.md)).

### Closed and open

The section has two states and no second step, in every window. The operator asked for this for a
wide window on 2027-01-02 ([issue 106](https://github.com/sakuraiyuta/kaoiro-client.web/issues/106)),
as it was already where there is little room.

- **Closed**, as at first: one line with a fold button **Work status / 作業状況** that looks and
  works like the folds of the home page, the time written if there is one, and **History** outside
  the button. No text of the line is shown, also a short one. The time is short: the time of day
  for today, else the short month and day and the time, without "Written" / 「に記入」, so that the
  line does not wrap at the standard text size.
- **Open**: the parts and everything after them, with no Show all. The same button closes it. In a
  window that is not narrow the text alone is at most 40 percent of the window high and scrolls.
- The long sample at 390 by 844, standard text size and empty field, fits without scrolling.

The [measures](phone-layout.md#measure) of a closed section hold in a narrow window: 340 and
300 pixels of log. A wide window of 620 pixels height or more holds the send button on screen.

### Either state

The field for a message and the send button stay on the screen also while the section is open:
the text scrolls inside the section and leaves 120 pixels to the transcript and its running work;
beyond that the [rule of the whole view](phone-layout.md#measure) applies. A window too low for
the head, the filters, 120 pixels of log and the field scrolls as a whole.

It is one of the [folds](places.md#folds): it keeps open or closed through updates and resizing,
it is closed when the conversation opens, and a [reload](places.md#after-a-reload) that comes
back to the conversation opens it again. Hidden text and links leave the reading and tab order,
the transcript keeps its reading place, and updates are not read aloud. **Read all** is separate
from opening, and an older answer is ignored. History is there for a written or cleared line
([rules](status-line-history.md#where)), for a viewer too where the server allows it.

No line, or a list that did not arrive: the words of the desk when it is opened. An old line has
no mark of its own: the time says it.

| | Dashboard | Here | Why |
|---|---|---|---|
| Closed | Three lines and 全文を表示 | One line, no text | The operator asked for fully closed or fully open |
| No line | 未設定 | The words of the desk | One component |
| Heading | 状況表示 | 作業状況 | The word this client uses |

Promises, with the checks and what has to make them fail:

1.1. In the agent view, operators and viewers have the section at both widths. Closed it has its
fold button, and the time and History as below; the line itself shows once the button is pressed.
Fails if the section is missing, if the line cannot be opened, or if closing takes the time or
History away; the check does not look at the desk behind it.

| Status line | Closed | Opened |
|-------------|--------|--------|
| Written, short or long | The button, the time and History | The line |
| Cleared | The button and History | The words of the desk |
| Never written, or the list did not arrive | The button alone | The words of the desk |

1.2. In every window closed shows no text, and open shows all with no further button. Check a
long first line that wraps with a paragraph below, a one-line line and a missing one. Measure
closed at 360 by 575, idle and working, in English and Japanese with an older line, open at 390
by 844, closed and open at 1280 by 720, 1366 by 650 and 1440 by 900, and resize across 640
pixels of width and 800 of height. Fails with text in the closed state, Show all when open, a
wrapped closed line, or an open section that pushes the send button off a screen that holds it
closed, and if the usage is in two places or in none.

1.3. Markup of the line becomes markup of the page only through the Markdown reader. Check a cut
and a whole line with HTML and an allowed link (its address and host label). Fails if the head
is written into the page as HTML.

1.4. History opens over the view; Escape returns to that button of the view, with the button of
the desk behind it present. Fails if focus goes elsewhere or the view closes.

1.5. Open it and reload: it is open. Close the conversation and open it again, or open that of
another agent: it is closed. Fails if a reload closes it or if opening a conversation finds it
open.

## 2. The first effort of a start

The server keeps an effort for each persona and answers `launch_defaults` with `defaults`
(persona id to effort). The client asks with the usual request (operators only, version `0`)
when the start dialog opens, and again after a new connection while it is open. Only the answer
of the current open dialog's current live operator connection counts. An error, an old server, a
timeout, a missing or malformed value all mean nothing kept; there is no extra reconnection.
Start never waits for it.

- The first value of **Effort** is the kept value of the chosen persona, if the chosen model
  lists it. Else it is **Default of the engine**.
- A change of persona, model, engine or host starts the choice again, and an earlier pick is
  dropped, as in the dashboard.
- A later answer is applied to the current choices only while the person has not picked. A pick,
  including Default of the engine, stays through a reconnection.
- Start freezes what is sent. A repeated start's fields are already chosen. Nothing later changes
  them or clears the reason of a refusal. The rules of an
  [unlisted choice](starting-agents.md#the-models-of-an-engine) stay.
- A new Muse start follows the same rule. A resumed Muse session neither shows nor sends an
  effort, and a hidden value does not block Start. A copied team follows only its own rules.

| | Dashboard | Here | Why |
|---|---|---|---|
| Nothing kept | The default effort of the model | Default of the engine | The dialog already has that choice |
| New Muse start | No preference | As other engines | One rule for choosing |
| Saved values | Read once for a connection | Read again after a new connection | The dialog may stay open |

Promises:

2.1. A kept value that the model lists is selected and sent; one that it does not list leaves
Default of the engine and sends none. Fails if an unlisted value is applied.

2.2. Changing persona, model, engine or host drops a pick, also one that is still listed and
differs from the next kept value. Fails if the pick stays.

2.3. An answer changes Effort before a pick and not after one, including a pick of Default; also
after a refusal, a repeated start, an old connection behind a new one, closing and reopening, and
a lost role. Check the sent field or its absence. Fails if all answers are ignored or all applied.

2.4. Receiving the answer alone changes no field of a fresh dialog, and a press outside still
closes it; after persona and model are chosen and a value applies, the same press leaves it open.
Fails if receiving it marks an edit, or applying it makes the other edits count as untouched.

## 3. Sounds at an insecure address

A browser allows no notification there, and it can play sounds. Nothing changes at a secure
address.

**The switch.** The [Sound switch](notification-sound.md#the-switch) in Notification items is the
one switch. There it is **off until turned on**: a missing stored value means off. Turning it on
by hand plays the sound of a stopped agent once. The stored key is today's; the address has
storage of its own.

**What counts.** While an operator is signed in, the page keeps observing even with Sound off
or with the focus. Turning Sound on or losing focus never replays an observed event.

- For each look at the waiting list, the first [new entry](notifications.md#what-is-new) whose
  row has Sound on is one candidate.
- For each check of [turn ends](page-notification-choices.md#turn-end-handoff) with due ends, one
  candidate if a row that applies has Sound on, either origin of a carried end included.
- The Notification boxes are not read; their stored values stay.
- A candidate is used up at its look or check even when silent, and is never played later.

A candidate plays if the page does not have the focus, audio is ready, and at least 3000 ms have
passed since the last automatic start of its group (turn ends; all others) in this tab. A dropped
one does not move that time. The manual preview is separate. The two
[sounds](notification-sound.md#the-sounds) are as today. No automatic sound starts before a
press or key on this page and a ready audio; earlier events are dropped. After waiting for the
audio the page checks again that it may play, and nothing starts after the login or the role is
lost. Each tab sounds for itself.

The table says whether a candidate is eligible; manual previews and Push are left out.

| Address | Permission, page switch | Sound | Row: Sound | Page focused | Automatic sound |
|---|---|---|---|---|---|
| Secure | Allowed and on | Any | Any | Any | As [today](notification-sound.md#when-it-sounds) |
| Secure | Anything else | Any | Any | Any | No, as today |
| Insecure | None can be given | Off | Any | Any | No |
| Insecure | None can be given | On | Off | Any | No |
| Insecure | None can be given | On | On | Yes | No |
| Insecure | None can be given | On | On | No | Yes |

**The dialog there.** The line at the top says why (part 4). The Notification boxes are disabled
and clear. The Sound boxes work while Sound is on, whatever the Notification boxes held. The line
about notifications with tabs closed is not there.

**The hint below the bar.** There the [hint](notification-setup-hint.md) says how to turn on
sounds and has no link to the dashboard. It remains the bundled client's, with its dismissal and
storage rules. Turning Sound on hides it for good, also after a reload and in other tabs. A Sound
switch at a secure address does not.

| Use | English | Japanese |
|---|---|---|
| Hint | This address is not https, so notifications are not available. You can still turn on sounds: open Menu, then Notification items, and turn on Sound. | このアドレスは https でないため、通知は使えません。音は鳴らせます。メニューの「通知項目」で「通知音」をオンにしてください。 |

| | Dashboard | Here | Why |
|---|---|---|---|
| First value | On | Off there | It would start to sound without anybody asking |
| While the person looks | Sounds | Silent | One rule with the notification mode |
| Events | Each event sounds directly | One per look or check, 3 s apart per group and tab | The rules of this client's sounds |
| Volume | A slider | None | As everywhere in this client |

Promises:

3.1. With no stored choice the switch reads off there, and no audio is made before any press.
Fails with a first value of on.

3.2. With Sound on, a fresh event of each row and a due turn end sound once while the page has no
focus. With the notification stored off a row still sounds; with its sound off it does not.
Check silence at a focused event and again after focus leaves. Use separate looks outside the
interval. Fails if the Notification box decides or the focus is ignored.

3.3. At a secure address the page plays nothing by itself, checked with no service worker, Sound
on, a prior local press, ready audio and no focus. Use a fresh enabled row that sounds at an
insecure address. Fails if "no notifications" decides in place of the
address.

3.4. In one group, starts at 0 and 3000 ms play and ones at 2000 and 2999 ms do not; the other
group plays at 2000 ms. Repeat without the last event and check silence past 3000 ms. Separately,
with audio unlocked, delay the first playback from 0 to 200 ms. Fresh waits at 3000 and 3200 ms
then give silence and a start, respectively. Check turn ends arriving over 3 seconds apart but due
less than 3 seconds apart. Fails with one clock for both, timing from arrival or keeping a dropped
candidate.

## 4. The words that say why

At an insecure address the reason is the address, not the browser. It replaces the
"not available" words in the three places; [the other reasons](closed-notifications.md), their
order and the removal warning stay.

| Where | English | Japanese |
|---|---|---|
| Menu, beside the disabled switch | This address is not https, so notifications are not available. Turn on sounds in Notification items. | このアドレスは https でないため、通知は使えません。音は「通知項目」でオンにできます。 |
| Notification items, top line | This address is not https, so notifications are not available. Sounds can be played. | このアドレスは https でないため、通知は使えません。音だけ鳴らせます。 |
| Notifications with tabs closed | This address is not https, so notifications with tabs closed are not available. | このアドレスは https でないため、タブを閉じた後の通知は使えません。 |

At a secure address, also where only `PushManager` is missing, the Home Screen sentence is said
only on an iPhone or iPad (the user agent names one, or a Mac reports more than one touch point).
Elsewhere: "Not available in this browser." / 「このブラウザでは使えません。」

Promises:

4.1. At an insecure address each place says its reason above, in both languages. Fails with the
old text or no sentence; the check reads the sentence, not only the absence of iPhone.

4.2. At a secure address the Home Screen sentence is on a matching device and not on another:
check an iPhone, an iPad that reports as a Mac with touch, and a desktop that lacks only
`PushManager`. Fails if it is everywhere or nowhere.

## Small repairs with these

- The Japanese names of three rows use half-width parentheses: 質問 (その場で回答),
  ターン終了 (自分の依頼), ターン終了 (エージェント間).
- The title of a dialog wraps with `word-break: auto-phrase` where the browser knows it.

## Not built

A volume; text of a message in a notification; sounds with all tabs closed; one sound for all
tabs, or silence in a tab because another has the focus, at an insecure address; notifications
in an insecure context; the status line at every seat; a first value for the permission mode.

## Changes to other specs, made with the code

| Spec | Change |
|---|---|
| [team-work](team-work.md), [status-line-history](status-line-history.md#where) | The agent view shows the line and is one more way to History |
| [places](places.md), [phone-layout](phone-layout.md#conversation) | Where the section stands at each width, and the narrow fold |
| [starting-agents](starting-agents.md#start-an-agent) | "At first" of Effort |
| [notification-sound](notification-sound.md), [page-notification-choices](page-notification-choices.md) | Sounds and the two columns at an insecure address |
| [notifications](notifications.md#the-switch), [closed-notifications](closed-notifications.md), [home-screen](home-screen.md#on-iphone-and-ipad) | The words at each place and on which devices |
| [notification-setup-hint](notification-setup-hint.md) | The text and when it goes |
| [features](../features.md) | What is built |

## Measured

Chrome on Linux, the built client of 0.1.1 against a real server with simulated agents.

| Premise | Found |
|---------|-------|
| Plain HTTP under a host name that is not `localhost` | `isSecureContext` false; permission `denied`; no `serviceWorker` |
| Web Audio there | After one press the context runs and an oscillator plays to its end |
| The dashboard there | Plays both sounds, also while the page has the focus |
| This client there | Plays nothing; menu and tabs-closed dialog give the iPhone sentence |
| 360 by 575, English and Japanese, log idle / working | 413 / 365 px; with a closed one-line section of 57 px 356 / 308 px |
| The same with the desk's time words, English, two days old | The line wraps, log 329 / 281 px, below the measures |

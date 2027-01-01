---
title: The last gaps before the bundled dashboard is removed
description: The status line in the agent view, the first effort of a start, sounds at an address that is not secure, and the words that say why.
status: draft
last_updated: 2027-01-02
related_specs: [team-work, starting-agents, notification-sound, page-notification-choices, notifications, closed-notifications, notification-setup-hint, status-line-history, phone-layout]
---

# The last gaps before the bundled dashboard is removed

**Purpose.** Four things that the bundled dashboard does and this client does not
([issue 79](https://github.com/sakuraiyuta/kaoiro-client.web/issues/79)). Each follows the
dashboard unless a reason is given. The server does not change and no dependency is added.

An **insecure address** below is a page with `window.isSecureContext` false, such as plain HTTP
on a host other than `localhost`. A page on `localhost` is secure.

## 1. The status line in the agent view

The agent view (the panel of one agent) gets a section under the usage lines and above the
Settings and filters row, at every width. At a narrow width the usage lines are in the settings
dialog, so the section follows the head.

It has the heading **Work status / 作業状況**, the time the line was written, the **History**
button and the line, all as [at a desk](team-work.md#what-is-shown). It uses the same component,
so the text of an agent reaches the page only through the Markdown reader, and a line that the
server cut has **Read all**.

| Case | What the section shows |
|------|------------------------|
| A line whose first line is read in parts | The parts: state, target, for, next |
| Any other line | The first three lines of the text |
| More than that | Also **Show all / すべて表示**, then **Show less / 折りたたむ**. Open, the section is at most 40 percent of the window high and scrolls |
| No line, a line that did not arrive, a list that did not arrive | The words of the desk |

Each opening of the view starts closed. The choice is not stored. A new version of the line
keeps it open or closed. An old line has no mark of its own: the time says it, with the date
when it is not today. Viewers see the section, as they see the line at a desk. It is shown for
an agent that is not connected too.

| | Dashboard | Here | Why |
|---|---|---|---|
| Closed | Three lines of the text | The parts of the first line | The desk shows parts, and no line is cut in half |
| No line | 未設定 | The words of the desk | One component |
| Heading | 状況表示 | 作業状況 | The word this client uses |

Promises:

1.1. Operators and viewers see in the view the line, its time and History that the desk shows.
Check: render the view with a line, at both widths. Negative control: without the section the
test fails.

1.2. Closed, a line in parts shows the parts and nothing after them, and Show all is there only
if there is more. Check: a line with more below and a line of one line. Negative control: a
button that is always there, and closing by height, fail.

1.3. Markup in the line does not become markup of the page except through the Markdown reader.
Check: a line with HTML and a link. Negative control: writing the head into the page as HTML
fails.

1.4. History opens over the view and closing it returns to the button. Check by keyboard.
Negative control: closing the view when History opens fails.

## 2. The first effort of a start

The server keeps an effort for each persona. The client asks for it with `launch_defaults`
(the reply is `defaults`: persona id to effort) when the start dialog opens, and again after a
new connection while it is open. Only an operator asks. Which effort the server keeps is the
server's rule; the client does not compute it.

- The first value of **Effort** is the value kept for the chosen persona, if the chosen model
  lists it. Else it is **Default of the engine**.
- A change of persona, model, engine or host sets the first value again. An effort picked
  before it is dropped, as in the dashboard.
- A reply that arrives while the dialog is open is applied only if the person has not picked an
  Effort since the last of those changes.
- A first value is not an edit: a dialog that only received it is still closed as an untouched
  one.
- Continuing a saved session is the same as starting. Muse has no effort there, as now.
- A copied team keeps the efforts of its source.
- No value, a failed request, or a value that the model does not list: **Default of the
  engine**, with no message.

| | Dashboard | Here | Why |
|---|---|---|---|
| No value kept | The default effort of the model | Default of the engine | The dialog already has that choice for "nothing chosen" |

Promises:

2.1. With a value kept and listed by the model, Effort starts at it; with one that the model
does not list, at Default of the engine. Check: both cases. Negative control: applying a value
that is not listed fails.

2.2. Changing persona or model drops a picked effort and sets the first value of the new
choice. Negative control: keeping the pick fails.

2.3. A late reply changes Effort only if none was picked. Check: answer after and before a
pick. Negative control: always applying the reply fails.

2.4. A dialog that only received a first value closes without asking. Negative control: counting
it as an edit fails.

## 3. Sounds at an insecure address

A browser allows no notification at an insecure address, and it can play sounds. Nothing here
changes what happens at a secure address.

**The switch.** The [Sound switch](notification-sound.md#the-switch) in **Notification items**
is the one switch. At an insecure address it is **off until turned on**: a missing stored value
means off there. Turning it on by hand plays the sound of a stopped agent once; that press also
lets the browser play. The stored key is the one of today, and an insecure address has storage
of its own.

**When it sounds.** While Sound is on, the operator is signed in and the page does not have the
focus, the page plays the sound itself for:

- a waiting entry that is new by [the rule of notifications](notifications.md#what-is-new), and
- a turn that ended by [the rule of turn ends](page-notification-choices.md#turn-end-handoff).

No notification and no service worker take part. Only the **Sound** box of a row counts; the
Notification boxes are not read and their stored values stay. As today, one entry of a look is
chosen, the first enabled one in the order of the list, and the turn ends of one check make one
sound. The two sounds are the [same](notification-sound.md#the-sounds). A page plays at most one
sound in three seconds for turn ends and one in three seconds for all other entries; a later one
is dropped, not queued. Nothing plays after a login ends or the role is lost. Each tab sounds for
itself. A page that was only loaded stays silent until something is pressed, which the mark
beside the switch already says.

| Address | Notifications switch | Sound | Row: Notification | Row: Sound | Page focused | Notification | Sound |
|---|---|---|---|---|---|---|---|
| Secure | On | On | On | On | No | Yes | Yes (with the notification) |
| Secure | On | On | On | Off | No | Yes | No |
| Secure | On | Off | On | Any | No | Yes | No |
| Secure | On | Any | Off | Any | No | No | No |
| Secure | On | Any | Any | Any | Yes | No | No |
| Secure | Off, blocked or not available | Any | Any | Any | Any | No | No |
| Insecure | Not available | Off (first value) | Not read | Any | Any | No | No |
| Insecure | Not available | On | Not read | On | No | No | Yes (the page) |
| Insecure | Not available | On | Not read | Off | No | No | No |
| Insecure | Not available | On | Not read | Any | Yes | No | No |

**The dialog at an insecure address.** The line at the top says why (see part 4). The
Notification boxes are disabled and clear. The Sound boxes work while Sound is on, whatever the
Notification boxes held. The line about notifications with tabs closed is not there.

**The hint below the bar.** At an insecure address the
[hint](notification-setup-hint.md) says how to turn on sounds and has no link to the dashboard.
It goes for good when Sound is turned on there, as it does when notifications are turned on.

| Use | English | Japanese |
|---|---|---|
| Hint | This address is not https, so notifications are not available. Sounds are: open Menu, then Notification items, and turn on Sound. | このアドレスは https でないため、通知は使えません。音は鳴らせます。メニューの「通知項目」で「通知音」をオンにしてください。 |

| | Dashboard | Here | Why |
|---|---|---|---|
| First value of sound | On | Off at an insecure address | It would start to sound without anybody asking |
| While the person looks at the page | Sounds | Silent | One rule with the notification mode of this client |
| Volume | A slider | None | As everywhere in this client |

Promises:

3.1. At an insecure address with no stored choice, nothing sounds and no audio is set up.
Negative control: a first value of on fails.

3.2. With Sound on, each new entry and each turn end of an enabled row sounds once while the
page has no focus, and not while it has. Check with every row, and with Notification stored off.
Negative control: reading the Notification boxes, or ignoring the focus, fails.

3.3. At a secure address the page plays nothing by itself, also where notifications are not
available. Check: the existing tests, and a secure page without service worker. Negative
control: deciding by "notifications not available" instead of by the address fails.

3.4. Two entries 2 seconds apart make one sound in a group, 3 seconds apart two. Negative
control: no spacing fails.

## 4. The words that say why

At an insecure address the reason is the address, not the browser.

| Where | English | Japanese |
|---|---|---|
| Menu, beside the disabled switch | This address is not https, so notifications are not available. Turn on sounds in Notification items. | このアドレスは https でないため、通知は使えません。音は「通知項目」でオンにできます。 |
| Notification items, top line | This address is not https, so notifications are not available. Sounds can be played. | このアドレスは https でないため、通知は使えません。音だけ鳴らせます。 |
| Notifications with tabs closed | This address is not https, so notifications with tabs closed are not available. | このアドレスは https でないため、タブを閉じた後の通知は使えません。 |

At a secure address where the browser has no notifications or no service worker, the sentence
about the Home Screen is said only on an iPhone or iPad (the user agent names one, or a Mac
reports more than one touch point). Elsewhere: "Not available in this browser." /
「このブラウザでは使えません。」

Promises:

4.1. At an insecure address the three places give the address as the reason and do not mention
iPhone or iPad. Negative control: the old text in any of them fails.

4.2. At a secure address the Home Screen sentence appears only on an iPhone or iPad. Negative
control: showing it everywhere fails.

## Small repairs with these

- The Japanese names of three rows use half-width parentheses: 質問 (その場で回答),
  ターン終了 (自分の依頼), ターン終了 (エージェント間).
- The title of a dialog wraps with `word-break: auto-phrase` where the browser knows it.

## Not built

A volume; text of a message in a notification; sounds with all tabs closed; one sound for all
tabs, or silence in a tab because another one has the focus, at an insecure address;
notifications without https; the status line at every seat; a first value for the permission
mode; asking for the kept efforts again while a start dialog stays open on one connection.

## Changes to other specs, made with the code

| Spec | Change |
|---|---|
| [team-work](team-work.md) | The agent view shows the line too |
| [places](places.md), [phone-layout](phone-layout.md#conversation) | Where the section stands at each width |
| [starting-agents](starting-agents.md#start-an-agent) | "At first" of Effort |
| [notification-sound](notification-sound.md) | A sound without a notification at an insecure address, the first value there, and the row of the differences table about the permission |
| [page-notification-choices](page-notification-choices.md) | The two columns at an insecure address |
| [notifications](notifications.md#the-switch) | The row for an insecure address; the Home Screen sentence |
| [closed-notifications](closed-notifications.md) | The words at an insecure address |
| [notification-setup-hint](notification-setup-hint.md) | The text at an insecure address and when it goes |
| [features](../features.md) | What is built |

## Measured

Chrome on Linux, a page served over plain HTTP under a host name that is not `localhost`.

| Premise | Found |
|---------|-------|
| `isSecureContext`, notifications, service worker | False; permission `denied`; no `serviceWorker` |
| Web Audio there | After one press the context is `running` and an oscillator plays to its end |
| The dashboard there | Plays both of its sounds, and plays them while the page has the focus |
| This client there (0.1.1) | Plays nothing; the menu and the tabs-closed dialog give the iPhone sentence |

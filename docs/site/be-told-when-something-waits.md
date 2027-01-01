---
title: Be told when something waits
description: Turn on notifications of your browser, also for the time when all tabs are closed.
status: draft
last_updated: 2027-01-01
---

# Be told when something waits

[日本語](ja/be-told-when-something-waits.md)

The bar at the top counts what waits for you, and the title of the page shows the number too. This page is for
an **operator**.

**In short:** in the bar, open **Menu**, select **Notifications: off** and allow notifications if the browser asks. For
the time when all tabs are closed, select **Notifications with tabs closed** there.

![The window Notifications with tabs closed: warnings, the switch, the choice to notify when a turn ends and the
agents for which it applies](../images/site-notify-en.png)

## While a page of the client is open

1. Open **Menu**, select **Notifications: off**, and allow notifications if the browser asks.
2. The button reads **Notifications: on**. If the browser blocks notifications for this site, the page says so: change
   that in the settings of the browser.

While you are not looking at the client, as when you use another tab or app, the client asks your browser to notify you
of new questions, permission requests that you can answer here, raised marks and errors in **Waiting for you**. The
notification names the agent and what kind of thing it is. It never contains the text of a question.

A short sound can come with a notification. It is a different one when an agent cannot go on without you. **Sound: on**
beside the other button turns it off. After you load the page, the sound can stay silent until you press something on
it.

Use a browser that supports notifications, and open an address that starts with `https://`. On the
computer that serves the client, `http://localhost` works too.

The page has to stay open. A phone can pause a page in the background, and then nothing is told until it runs again.

## With all tabs closed

You need a server that has [push turned on](../guides/deployment.md#the-kaoiro-server): ask the person who runs it. In a
[client at another address](get-started.md#log-in-to-a-client-at-another-address) you also need a server of
`v2026.12.28.1` or newer and **Stay logged in on this browser** at the login.

1. Open **Menu** and select **Notifications with tabs closed**.
2. In the window, select **Notifications: off** to turn them on, and allow them if the browser asks.

What can arrive:

- a permission request, and a question that you answer on the spot,
- while **Also notify when a turn ends** is ticked, that an agent ended its turn and waits for input. Untick an agent
  under **Agents whose finished turns are notified** to leave it out.

Marks, questions left for later and errors do not arrive this way. Several waits can come as one, and one can be lost.

## Before you rely on it

- After about three days without reopening the client, you may still get notifications, but without agent names.
- The name of the agent can appear on the lock screen. Use a private device.
- If the legacy dashboard sends notifications too, you may get two.
- **Log out** (at another address, **End the login saved in this browser**) asks for the notifications to stop too. If
  that is not confirmed, clear this site's data in the browser settings before you share the device.

## Details

- [Notifications](../specs/notifications.md)
- [Sound of a notification](../specs/notification-sound.md)
- [Notifications with tabs closed](../specs/closed-notifications.md)

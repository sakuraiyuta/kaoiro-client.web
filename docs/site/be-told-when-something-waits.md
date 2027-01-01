---
title: Be told when something waits
description: Turn on notifications of your browser, choose what they tell you, also with all tabs closed.
status: draft
last_updated: 2027-01-02
---

# Be told when something waits

[日本語](ja/be-told-when-something-waits.md)

The bar at the top counts what waits for you, and the title of the page shows the number too. This page is for
an **operator**.

**In short:** open **Menu** in the top bar. If notifications are available,
select **Notifications: off** to turn them on. If the page says the address
is not https, you can turn on **Sound** under **Notification items**.
For notifications when all tabs are closed, select **Notifications with
tabs closed** in the same menu.

## While a page of the client is open

If the page says the address is not https, you can use sound alone.
Open **Menu**, then **Notification items**. The **Notification** column
is disabled and **Sound** starts off. Turn it on to hear a sample, then
choose items in the **Sound** column. After each reload, press something
on the page before leaving the tab. Each tab can sound while you look
elsewhere.

To get notifications, use a browser that supports them and open an address
that starts with `https://`. On the computer that serves the client,
`http://localhost` and `http://127.0.0.1` work too.

1. Open **Menu**, select **Notifications: off**, and allow notifications if the browser asks.
2. The button reads **Notifications: on**. If the browser blocks notifications for this site, the page says so: change
   that in the settings of the browser.
3. To choose what to be told, select **Notification items** in the same menu.

Notifications come while you are not looking at the client, as when you use another tab or app. They name the agent
and the kind of thing, or say how many turns ended. They never contain the text of a question.

A short sound comes with a notification. It is different when an agent
cannot go on without you. After loading the page, you may need to press
something on it before sounds can play.

The page has to stay open. A phone can pause a page in the background, and then nothing is told until it runs again.

## Choose what to be told

The picture and table below show the choices when notifications are available.

![The window Notifications for this page: the switch for the sound, and a table with seven items and a box each for the
notification and its sound](../images/site-notify-items-en.png)

| Item | It tells you that | Both boxes at first |
|---|---|---|
| **Permission request** | an agent asks for a permission that you can give or deny here | On |
| **Question (answer now)** | an agent waits for your answer | On |
| **Question for later** | an agent left you a question and does not wait for the answer | On |
| **Action needed** | an agent added a mark that asks you to act | On |
| **Ended with an error** | the turn of an agent ended with an error | On |
| **Turn ended (your request)** | an agent ended its turn and waits for input | On |
| **Turn ended (between agents)** | the same, for a turn that started only from messages between agents | Off |

- When notifications are available, untick **Notification** to leave an
  item out. Untick only **Sound** to get it without a sound.
- **Sound: on** above the table turns off all sounds.
- The **Action needed** row is only for the marks that agents add. Permission requests and questions have their own rows.
- If the window says that notifications are off, turn them on in **Menu**. You can choose the items before that.
- [Notifications with tabs closed](#with-all-tabs-closed) are configured separately.

### When a turn ends

- When an agent finishes its work and waits for input, the notification comes shortly after. It does not come if you are
  looking at the client then, or if the agent starts its next work right away.
- Turns that end close together come as one notification with their number. A later one can replace an earlier one.
- If the page has been in the background for long and turns end one after another, they can come together, one or two
  minutes late.
- If messages between agents follow before that notification comes, and you are still not looking, you are told after
  that later turn, which can take long. It does not come if you are looking at the client when that turn ends, or if the
  connection is lost meanwhile.

## With all tabs closed

You need a server that has [push turned on](../guides/deployment.md#the-kaoiro-server): ask the person who runs it. In a
[client at another address](get-started.md#log-in-to-a-client-at-another-address) you also need a server of
`v2026.12.28.1` or newer and **Stay logged in on this browser** at the login.

![The window Notifications with tabs closed: warnings, the switch, the choice to notify when a turn ends and the
agents for which it applies](../images/site-notify-en.png)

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
- Notifications that you turned on in the legacy dashboard do not turn on those of an open page here. If you use both, or
  also turn on notifications with tabs closed, you may get two for the same thing.
- **Log out** (at another address, **End the login saved in this browser**) asks for the notifications to stop too. If
  that is not confirmed, clear this site's data in the browser settings before you share the device.

## Details

- [Notifications](../specs/notifications.md)
- [Notification items](../specs/page-notification-choices.md)
- [Sound of a notification](../specs/notification-sound.md)
- [Notifications with tabs closed](../specs/closed-notifications.md)

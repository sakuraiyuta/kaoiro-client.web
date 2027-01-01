---
title: Notification setup hint
description: A one-time hint for people who open the bundled client.
status: accepted
last_updated: 2027-01-02
related_specs: [bundled-notifications, notifications, notification-sound]
---

# Notification setup hint

**Purpose.** Help an operator find the page notification and sound settings
when opening kaoiro://agents from the server bundle.

## When the hint appears

Show a dismissible message just below the top bar, at the start of the
scrolling workspace, after the connection establishes operator or admin
access in the server bundle. Only the message text has `role="status"`.
The empty status region exists before its text is inserted.
The dismiss button sits outside that region. Keep keyboard focus
and ongoing speech in place. Use the browser profile and origin as its scope.
A viewer, a signed-out page and the separate-origin build do not show it.

Check the existing page notification switch. The hint is eligible while that
switch is off. A working registration for
[notifications with tabs closed](closed-notifications.md) does not count as
the page switch. A person who uses only closed-tab notifications can still
need the page settings and their sound. If the page switch is preparing, wait
for it to settle before showing the hint.

| Condition | English | Japanese |
|---|---|---|
| Page notifications are off or need setup to be retried | To get notifications while this page is open, open Menu and turn on Notifications. Open Notification items to choose when to receive a notification and sound. | この画面を開いている間に通知を受け取るには、メニューで通知をオンにしてください。通知項目で、通知と音を出す項目を選べます。 |
| The browser denied notifications | This browser blocks notifications for this site. Open Menu for details. | ブラウザーがこのサイトの通知をブロックしています。メニューで説明を確認してください。 |
| The page is outside a secure context | This address is not https, so notifications are not available. You can still turn on sounds: open Menu, then Notification items, and turn on Sound. | このアドレスは https でないため、通知は使えません。音は鳴らせます。メニューの「通知項目」で「通知音」をオンにしてください。 |
| Secure context with no notification or worker API | Open Menu for notification availability on this browser. | このブラウザーで通知が使えるか、メニューで確認してください。 |

The insecure-context branch takes precedence over browser permission.
It has no link. In this branch Sound takes the place of the notification
switch for hiding the hint and saving dismissal, including across tabs.
In a secure context Sound alone never dismisses the hint.
Reuse the menu's existing availability explanation for browser and
Home Screen requirements. The hint never asks for browser permission itself.

## When the hint goes away

Save one flag in existing per-origin browser storage, when the person presses
**Dismiss** / **閉じる** or when the page notification switch reaches On.
While the page switch is On the hint stays hidden. Open tabs observe that
flag through the existing storage event path. A separate origin keeps its
own settings and receives no hint. Closed-tab push choices and their
subscription are independent of this hint.

If storage cannot be read, omit the hint. When a dismissal or a successful
On cannot be written, hide it for the current document. A freshly loaded
document with readable storage but no saved flag can show it again. There is
no probe write, retry loop or second key. Before dismissal or successful On,
reloading can show the hint again.

## Checks and documentation

Check off, preparing, successful On, refused permission, insecure HTTP,
unavailable APIs, viewer and the separate-origin build. Check that a
change to the connection status does not announce the hint again, and check
that the hint is announced once when it appears. Check dismissal
across reload and a second tab, failed writes, failed reads, and a closed-tab
subscription with the page switch off. Disable the done-flag check in a test
copy and verify that the cross-tab dismissal check fails.

At implementation, add this hint to [Features](../features.md) and to the
English and Japanese guides **Get started** and **Be told when something
waits** from [PR 47](https://github.com/sakuraiyuta/kaoiro-client.web/pull/47).
Capture the bundled workspace with the hint visible in both languages.
The main kaoiro repository's trial manual also updates the first-run steps
and recaptures those screenshots as part of the trial documentation update.

Estimate for code, copy, tests and documentation: +95–145 / −0–10 lines,
excluding screenshots. No server or subscription change.

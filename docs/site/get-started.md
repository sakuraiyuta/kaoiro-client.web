---
title: Get started
description: What you need, how to log in, stay logged in and log out.
status: draft
last_updated: 2027-01-01
---

# Get started

[日本語](ja/get-started.md)

This client is a web page that shows what your teams of agents are doing and lets you answer them. It talks to a kaoiro
server, and you approve the login in the dashboard of that server.

**In short:** open the client from a bookmark, select **Get a code**, approve the same code in the dashboard, and your
desks appear.

![The login page: what logging in does, the choice to stay logged in and the button Get a code](../images/site-login-en.png)

## What you need

- The address of the client, from the person who runs your kaoiro server. Keep it as a bookmark, and do not open the
  client from a link that somebody sent you.
- Access to that server. As an **operator** you can answer and act. As a **viewer** you only look.
- A server with kaoiro `v2026.12.27.1` or newer. Some functions need a newer one, and the pages say which.

## Log in

1. If the device is yours alone, you can tick **Stay logged in on this browser**.
2. Select **Get a code**. The page shows a code and **Open the approval page**.
3. Open it and approve the login in the dashboard. Do this only if you started the login just now yourself, and only if
   both pages show the same code.
4. Go back to the client. The list of desks appears.

The code is valid for a few minutes, and the page says how many. **Cancel** gives up. If the page says "No answer from
the server", the server may be unreachable, or it may not allow this client yet: tell the person who runs the server.

## Find your way

The bar at the top shows whether the client is connected and, for an operator, what waits. Your account, the logout and the choice
between English and 日本語 are under **Menu** in the bar. Before the login, a wide window shows
the language in the bar itself. Light or dark follows your system.
User and server settings are not here: they are in the dashboard of your server.

![The bar with its menu open: the switch for notifications, notifications with tabs closed, the language, the account
and Log out](../images/site-menu-en.png)

## Stay logged in and log out

- Without **Stay logged in on this browser**, the login ends when you close the tab. **Log out** ends it at once.
- With it, the login can last up to 30 days. The button reads **End the login saved in this browser**.
- When a login ends soon, the page says so. You approve it again as above.
- If the page warns about other tabs after you log out, do what it says.
- Logging out removes the login from this browser only. It does not cancel a copy somewhere else. If you lose a device,
  tell the person who runs the server ([what they can do](../guides/deployment.md#a-lost-device)).

## Details

- [Login](../specs/connection.md#login) and [the life of a login](../specs/connection.md#the-life-of-a-login)
- [Roles](../specs/connection.md#roles-and-capabilities)
- [What the server needs](../guides/deployment.md#the-kaoiro-server) and
  [rules for the person](../guides/deployment.md#rules-for-the-person)

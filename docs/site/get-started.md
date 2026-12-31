---
title: Get started
description: What you need, how to log in, stay logged in and log out.
status: draft
last_updated: 2027-01-01
---

# Get started

[日本語](ja/get-started.md)

This client is a web page that shows what your teams of agents are doing and lets you answer them. It comes with the
kaoiro://agents server: open the address of the server to use it.

**In short:** open the address of your server from a bookmark, enter the **Shared token** or select **Log in with …**,
and your desks appear.

## What you need

- The address of the server, from the person who runs it. Keep it as a bookmark, and do not open it from a link that
  somebody sent you.
- Access to that server. As an **operator** you can answer and act. As a **viewer** you only look.
- Something to log in with: the shared token that you got from that person, or a Google, GitHub or Nextcloud account
  that they have registered.

Some functions do not work with an older server. The pages say which version they need.

## Log in

The page shows only what your server offers. Use one of these:

- Enter the token under **Shared token** and select **Log in**. If it is not accepted, enter it again: the field is
  emptied each time.
- Select **Log in with Google**, **Log in with GitHub** or **Log in with Nextcloud**. Sign in on the page of that
  service, and you come back here.

When the list of desks appears, you are logged in.

| The page says | What to do |
|---|---|
| This account is not allowed to log in. | Ask the person who runs the server to register your account |
| This login attempt ended. Please log in again. | Select the button again. Opening another tab in between can cause this |
| This server offers no login method. | Tell the person who runs the server |
| Open … from the trial launcher to log in. | Always open the trial from its launcher |

## Find your way

The bar at the top shows whether the client is connected and, for an operator, what waits. Your account, the logout and
the choice between English and 日本語 are there too. On a narrow window they are under **Menu**. Light or dark follows your
system. User and server settings are not here: they are in the legacy dashboard. **Open the legacy dashboard** is on the
login page and in the account menu.

## How long a login lasts, and logging out

- The login stays when you close the tab. It ends when you do not use it for three days, and after 30 days at the
  latest. Then you log in again.
- **Log out** asks first. It also logs you out of the legacy dashboard in this browser, and stops the notifications that
  come while tabs are closed.
- If the page says "Could not confirm logout", select **Try logging out again**. Otherwise you may be logged in again
  when you reopen the page.
- If you lose a device, tell the person who runs the server ([what they can do](../guides/deployment.md#a-lost-device)).

## Log in to a client at another address

The client can also be hosted alone, at another address than the server. That is the one whose login page has the button
**Get a code**. It needs a server of `v2026.12.27.1` or newer.

![The login page of a client at another address: what logging in does, the choice to stay logged in and the button Get a code](../images/site-login-en.png)

1. If the device is yours alone, you can tick **Stay logged in on this browser**.
2. Select **Get a code**, then **Open the approval page**.
3. Approve the login in the dashboard of the server. Do this only if you started the login just now yourself, and only
   if both pages show the same code.
4. Go back to the client. The list of desks appears.

- Without the tick, the login ends when you close the tab. With it, it can last up to 30 days. When it ends soon, the
  page says so, and you approve it again.
- Logging out removes the login from this browser only. If the page then warns about other tabs, do what it says.
- If the page says "No answer from the server", the server may be unreachable, or it may not allow this client yet: tell
  the person who runs the server.

## Details

- [Login with the server's own client](../specs/server-bundle.md#opening-and-signing-in) and
  [logging out](../specs/server-bundle.md#session-changes-and-logout)
- [Login at another address](../specs/connection.md#login) and
  [the life of a login](../specs/connection.md#the-life-of-a-login)
- [Roles](../specs/connection.md#roles-and-capabilities)
- [What the server needs](../guides/deployment.md#the-kaoiro-server) and
  [rules for the person](../guides/deployment.md#rules-for-the-person)

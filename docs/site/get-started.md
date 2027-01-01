---
title: Get started
description: What you need, how to log in, stay logged in and log out.
status: draft
last_updated: 2027-01-01
---

# Get started

[日本語](ja/get-started.md)

This client, kaoiro-client.web, is a web page that shows what your teams of agents are doing and lets you answer them. It
comes with the kaoiro://agents server: open the address of the server to use it.

**In short:** open the address of your server from a bookmark, enter the **Shared token** or select **Log in with …**,
and your desks appear.

![The login page: the field for the shared token, the buttons for Google, GitHub and Nextcloud, and the link to the
legacy dashboard](../images/site-login-server-en.png)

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
| Open kaoiro://agents from the trial launcher to log in. | Always open the trial from its launcher |

## Find your way

This section and the next one are about the client that comes with the server.

The bar at the top has the logo at its left end, or only its face in a narrow window. It shows whether the client is
connected and, for an operator, what waits. The rest is under **Menu** in the bar: the notifications for an operator, the
choice between English and 日本語, the versions of the client and the server, and **Log out**. Before the login, a wide
window shows the language in the bar itself. Light or dark follows your system.

![The bar with its menu open: the switch for notifications, notifications with tabs closed, the language, the link to the
legacy dashboard, the versions and Log out](../images/site-menu-en.png)

Server settings are not here: they are in the legacy dashboard. **Open the legacy dashboard** is on the login page and
under **Menu**.

## How long a login lasts, and logging out

- The login stays when you close the tab. It ends when you open neither the client nor the legacy dashboard for three
  days. While a page stays open, the login goes on, even if you do nothing. After 30 days it ends in any case, and you
  log in again.
- **Log out** asks first. It also logs you out of the legacy dashboard in this browser, and stops the notifications that
  come while tabs are closed.
- If the page says "Could not confirm logout", select **Try logging out again**. Otherwise you may be logged in again
  when you reopen the page.

## Log in to a client at another address

The client can also be hosted alone, at another address than the server. That is the one whose login page has the button
**Get a code**. It needs a server of `v2026.12.27.1` or newer.

![The login page of a client at another address: what logging in does, the choice to stay logged in and the button Get a code](../images/site-login-en.png)

1. If the device is yours alone, you can tick **Stay logged in on this browser**.
2. Select **Get a code**, then **Open the approval page**.
3. Approve the login on that page. Do this only if you started the login just now yourself, and only
   if both pages show the same code.
4. Go back to the client. The list of desks appears.

- Without the tick, the login ends when you close the tab. With it, it can last up to 30 days. When it ends soon, the
  page says so, and you approve it again.
- Logging out removes the login from this browser only. If you ticked the choice, the button reads **End the login saved
  in this browser**. If the page then warns about other tabs, do what it says.
- If the page says "No answer from the server", the server may be unreachable, or it may not allow this client yet: tell
  the person who runs the server.

## If you lose a device

Tell the person who runs the server how you logged in on it. They can stop that login:

- **Google, GitHub or Nextcloud:** they remove your account from the list of allowed accounts. That stops your logins on
  all devices. Before they add it again, sign the lost device out at that service. If it is still signed in there, it can
  log in anew at any time. Its old login can also work again until it is 30 days old.
- **Shared token:** they change the token and start the server with the new settings. With Docker Compose that is
  `docker compose up -d`; after `docker compose restart` the old token still works. Everybody who used the old token
  needs the new one.
- **A code, at another address:** they can also refuse all logins of that kind
  ([lost device](../guides/deployment.md#a-lost-device)).

For the person who runs the server: [what stops a login](https://github.com/sakuraiyuta/kaoiro/blob/11606031a290a47b60bcc7c894b785db3f836b21/docs/architecture/security-boundaries.md#known-gaps-design-choices-and-not-yet-addressed).

## Details

- [Login with the server's own client](../specs/server-bundle.md#opening-and-signing-in) and
  [logging out](../specs/server-bundle.md#session-changes-and-logout)
- [Login at another address](../specs/connection.md#login) and
  [the life of a login](../specs/connection.md#the-life-of-a-login)
- [Roles](../specs/connection.md#roles-and-capabilities)
- [What the server needs](../guides/deployment.md#the-kaoiro-server) and
  [rules for the person](../guides/deployment.md#rules-for-the-person)

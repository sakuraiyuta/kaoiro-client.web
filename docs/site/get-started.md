---
title: Get started
description: What you need, how to log in, stay logged in and log out.
status: draft
last_updated: 2027-01-02
---

# Get started

[日本語](ja/get-started.md)

This client, kaoiro-client.web, is a web page that shows what your teams of agents are doing and lets you answer them. It
comes with the kaoiro://agents server: open the address of the server to use it.

**In short:** open the address of your server from a bookmark. Enter the **Shared token** and select **Log in**, or select
**Log in with …**, and your desks appear. If you see **Get a code**, go to
[Log in to a client at another address](#log-in-to-a-client-at-another-address).

![The login page: the field for the shared token, the buttons for Google, GitHub and Nextcloud, and the link to the
legacy dashboard](../images/site-login-server-en.png)

## What you need

- The address to open, from the person who runs the server. Keep it as a bookmark, and do not open it from a link that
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

| The page says | What to do |
|---|---|
| This account is not allowed to log in. | Ask the person who runs the server to register your account |
| This login attempt ended. Please log in again. | Select the button of the same service again. A login started in another tab can cause this |
| This server offers no login method. | Tell the person who runs the server |
| Open kaoiro://agents from the trial launcher to log in. | Always open the trial from its launcher |

## Find your way

The bar at the top shows a message while the client connects or has lost the connection and, for an operator, how much
waits. The language, notifications for an operator and **Log out** are under **Menu** in the bar. Before login, Menu is
available at every width and holds the language and **Custom CSS**.

![The bar with its menu open: notification settings, page and record actions, language, Logged in, the link to the
legacy dashboard, the versions and Log out](../images/site-menu-en.png)

In the server's own client, **Menu** also has the versions and **Open the legacy dashboard**, where you change server
settings.

After login, select the logo in the top bar to return to the list of desks.

The [notifications](be-told-when-something-waits.md) hint for an operator
goes away when you select **Dismiss** or turn on notifications. If it says
the address is not https, turning on **Sound** also dismisses the hint.

## Login expiry and logout in the server's own client

- Closing the tab does not end the login. If you open neither this client nor the legacy dashboard for three days, you
  have to log in again. Even while a page stays open, a login lasts 30 days at most.
- **Log out** asks first. In this browser it also logs you out of the legacy dashboard, and it asks for the notifications
  that come while tabs are closed to stop.
- If the page says "Could not confirm logout", select **Try logging out again**. If it could not confirm that
  notifications stopped, clear this site's data in the browser settings before you share the device.

## Log in to a client at another address

If you see **Get a code**, the client and server have different addresses. The server has to be
`v2026.12.27.1` or newer, and you approve with a registered Google, GitHub or Nextcloud account.

![The login page of a client at another address: what logging in does, the choice to stay logged in and the button Get a code](../images/site-login-en.png)

1. If the device is yours alone, you can tick **Stay logged in on this browser**.
2. Select **Get a code**, then **Open the approval page**.
3. Approve the login on that page. Do this only if you started the login just now yourself, and only
   if both pages show the same code.
4. Go back to the client. The list of desks appears.

- If you do not select **Stay logged in on this browser**, the login ends when you close the tab. If you do, it lasts up
  to 30 days. The page says when it ends soon, and you approve it again.
- If you chose to stay logged in, the button to log out reads **End the login saved in this browser**. After you log
  out, you stay logged in on the approval page. If the page shows a warning, do what it says.
- If the page says "No answer from the server", the server may be unreachable, or it may not allow this client yet: tell
  the person who runs the server.

## If you lose a device

Tell the person who runs the server how you logged in, whether you approved a code on that device, and with which account.
They can stop the logins:

- **Google, GitHub or Nextcloud, also if you approved a code with it:** they remove your account from the list of allowed
  accounts, which stops your logins on all devices. Before they add it again, sign the lost device out in the settings of
  that service, or it may be able to log in again. A login from before can also work again until it is 30 days old.
- **Shared token:** they change the token and start the server with the new settings (with Docker
  Compose `docker compose up -d`; `restart` keeps the old token). Anyone using the old token needs the new one.
- **Code:** they revoke all code-based logins. Everyone affected must approve access again.

For the person who runs the server: [what stops a login](https://github.com/sakuraiyuta/kaoiro/blob/11606031a290a47b60bcc7c894b785db3f836b21/docs/architecture/security-boundaries.md#known-gaps-design-choices-and-not-yet-addressed).

## Details

- [Login with the server's own client](../specs/server-bundle.md#opening-and-signing-in) and
  [logging out](../specs/server-bundle.md#session-changes-and-logout)
- [Login at another address](../specs/connection.md#login) and
  [the life of a login](../specs/connection.md#the-life-of-a-login)
- [Roles](../specs/connection.md#roles-and-capabilities)
- [What the server needs](../guides/deployment.md#the-kaoiro-server) and
  [rules for the person](../guides/deployment.md#rules-for-the-person)

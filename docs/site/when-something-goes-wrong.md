---
title: When something does not go as expected
description: A lost connection, an unknown outcome, an error and a stopped permission setting.
status: draft
last_updated: 2027-01-01
---

# When something does not go as expected

[日本語](ja/when-something-goes-wrong.md)

This page is for an **operator**. In most of these cases the client says what to do.

**In short:** read what the client says, and look at the state before you do something again. When a change to an agent
or a desk gets no answer, the client does not send it again by itself, also after it reconnects.

## The connection is lost

The bar says **Not connected. Trying again shortly.** and the time of the state that you see. What is shown can be old,
and nothing can be sent. **Try now** tries again at once. Text that you have written stays.

![The top bar while the connection is lost, with the time of the state shown and the button Try now](../images/site-lost-en.png)

## There was no answer

A request can have arrived even if no answer came back. A note or the line below a field says so. Look at the
conversation or at the state of the agent before you try again. A note stays until you close it.

## A turn ended with an error

Under **Waiting for you**, the entry says **Ended with an error**, with details if there are any, such as a usage limit
that was reached. It goes when you select a tab or window that has the agent's conversation open, or when the agent
finishes a later turn.

To try again, open the conversation and select **Put the last instruction back in the field** below the error, if it is
there. It restores only the text of the last instruction before the error, not its files. Check that it is the one you
mean, then select **Send**. The button can be used while the field is empty.

## Permission settings must be reapplied

An agent can stop because its permission setting could not be confirmed or applied. Under **Waiting for you** it says
that it cannot go on until the settings are applied again.

1. Select **Open permission settings**.
2. Read the values and warnings, and do the checks that the window asks for. Then select **Reapply the same permission
   settings**. If that button is not there, choose from the values offered and select **Apply**. If neither is possible,
   follow the instructions on screen.
3. Send a cancelled instruction again if you still need it.

![The settings of an agent that is stopped: the values to reapply and the button to reapply the same permission
settings](../images/site-recovery-en.png)

## Details

- [Connection and requests](../specs/connection.md#requests)
- [Recovering from a permission block](../specs/permission-recovery.md)

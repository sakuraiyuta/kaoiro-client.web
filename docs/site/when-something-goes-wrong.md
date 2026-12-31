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

To try again, open the conversation and select **Put the last instruction back in the field** at that turn. The text of
the instruction before it is then in the field. Files do not come back. Check that it is the one you mean, then select
**Send**. The button can be used while the field is empty.

## Permission settings must be reapplied

An agent can stop because its permission setting could not be confirmed or applied. Under **Waiting for you** it says
that it cannot go on until the settings are applied again.

1. Select **Open permission settings**.
2. If **Reapply the same permission settings** is there, select it. If not, choose from the values offered and select
   **Apply**. If none are offered, follow what the window says.
3. Send your instruction again if it was cancelled.

![The settings of an agent that is stopped: the values to reapply and the button to reapply the same permission
settings](../images/site-recovery-en.png)

This needs kaoiro://agents `v2026.12.28.1`.

## Details

- [Connection and requests](../specs/connection.md#requests)
- [Recovering from a permission block](../specs/permission-recovery.md)

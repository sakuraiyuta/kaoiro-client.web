---
title: Talk to an agent
description: Read what an agent did, write to it with files and ask it to stop.
status: draft
last_updated: 2026-12-30
---

# Talk to an agent

[日本語](ja/talk-to-an-agent.md)

A **conversation** is where you read what one agent did and write to it. This page is for an **operator**. A viewer sees
who the agent is and its state, but no messages.

**In short:** at a desk, select the agent, write in **Message to …** and select **Send**.

![The conversation with Kuroe: its state and context above, the messages, the button to stop the work, and the field with
the buttons to attach files and to send](../images/site-talk-en.png)

## Open a conversation

At a desk, select an agent. An entry for a raised mark or an error has **Conversation**, and a question or permission
card that you opened from **Waiting for you** has **Open conversation with …**. **Close** or Escape takes you back.

## Read what it did

The conversation opens at the newest entry. **Show earlier entries** brings older ones. Tick **Messages between agents**
or **Tools and system** to see those too. The head shows the agent's state, model, context use and limits. In a narrow
window the boxes read **Messages** and **Tools**, and model, context and limits are under **Settings**.

## Write to it

1. Write in **Message to …**.
2. Select **Send**, or press **Ctrl + Enter**. Once the server passes it on, the line below the field says "Passed on
   to the agent's computer."

If it says that there was no answer, the message may have arrived: look at the conversation before you send it again.
An unsent draft stays while the page is open. At a desk with a lead, you can also write to the lead right there.

## Send files

- Select **Attach files** (the paperclip), paste, or drop files on the field. A message takes up to 10 files of up to 128
  MB each: images, text, PDF and Office files, as far as the agent takes them. The page says what it does not take.
- While files are uploading, **Cancel** stops it. A message that was not taken can be put back into the field.

## Stop its work

**Stop the current work** is there only while the agent works. It asks for the current work to stop. The agent stays,
and you can go on writing. Look at its state and the conversation to see what happened.

## Good to know

- While the agent is not connected, you cannot write to it. An operator can
  [restore it](../specs/starting-agents.md#restore).
- While one question or permission waits, a button above the field reads **Answer the question** or **Answer the
  permission request** (**Answer** in a narrow window). With more, it shows how many and opens a list.

## Details

- [Conversation](../specs/phone-layout.md#conversation) and [where it opens](../specs/moving-around.md#where-a-conversation-opens)
- [Attachments](../specs/attachments.md)
- [Cards in a conversation](../specs/conversation-cards.md)

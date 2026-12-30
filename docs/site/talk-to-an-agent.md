---
title: Talk to an agent
description: Read what an agent did, write to it with files and stop its work.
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

At a desk, select an agent. A card has **Open conversation with …**, and an entry that waits can have
**Open conversation**. **Close** or Escape leads back to where you were.

## Read what it did

The conversation opens at the newest entry. **Show earlier entries** brings older ones. Tick **Messages between agents**
or **Tools and system** to see those too. The head shows the state of the agent, its model, how full its context is and
the limits of its account.

## Write to it

1. Write in **Message to …**.
2. Select **Send**, or press **Ctrl + Enter**. The line below the field then says "Passed on to the agent's computer."

If it says that there was no answer, the message may have arrived: look at the conversation before you send it again.
What you wrote stays while the page is open. At a desk with a lead, you can also write to the lead right there.

## Send files

- Select **Attach files** (the paperclip), paste, or drop files on the field. A message takes up to 10 files of up to 128
  MB each: images, text, PDF and Office files, as far as the agent takes them. The page says what it does not take.
- While files are uploading, **Cancel** stops it. A message that was not taken can be put back into the field.

## Stop its work

**Stop the current work** is there only while the agent works. It stops the work, not the agent, and you can go on
writing. The page then says "The stop was passed on."

## Good to know

- While the agent is not connected, you cannot write to it. An operator can
  [restore it](../specs/starting-agents.md#restore).
- When the agent waits for you, a button above the field opens the card: **Answer the permission request**, **Answer the
  question** or how many wait.

## Details

- [Conversation](../specs/phone-layout.md#conversation) and [where it opens](../specs/moving-around.md#where-a-conversation-opens)
- [Attachments](../specs/attachments.md)
- [Cards in a conversation](../specs/conversation-cards.md)

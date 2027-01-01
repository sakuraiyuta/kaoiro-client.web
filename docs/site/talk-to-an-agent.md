---
title: Talk to an agent
description: Read what an agent did, write to it with files and ask it to stop.
status: draft
last_updated: 2027-01-02
---

# Talk to an agent

[日本語](ja/talk-to-an-agent.md)

A **conversation** is where you read what one agent did and write to it. This page is for an **operator**. A viewer sees
who the agent is and its state, but no messages.

**In short:** at a desk, select the agent, write in **Message to …** and select **Send**.

![The conversation with Kuroe: its state and context, Work status and History above the messages, the button to stop the
work, and the field with the buttons to attach files and to send](../images/site-talk-en.png)

## Open a conversation

At a desk, select an agent. Some entries under **Waiting for you**, and the cards that you open from there, also have a
link to the conversation. **Close** or Escape takes you back.

## Read what it did

The conversation opens at the newest entry. **Show earlier entries** brings older ones. Tick **Messages between agents**
or **Tools and system** to see those too.

The top of the conversation shows the agent's state, model, context use
and limits. **Work status** shows what the agent wrote about its work.
Select **History** to see earlier entries.

- If the window is 640 px wide or less, or 800 px high or less, select the
  **Work status** row to open it. Look under **Settings** for context use
  and limits.
- Only in a narrow window (640 px or less) does the model also move to
  **Settings**. The checkboxes then read **Messages** and **Tools**.

A diagram that was written in Mermaid is shown as a picture. A wide one scrolls sideways. **Show the text** below it
shows what was written. If it cannot be drawn, the text stays and a line says so. In one message, only the first 20
diagrams are shown as pictures. Any after those stay as text.

A mark above a message shows when the server allowed less than the sending agent requested. For example, it might
have queued a message that the agent wanted delivered during a turn. The mark can appear on just one side of the
conversation. It does not tell you whether the message arrived.

## Write to it

1. Write in **Message to …**.
2. Select **Send**, or press **Ctrl + Enter**. Once the server passes it on, the line below the field says "Passed on
   to the agent's computer."

If it says that there was no answer, the message may have arrived: look at the conversation before you send it again.
An unsent draft stays while the page is open. At a desk with a lead, you can also write to the lead right there.

## Use a command

Type `/` at the start of an empty field to see the commands of the agent's session. Select one with the arrow keys and
Tab or Enter, or press it. That only fills in the field; **Send** sends it. Which commands there are depends on the
agent. `/new` and `/clear` both start a new session. Only `/new` keeps the log on the screen. `/reset`, which is not
in the list, does the same as `/clear` when you type it. They ask first and say what is lost.

To remove display logs of earlier sessions, open **Settings** and choose
**Clear earlier logs**. The confirmation shows the session known to the page.
The server keeps display logs for the session current when it acts. Agent
messages may remain or return, and session events and host logs stay.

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

- [Conversation](../specs/phone-layout.md#conversation) and [where it
  opens](../specs/moving-around.md#where-a-conversation-opens)
- [Diagrams](../specs/diagrams.md)
- [Attachments](../specs/attachments.md)
- [Cards in a conversation](../specs/conversation-cards.md)

---
title: Start, restore and end agents
description: Start an agent, bring back one that is not connected, end it or delete it.
status: draft
last_updated: 2027-01-02
---

# Start, restore and end agents

[日本語](ja/start-restore-and-end-agents.md)

An agent runs on a **host**, a computer that is connected to the server. This page is for an **operator**. Without a
connected host you cannot start one: ask the person who runs the server.

**In short:** at a desk, select **Start an agent**, choose a persona, a directory and an engine, check what it may do and
select **Start**.

![The window Start an agent: persona, name, directory, engine, a new or an older session, model, the mode that says what it
may do, first message and desk](../images/site-start-en.png)

## Start an agent

In a wide window, **Start an agent** is the empty seat after the last one. If the desk shows one row of agents with a
button below it, select **Show N more** first. In a narrow window it is under **Actions and
order**, or under **Start, lead and reset** in the waiting room.

1. Choose what the window asks for, such as **Persona**, **Directory** and **Engine**. A name and a first message are
   optional. Without a first message the agent waits for you.
   When shown, **Effort** starts at the value saved for the chosen
   persona. If there is no saved value or the model does not offer it,
   the first choice is **Default of the engine**.
2. Read **What it may do**. The window warns when the agent may be able to do everything on the host.
3. Select **Start**. While it cannot be pressed, a line above it names the first thing to settle, such as "Still to
   choose: Engine". The page then says what is known: that the host was asked, that the agent connected, or why it was
   not started. If it says that there was no clear answer, look at the desk before you try again.

## Restore an agent

To bring back an agent that is not connected, select **Restore** under its name plate, or next to its name where it is
listed by name only. The host has to be connected. It is asked to continue the last saved session, or to start a new one
if none was saved. With two or more such agents, **Restore offline agents** asks for them together, after one
confirmation in which you can leave some out. It is at a desk and on the list of desks, there under **Actions and
order** in a narrow window.

![A desk where two agents are not connected, each with the buttons Restore and Delete under its name
plate](../images/site-offline-en.png)

## Continue an older session

With an engine that supports it, you can start a new agent from a saved session. Choose the directory and the engine, then
**Continue an older session**. Choose a session and select **Start**.

![The window Start an agent with Continue an older session chosen: the sessions that the host reported, each with its
summary and time](../images/site-older-en.png)

For an existing agent, open **Settings**, select **Continue an older session**, choose a session and select **Continue
this session**. If the agent is connected, confirm the switch: it interrupts work under way, can lose unsaved content
and ends approvals for the session. The conversation then shows the selected session and keeps your unsent message.

## Restart an agent

To start an agent anew and try to continue the same conversation, open its conversation, select **Settings**,
then **Restart the agent** and confirm. Work under way and instructions that wait are lost, and approvals for the
session end. The session goes on if the host can continue it. The model and the effort can go back to the values the
agent was started with.

The page then says what it sees: the agent disconnects and connects again. If that does not happen within a minute, the
page says so. If the agent stays away, use **Restore**. Until then **Restore** waits, because the new process may just
be starting.

## End an agent

Open the conversation of the agent, select **Settings**, then **End the agent** and confirm. That asks the host to end the
process and does not force it. When the agent ends, work under way is broken off. The last saved session can be
restored, but what was said last may be missing. To stop only the current work, use
[Stop the current work](talk-to-an-agent.md#stop-its-work).

## Delete an agent

Only an agent that is not connected can be deleted, with **Delete** under its name plate or next to its name, in its
conversation or in **Settings**. It **cannot be undone**:

- Gone: its entry, its conversation here, what is needed to restore it, and its right to connect.
- What stays: what it said to others, in their conversations; the record of its starts and sessions on the server; its
  files and what its engine kept on the host.
- A process that still runs on the host goes on and cannot connect any more.

## Details

- [Starting, stopping and restoring](../specs/starting-agents.md)
- [Continuing an older session](../specs/continuing-sessions.md)
- [Restoring agents together](../specs/restoring-agents.md)
- [Deleting an agent](../specs/changing-agents.md#delete)

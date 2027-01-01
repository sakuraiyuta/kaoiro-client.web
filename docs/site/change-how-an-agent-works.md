---
title: Change how an agent works
description: Set its model, effort, permission and name, start a new session, and watch its context and limits.
status: draft
last_updated: 2027-01-01
---

# Change how an agent works

[日本語](ja/change-how-an-agent-works.md)

You change an agent from its [conversation](talk-to-an-agent.md). This page is for an **operator**.

**In short:** open the conversation, select **Settings**, choose what should change and select **Apply**.

![The settings of an agent: the desk to move to, model, effort, the mode that says what it may do, Cancel and Apply, then
delivery during a turn, and the buttons for the session and for the agent](../images/site-settings-en.png)

## Model, effort and permission

1. Each choice starts at **No change**, with the value last reported next to it. Choose what should change.
2. Select **Apply**. The requests are sent one at a time. If the window stays open with results, read them.

An accepted request does not show that the change is in force. While a model or effort waits, the conversation says so,
for example **From the next turn: …**. Look at what the agent reports to see what it runs on.

What you can change depends on the agent. Some have a **Mode**, others a **Sandbox** and **Asking**. A choice that lets
the agent do everything on the host has a warning. The client cannot tell whether an agent took a new mode.

## Name

**Rename** is next to the name, and in a narrow window under **Settings**. Two agents can have the same name,
and their ids tell them apart.

## Read session events

Open **Settings** and choose **Session events** to see when the agent compacted its context, disconnected or
started a new session. A reset can also show who requested it. Select **Refresh** for the latest records.

For a deleted agent, choose **Session events** at the bottom of the page. Enter its full **Agent ID** and select
**Show**. An empty list does not tell you whether the ID was ever used.

## New session

Under **Session** in **Settings**, **Start a new session** asks for a session in which the agent does not remember this
conversation. The log stays on the screen. **Start a new session and clear the screen** asks to remove the log too. Both
ask first, and neither can be undone. The team, its matter and your unsent text stay. Which of these two buttons you see,
if any, depends on the agent.

## Context and limits

The conversation shows what the agent reports: its model, how full its context is and the limits of the account. In a
narrow window they are in **Settings**. The lines under **Limits at the last report** can be behind, because an agent
that does nothing reports nothing.

![The head of a conversation: the name and state, the model and what it may do, then the context and the usage limits,
some nearly used up](../images/site-limits-en.png)

At a desk, a seat has a mark when the context is 80 percent full or more, or a limit is used up or nearly so.

## Details

- [Agent settings](../specs/agent-settings.md)
- [Permissions of a running agent](../specs/agent-permissions.md)
- [Usage limits](../specs/usage-limits.md)
- [Name](../specs/changing-agents.md#name)

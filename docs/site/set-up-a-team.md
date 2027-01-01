---
title: Set up a team
description: Create a desk, move agents to it, choose a lead and start a team like one that you have.
status: draft
last_updated: 2027-01-01
---

# Set up a team

[日本語](ja/set-up-a-team.md)

A team sits at a desk and can have one lead. Agents without a team are in the waiting room. This page is for an
**operator**.

**In short:** create a desk, move agents to it, and choose a lead.

![The settings of an agent with Move to set to another desk, and the line that says how many agents move and how many
conversations close](../images/site-move-en.png)

## Create a desk

On the list of desks, select **New desk** and give it a name. **Rename the desk** is at the desk. In a narrow window
both are under **Actions and order**.

## Move agents to it

1. Select an agent at its desk or in the waiting room, then **Settings**.
2. Choose the desk under **Move to**.
3. Read the line, such as "Agents that move: 1. Conversations that close: 2." A move can close conversations between
   agents, and the numbers can change until you confirm.
4. Select **Apply**.

## Choose a lead

On the desk, select **Change the lead** on the paper of the lead. Choose an agent or **No lead**, and select **Save**.
Everyone shares the choice. The waiting room has the button too, at its end or, in a narrow window, under **Start, lead
and reset**.

The desk has a message field to a lead that is connected, shows the lead's report
([follow the work](follow-the-work.md#where-it-stands)) and puts its seat first. The choice gives the agent no
authority. A lead needs kaoiro://agents `v2026.12.29.1`.

## Start a team like one that you have

1. At a desk with agents, select **Start a team like this**. In a narrow window it is under **Actions and order**.
2. The window lists one row for each agent, with what is known of its persona, host, directory, engine, model, effort
   and permission. Where it says **Still to choose**, select **Change what is like …** and choose.
3. Untick the agents that you do not want. At first, those that are not connected are left out.
4. Give the new desk a name and select **Make the desk and start**.

![The window of a new team like Booking site: the name of the new desk, and a row for each agent with what would be asked
for, some with something still to choose](../images/site-copy-en.png)

The new agents know nothing of the old conversations, sessions, matter or lead. What a new agent may do is what it
reports after the start. To start single agents, see [start, restore and end agents](start-restore-and-end-agents.md).

## Details

- [Controls of a desk](../specs/places.md#controls-of-a-desk)
- [One lead per room](../specs/desk-lead.md)
- [Copying a team](../specs/copying-a-team.md)
- [Moving agents](../specs/first-release.md#rules-for-the-parts)

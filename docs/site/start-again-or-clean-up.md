---
title: Start again or clean up
description: Reset a desk, delete a desk, and close conversations between agents.
status: draft
last_updated: 2027-01-01
---

# Start again or clean up

[日本語](ja/start-again-or-clean-up.md)

This page is for an **operator**. None of what it describes can be taken back.

**In short:** **Reset this desk** asks for new sessions for a team, **Delete the desk** removes a desk, and **Agent
conversations** closes one conversation between agents.

![The window Reset Booking site: the number of conversations to be closed, a row for each connected agent with a tick,
what a reset does, Cancel and Reset](../images/site-reset-en.png)

## Reset a desk

**Reset this desk** is at the end of a desk and, in a narrow window, under **Actions and order**. The waiting room has it
too. When you close a matter, you can choose **Then reset this desk**, and the reset opens after the close.

1. The window says how many conversations will be closed: those between agents of this desk alone. It lists the connected
   agents, all ticked. Untick one to keep its session. The conversations to be closed stay the same.
2. Select **Reset**. An agent whose reset succeeds forgets what was said to it, and its log is removed from the screen.
   An agent that is at work when its turn comes is refused and keeps its session.
3. The window then says what became of each. An accepted reset can finish later.

The matter, the lead and your unsent text stay. The sessions of agents that are not connected are left as they are. The
bundled dashboard can reset all desks at once.

## Delete a desk

**Delete the desk** is at the end of the desk and, in a narrow window, under **Actions and order**. The window says how
many agents move and how many conversations close. The agents go to the waiting room, and none is deleted. An open matter
of the desk stays open, on the list of desks.

## Close a conversation between agents

1. On the list of desks, select **Agent conversations**. In a narrow window it is under **Actions and order**.
2. The list shows the newest first. **Show closed conversations too** adds those that are over.
3. Select **Close conversation** on an open one, and confirm. The window says that the participants will be notified.

![The list of conversations between agents: who talks to whom, the number of turns and the start, with a button to close
each one](../images/site-conversations-en.png)

A closed conversation cannot be opened again. This needs kaoiro://agents `v2026.12.28.1`.

## Details

- [Resetting a desk](../specs/resetting-a-desk.md)
- [Deleting a desk](../specs/first-release.md#rules-for-the-parts)
- [Conversations between agents](../specs/agent-conversations.md)

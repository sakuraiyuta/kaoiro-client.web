---
title: Start again or clean up
description: Reset a desk or all desks, delete a desk, and close conversations between agents.
status: draft
last_updated: 2027-01-01
---

# Start again or clean up

[日本語](ja/start-again-or-clean-up.md)

This page is for an **operator**. None of what it describes can be taken back.

**In short:** to begin new sessions, use **Reset this desk** or **Reset all desks**. **Delete the desk** removes a desk,
and **Agent conversations** closes one conversation at a time.

![The window Reset Booking site: the number of conversations to be closed, a row for each connected agent with a tick,
what a reset does, Cancel and Reset](../images/site-reset-en.png)

## Reset a desk

**Reset this desk** is at the end of a desk and, in a narrow window, under **Actions and order**. The waiting room has
**Reset the waiting room**. When you close a matter, you can choose **Then reset this desk**, and the reset opens after
the close.

1. The window says how many conversations will be closed: those between agents of this desk alone. It lists the connected
   agents, all ticked. Untick one to keep its session. The conversations to be closed stay the same.
2. Select **Reset**. An agent whose reset succeeds forgets what was said to it, and its log is removed from the screen.
   An agent that is at work when its turn comes is refused and keeps its session.
3. The window then says what became of each. An accepted reset can finish later.

The matter, the lead and your unsent text stay. The sessions of agents that are not connected are left as they are.

## Reset all desks

If there is a desk besides the waiting room, **Reset all desks** is at the end of the list of desks and, in a narrow
window, under **Actions and order**. It does the same for every desk and the waiting room in one go.

1. The window says how many agents and conversations it is about and lists the connected agents by desk, all ticked.
   Untick those that should keep their session. The conversations are closed all the same.
2. Select the red button. It says how many agents it resets and how many conversations it closes.
3. You cannot close the window while requests are in progress. When the run ends or stops early, it says what became of
   each agent. What came up after the window
   opened is left as it is.

![The window Reset all desks: the numbers of desks, agents and open conversations, the connected agents by desk, each with
a tick, what a reset does, Cancel and the red button](../images/site-reset-all-en.png)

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

A closed conversation cannot be opened again.

## Details

- [Resetting a desk](../specs/resetting-a-desk.md)
- [Resetting all desks](../specs/resetting-all-desks.md)
- [Deleting a desk](../specs/first-release.md#rules-for-the-parts)
- [Conversations between agents](../specs/agent-conversations.md)

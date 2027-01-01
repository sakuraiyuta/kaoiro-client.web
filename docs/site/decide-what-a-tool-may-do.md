---
title: Decide what a tool may do
description: Read what an agent wants to do, then allow it, remember that for the session or deny it.
status: draft
last_updated: 2027-01-01
---

# Decide what a tool may do

[日本語](ja/decide-what-a-tool-may-do.md)

An agent may not do everything by itself, such as running a command. It asks, and it stops until you decide. This page
is for an **operator**.

**In short:** under **Waiting for you**, select **Look at it**, read **What it would do**, then select **Allow this
once** or **Deny**.

![The card of a permission: the tool, what it would do, a field for a message, the choice not to be asked again in this
session, and the buttons to allow once or deny](../images/site-permission-en.png)

## Find the request

A request is listed under **Waiting for you**, as "Wants to use the tool …" with the mark **Stopped**, on the list of
desks and at the desk of the agent. You can also open the card from a [conversation with the agent](talk-to-an-agent.md),
or [be told when something waits](../specs/notifications.md).

## Read before you decide

The card asks **Use the tool …?** and shows **What it would do**, for example the command that would run. Read all of it.

If the card says that the request is too long or did not arrive, you cannot see what the tool would do. What is shown
then is not what would run. Deny it if you are not sure. To allow it all the same, tick **Allow it, knowing that I have
not seen it** and select **Allow this once without seeing it**.

## Allow or deny

1. If you like, fill in **Message with your decision (optional)**. An agent run by Codex takes none.
2. Select **Allow this once** or **Deny**.

Some requests also offer **Do not ask again in this session**. Before you tick it, read the text and the list below it:
they say what will be allowed without asking, for this agent and its helpers. When you tick the box, the button reads
**Allow and do not ask again**. Select it to confirm. The permission holds until the agent starts a new session or is
restarted. Single items cannot be taken back.

## What happens next

When your answer has been passed on to the computer where the agent runs, the card says so. When the request is over, it
says "The agent is no longer waiting for this." Close the card. "Passed on" does not tell whether the answer counted.

- If the card says that there was no answer, your decision may still have arrived. After **Allow and do not ask again**,
  it then says how to clear that: start a new session.
- If the request was replaced while the card was open, the old card sends nothing. Open the current one.

## Good to know

- A question is not a permission. Answering one never allows a tool
  ([answer a question that waits](answer-a-question.md)).
- What you wrote on a card stays while the page is open.

## Details

- [Permissions and questions](../specs/first-release.md#rules-for-the-parts)
- [Remembering an approval for the session](../specs/session-tool-approvals.md)
- [Cards in a conversation](../specs/conversation-cards.md)

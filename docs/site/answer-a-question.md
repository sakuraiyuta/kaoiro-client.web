---
title: Read a desk and answer a question that waits
description: What a person does at a desk when an agent has asked something.
status: draft
last_updated: 2026-12-30
---

# Read a desk and answer a question that waits

A **desk** is the place of one team of agents. Its page shows who is there, what waits for you and what the team works
on. This page is for an **operator**. A viewer sees the agents and their states, but nothing that waits and no matter.

![The desk of the made-up team Booking site: four agents behind it, one of them stopped for an answer. Below them the
matter and the two entries that wait](../images/site-desk.png)

## Open the desk

After the [login](../specs/connection.md#login) you see the list of desks: what waits over all of them, and one tile for
each desk with its agents and their states. Select the name of a desk to open it.

The number at the top of every page, such as "2 waiting for you", counts what waits at all desks. Select it to get back
to the list.

## Look at the desk

- **The agents** sit behind the desk, each with its state. A filled red mark means that the agent is stopped until you
  act.
- **Waiting for you** is what needs you at this desk. What has stopped an agent comes first.
- **The matter** is what the team works on, with its goal.
- **Where it stands** is the report of the lead: what is reached, what comes next and the course. The agent wrote it,
  and nobody checked it. It needs kaoiro `v2026.12.29.1`; with an older server you find the status line of the lead there.
- **What the others say they do** opens the rows of the other agents.
- **Message to …**, further down, goes to the lead of the team.

On a phone, what waits comes above the matter.

## Answer a question

A question has the button **Answer**. Its mark tells how urgent it is.

| Mark | The agent |
|------|-----------|
| Stopped | cannot go on without your answer |
| Asks for you | goes on with other work, or has ended its turn |

Answer the stopped ones first. Which card opens depends on how the agent asked.

### The agent waits at the question

The card says "The agent waits until you answer."

1. Choose an option, write **In your own words**, or both. If the card has several questions, answer each.
2. Select **Send the answer**, or **Decline to answer**.
3. The card says that your answer was passed on. When the agent has gone on, it says "The agent is no longer waiting for
   this." Close the card.

"Passed on" means that the answer went to the computer where the agent runs. The card cannot tell whether it counted.

### The agent left the question with you

The card is titled "A question of …" and holds what you need to decide, as far as the agent wrote it: the background,
the options, the recommendation, what goes on meanwhile or what is stopped, the date it needs the answer by, and what a
different answer costs. These questions need kaoiro `v2026.12.28.1`.

![The card of a question left for later: background, two options, recommendation, what goes on meanwhile, date, cost,
a field for a comment and the buttons to send or to ask back](../images/site-question.png)

1. Choose an option, write a **Comment**, or both. Some questions ask you to put all options in order: check them one
   after the other, or check none and send a comment alone.
2. Select **Send this answer**. The card shows your answer and what became of it, for example "Answered. Not handed over
   yet" and later "Answered. The agent has taken it in".
3. Close the card. The question is now under **Questions that are over**, at the end of the list of desks.

Not ready to decide? Select **Ask back**, write your question and select **Send the question back**. The question moves
under "Waiting for the agent's reply" and is not counted until the reply arrives. You can still answer meanwhile. Asking
back and ordering need kaoiro `v2026.12.29.1`.

## Good to know

- You can close a card at any time, also with Escape. What you wrote stays while the page is open.
- **Write to … instead** opens the conversation with the agent. A message there is not an answer: the question keeps
  waiting.
- You can also open a card from the conversation with the agent.
- An answer never allows a tool. A permission has its own card, with **Allow this once** and **Deny**.
- Other things wait in the same list: a permission, a mark that an agent raised, or a turn that ended with an error.

## Details

- [Places on a desk](../specs/places.md) and [the reports on it](../specs/desk-sheet.md)
- [Questions that the agent waits at](../specs/first-release.md#rules-for-the-parts)
- [Questions for later](../specs/later-questions.md) and [answers in an order](../specs/ordered-answers.md)
- [Cards in a conversation](../specs/conversation-cards.md)
- [Roles](../specs/connection.md#roles-and-capabilities)

---
title: Read a desk and answer a question that waits
description: What a person does at a desk when an agent has asked something.
status: draft
last_updated: 2027-01-01
---

# Read a desk and answer a question that waits

[日本語](ja/answer-a-question.md)

A **desk** is the place of one team of agents. This page is for an **operator**. A viewer sees the agents and their
states, but nothing that waits and no matter.

**In short:** after the [login](get-started.md), open a desk by its name and, under **Waiting for you**,
select **Answer**.

![The desk of the made-up team Booking site: four agents behind it, one of them stopped for an answer. Below them the
matter and the two entries that wait](../images/site-desk-en.png)

## Open the desk

You start at the list of desks: what waits over all of them, and one tile for each desk with its agents and their
states. Select the name of a desk. While something waits, the number at the top counts it for all desks, such as "2
waiting for you" ("2 waiting" on a narrow window), and leads to the list; from a desk, **All desks** does too.

## Look at the desk

- **The agents** sit behind the desk, each with its state. A filled red mark means that the agent is stopped until you
  act.
- In a wide window **one row of agents** is shown at first. **Show N more** below the desk shows the others, and its
  marks say whether one of them has an error, waits, is not connected or has a warning.
- **Points above a face** are tasks that run beside the agent's own work, such as subagents. There are at most eight;
  with more you also see the total. **Running work** in the conversation can list other work as well. Not every agent
  reports it.
- **Waiting for you** is what needs you at this desk. What has stopped an agent comes first.
- **The matter** is what the team works on, with its goal.
- **Where it stands** is the report of the lead: what is reached and, if given, what comes next and the course. The
  agent wrote it, and nobody checked it. It needs kaoiro://agents `v2026.12.29.1`. While the lead has no report, the
  lead's status line is there instead. **Reply to this report**, if it is there, starts a message to its author with a
  line that names the report. Nothing is sent until you select **Send**.
- **What the others say they do** opens the rows of the other agents.

## Answer a question

A question has the button **Answer**. Its mark says how urgent it is.

| Mark | The agent |
|------|-----------|
| Stopped | cannot go on without your answer |
| Asks for you | goes on with other work, or has ended its turn |

Answer the stopped ones first. Both kinds of card below can be marked Stopped: what the card says tells them apart.

### The agent waits at the question

While you can answer, the card says "The agent waits until you answer."

1. Choose one option or use **Or write your own answer**, not both: choosing clears your words, and writing clears the
   choice. Where the card says "You can choose several.", tick one or more options, fill **Your own words, with or
   without a choice**, or both. A question without options has the field **In your own words**. With several questions,
   answer each.
2. Select **Send this answer**, or **Decline to answer**.
3. When your answer, or your decline, has been passed on, the card says so. When the request is over, it says "The
   agent is no longer waiting for this." Close the card.

"Passed on" means that the answer went to the computer where the agent runs. The card cannot tell whether it counted.

### The agent left the question with you

The card says "A question of …" above its heading and gives the background, the options and the recommendation, as
far as the agent wrote them. These questions need kaoiro://agents `v2026.12.28.1`.

![The card of a question left for later: background, two options, recommendation, what goes on meanwhile, date, cost,
a field for a comment and the buttons to send or to ask back](../images/site-question-en.png)

1. Choose an option, write a **Comment**, or both. Some questions ask you to put all options in order: check them one
   after the other, or check none and send a comment alone.
2. Select **Send this answer**. Once the server has recorded it, the card shows your answer and what became of it, for
   example "Answered. Not handed over yet" and later "Answered. The agent has taken it in".
3. After the card says "Answered", close it. You find the question under **Questions that are over**, at the end of the
   list of desks.

A date under **Needed by** is what the agent wrote. The question does not close by itself when it has passed.

Not ready to decide? Select **Ask back**, write your question and select **Send the question back**. Once the server has
recorded it, the question moves under "Waiting for the agent's reply" and is not counted until the reply arrives. You
can still answer meanwhile. You can ask back three times on one question. Asking back and ordering need kaoiro://agents
`v2026.12.29.1`.

## Good to know

- You can close a card at any time, also with Escape. What you wrote stays while the page is open.
- A card that you opened from **Waiting for you** has a link to the conversation with the agent. A message there is not
  an answer to the card.
- You can also open a card from the conversation with the agent.
- A mark that an agent raised has **Done**: select it when you have dealt with it.
- **Order of the desks** offers "What waits first" and "Name", **Order of the agents** offers "Name". Once the
  conversations have arrived, both offer "Latest answer" too. In a narrow window they are under **Actions and order**.
- An answer never allows a tool. A permission has its own card, with **Allow this once** and **Deny**.
- Other things wait in the same list: a permission, a mark that an agent raised, or a turn that ended with an error.

## Details

- [Places on a desk](../specs/places.md) and [the reports on it](../specs/desk-sheet.md)
- [Questions that the agent waits at](../specs/first-release.md#rules-for-the-parts)
- [Questions for later](../specs/later-questions.md) and [answers in an order](../specs/ordered-answers.md)
- [Cards in a conversation](../specs/conversation-cards.md)
- [Roles](../specs/connection.md#roles-and-capabilities)

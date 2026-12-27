---
title: Question delivery
description: How a question card travels from an agent to the operator and how the answer comes back. Input for the kaoiro repository.
status: draft
last_updated: 2026-12-27
related_adrs: [1, 3, 4]
related_specs: [question-card]
---

# Question delivery

What a [question card](question-card.md) needs from kaoiro. This project does not
implement it; the operator decided on 2026-12-27 that it files issues for the kaoiro
repository. This document is the input for such an issue.

## What exists

Claude Code's question dialog reaches the operator as `ext.pending_question`
([kaoiro ADR-0027](https://github.com/sakuraiyuta/kaoiro/blob/c62a6f8d31691d9213b64bcf9fd66f54433ca7db/docs/adr/0027-askuserquestion-envelope.md)).
It is held in the turn: the tool call stays open until the answer comes, and the question
is gone when the agent disconnects. It has a question, a short header and two to four
options with a description. Which other engines offer it is told per session.

It stays as it is. A card is for decisions that need background, a recommendation or time.

## One mechanism for both kinds

The agent hands in a question with a tool. The tool returns at once with an id, or with
the fields that are missing. It never waits for the answer.

- **Not waiting**: the agent goes on with its provisional choice.
- **Waiting**: the agent has nothing else to do and ends its turn.

In both cases the answer arrives as a new input. So the kinds differ in what the card
says and how the client lists it, and not in how the answer travels.

The reason is a limit that was read in the kaoiro documents, not measured here: Codex
ends a tool call after 310 seconds
([session of the Codex app server](https://github.com/sakuraiyuta/kaoiro/blob/c62a6f8d31691d9213b64bcf9fd66f54433ca7db/docs/reference/engines/codex-app-server-session.md)).
An operator may answer hours later.

## Tools

| Tool | Content | Result |
|------|---------|--------|
| Ask | The kind and the fields of the card, typed | The id and revision 1, or a refusal that names every missing or too long field |
| Revise | The id, the revision it replaces, and the whole new content; the reply to a counter-question if there is one | The new revision, or a refusal if the card was answered, withdrawn or revised meanwhile |
| Withdraw | The id and a reason | Accepted, or a refusal if it was answered |

- Changing from not waiting to waiting is a revision.
- The agent writes content only. It places no components: kaoiro turns the content into
  an A2UI surface of the question card, or the client does. The operator sees the same
  card from every engine.
- An agent can only revise and withdraw its own questions.

## The server

- Keeps each question with its revisions, the agent, the room at the time it was asked,
  and the answer. It survives an ordinary restart.
- Sends operators a snapshot after the join and every change. Viewers get nothing.
- Takes one answer for one revision. An answer to an older revision is refused, with the
  present one in the reply, so that the client can keep the draft and show the change.
- Knows five states: open, asked back, answered, delivered, withdrawn. "Answered" becomes
  "delivered" when the wrapper of the agent has accepted the answer as input. The client
  can then tell "the server has it" from "the agent has it".
- Holds an answer for an agent that is busy, offline or in a new session, and delivers it
  once, when the agent can take input. If it cannot know whether the wrapper took it, it
  says so and does not send it again by itself.
- Never takes an answer for a permission. A card grants nothing
  ([approval-boundary](../open-questions/approval-boundary.md)).

## What the agent reads

The answer names the question and repeats the decision, the chosen option and the
comment, because the agent may be in a new session that has never seen the question. It
is marked as the operator's word, unlike a message of another agent.

A passed due date is told to the operator, not to the agent. The provisional choice
becomes final only by an answer.

## Other clients

Every card has a text form that kaoiro builds from the fields, so the agent writes once.
A client that cannot show cards shows the text, and the operator can answer with text.
Whether an agent is told to use cards at all depends on the client that the operator uses
([kaoiro issue 2026](https://github.com/sakuraiyuta/kaoiro/issues/2026)).

## Order

1. Ask, answer and withdraw for one agent, with the store and the text form. The bundled
   dashboard shows the text.
2. Asking back and revisions.
3. The link to a matter
   ([kaoiro issue 2012](https://github.com/sakuraiyuta/kaoiro/issues/2012), part 3).

## Not measured, not decided

- Whether each engine takes an answer as input at once after a turn ends, and in which
  form it is marked as the operator's word.
- What the text of the tools costs in tokens per session.
- The limits of the fields, the number of open questions per agent, and how long
  answered ones are kept.
- Whether a list of open questions replaces the marks that agents raise today.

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
repository. This document is the input for
[issue 2053](https://github.com/sakuraiyuta/kaoiro/issues/2053). It says how the parts behave.
Storage, message formats and field names are for the design there.

## What exists

Claude Code's question dialog reaches the operator as `ext.pending_question`
([kaoiro ADR-0027](https://github.com/sakuraiyuta/kaoiro/blob/c62a6f8d31691d9213b64bcf9fd66f54433ca7db/docs/adr/0027-askuserquestion-envelope.md)):
one to four questions, each with two to four options. The tool call stays open until the
answer comes, and the question is gone when the agent disconnects. Which other engines
offer it is told per session. It stays as it is. A card is for decisions that need
background, a recommendation or time.

## One mechanism for both kinds

The agent hands in a question with a tool. The tool returns at once and never waits for the
operator.

- **Not waiting**, the normal kind: the agent goes on with its provisional choice, or ends
  its turn.
- **Waiting**: the agent has nothing else to do and ends its turn.

In both cases the operator's word arrives as a new input. So the kinds differ in what the
card says and how the client lists it, and not in how the answer travels.

An open tool call would not do. For the Codex app server, kaoiro sets a limit of 310 seconds
for the tools of its bridge
([session of the Codex app server](https://github.com/sakuraiyuta/kaoiro/blob/c62a6f8d31691d9213b64bcf9fd66f54433ca7db/docs/reference/engines/codex-app-server-session.md)),
and an open call is lost with the process of the agent. An operator may answer hours later.

## A question and its states

| State | Meaning | Counts as waiting for the operator | Next |
|-------|---------|-----|------|
| Open | The newest revision can be answered | Yes | Asked back, answered, withdrawn, closed |
| Asked back | The operator asked something about the newest revision | No | Open by a revision, answered, withdrawn, closed |
| Answered | The operator decided. Final | No | — |
| Withdrawn | The agent took it back. Final | No | — |
| Closed | The agent was deleted, so nobody can take an answer. Final | No | — |

| Who | Can | With |
|-----|-----|------|
| The agent that asked | Ask | The kind and the content |
| | Revise an open question or one that was asked back | The revision it replaces and the whole new content; after asking back also the reply |
| | Withdraw it | The revision it means, and a reason |
| Any operator | Answer it, also after asking back | The revision that was shown |
| | Ask back while it is open | The same, and a text |

- **One order.** The server takes one change after the other. For each it checks who asks and
  whether the change is possible in the state and revision that are stored at that moment,
  and stores it, as one step. One that is not possible any more is refused and gets the
  present state and revision. So an answer that comes after the asking back of another
  operator counts, and an asking back that comes after an answer is refused.
- Every change names the revision it is about, and one about an older revision is refused.
  So an agent cannot withdraw what it has not seen, and an operator cannot answer what was
  not shown.
- A final state stays. There is one answer for a question, not one for each revision.
- A client whose answer was refused keeps the draft. After a revision it can be confirmed
  again; after a final state it can only be read and copied, next to what happened.
- While a counter-question is open, a second one is refused. The operator can still decide
  meanwhile; a revision that comes later is refused.
- There is no way to close a question without telling the agent. An operator who does not want
  to decide says so with a comment, which is an answer and is handed over like any other.
- A revision after asking back shows the counter-question as the server stored it, with the
  agent's reply. The agent sends only the reply, and is refused without one.

## How the operator's word reaches the agent

An answer and a counter-question are both an input to the agent and travel in the same way.
**Each is handed over at most once.** The state above says what was decided. Separate from it,
each input has one of these:

| Delivery | Meaning | Next |
|----------|---------|------|
| Kept | Handing it over has not begun: the agent is busy, offline or changing its session | Handed over, not needed any more, not possible |
| Handed over | It was begun and the engine has not confirmed it. It may have arrived | Accepted, or it stays |
| Accepted | The engine took it as an input. It does not say that the agent understood or acted | — |
| Not needed any more | A counter-question that was overtaken while it was kept | — |
| Not possible | The agent was deleted while it was kept | — |

- **Beginning to hand over is one of the changes that the server takes one after the other.** A
  counter-question begins only if its question is asked back at that moment. If an answer, a
  revision or a withdrawal came first, it becomes "not needed any more". If it began first,
  it goes on, and what becomes of it is recorded also after the question is over. The agent
  can then get a counter-question about a question that was answered meanwhile; its revision
  is refused with the present state, and the answer reaches it as well.
- An answer is needed as long as the agent exists.
- Nothing is sent a second time, neither by the server nor by the operator: not after a
  reconnect and not after a restart.
- What the server confirmed to somebody survives an ordinary restart: the question, its
  revisions, the operator's word and its delivery. What was kept is still kept and is handed
  over later.
- The operator sees an input that is handed over and not confirmed as "it is not known whether
  it arrived". An agent that ended its turn may then not have been woken. The answer is not
  lost: **an agent can read its own questions** with state, revision, counter-question and
  answer at any time, and the operator can tell it to do so in the conversation.
- A client gets all questions after every join. So neither side has to repeat a request to
  find out whether it worked.

## Whose question it is

- A question belongs to the agent by its id. The name, the persona and the room do not
  matter. A new session of the same agent keeps its questions and gets the answers. A new
  agent with the same name gets nothing.
- Deleting the agent closes its questions, those that are open and those that were asked
  back. Kept inputs become "not possible"; the others stay what they are. The record stays readable for operators as long as such records are kept.
- The room at the time of asking is stored for display only. After a move the question goes
  with the agent, the answer is delivered as before, and the card says where it was asked.
  Deleting the room changes nothing, except that its name is shown as it was.

## What the agent reads

- Which question it is, the decision asked for, and the answer: the option with its
  description, the order of the options with their names, the comment, or several of them.
  A comment alone is an answer. The agent may be in a new session that has never seen the
  question, so labels and numbers alone are not enough.
- For a counter-question: its text, the decision asked for, and that a revision is expected.
- That it is the operator's word. An agent cannot make another agent's message look so.
- It never grants a tool permission, whichever way it was given
  ([approval-boundary](../open-questions/approval-boundary.md)).

## Cards and text

- The agent writes typed fields and no layout, so a card looks the same from every engine.
  A question with a missing or too long field is refused with all of them named.
- Where a card is shown with A2UI, it is version 1.0 with the catalog of kaoiro
  ([ADR-0001](../adr/0001-a2ui-wire-format-own-catalog.md)). Whether the server or the
  client makes it from the fields is open
  ([agent-ui-emission](../open-questions/agent-ui-emission.md)).
- kaoiro also makes a text from the same fields, for clients without cards. There the
  operator answers with a control that belongs to this question: a field for the text, and
  the options if there are any. It is the same action as on a card, with the same revision
  check. A message typed into the conversation is never taken for an answer.
- All of this works without a client that has declared anything. Which guidance about cards
  an agent gets follows the client that sent the instruction; what holds for a turn without
  such a client is open there
  ([kaoiro issue 2026](https://github.com/sakuraiyuta/kaoiro/issues/2026)).
- Operators get a snapshot after the join and every change. Viewers get nothing.

## Order

A proposal for the split of part 3 of
[kaoiro issue 2012](https://github.com/sakuraiyuta/kaoiro/issues/2012):

1. Ask, answer, withdraw and read the own ones, both kinds, delivery, the store,
   and the text form with an option, a comment or both.
2. Asking back and revisions.
3. Answers that are an order of the options.
4. The link from a question to a matter.

Until the second step a question that is unclear is answered with a comment.

## Examples to accept it by

| Situation | Result |
|-----------|--------|
| Two operators answer the same revision | The first counts. The second is told and keeps the draft |
| The answer comes first, then a revision or a withdrawal | The answer stays, the agent is refused and told that it was answered |
| The revision comes first, then an answer to the old one | Refused with the new revision; the draft can be confirmed again |
| The withdrawal comes first, then an answer | Refused; the reason of the withdrawal is shown |
| A withdrawal of revision 1 after revision 2 | Refused |
| The operator asked back, then decides | Answered; the revision that comes later is refused |
| Two operators, one revision: asking back is first, then the answer | Answered |
| The same, the answer is first | The asking back is refused and told that it was answered |
| The agent is offline. The operator asks back, then answers | When it is back it gets the answer and not the counter-question |
| Handing over a counter-question has begun, then the operator answers | Both go on; the record says for each what became of it |
| The agent is deleted while a question is asked back | Closed; the record stays readable |
| The server restarts while an answer is kept | The agent gets it once |
| The server restarts while an answer is being handed over | "Not known whether it arrived"; nothing is sent again, also if the restart came before the engine got anything; the agent finds the answer when it reads its questions |
| The agent starts a new session, then the answer comes | The new session gets it and can understand it |
| The agent moves to another room while an answer is kept | It gets it there |
| The agent is deleted and one with the same name is started | The new one gets nothing |

## Not measured, not decided

- Whether each engine takes such an input at once after a turn ends, how the wrapper knows
  that it was taken, and in which form it is marked as the operator's word.
- What the text of the tools costs in tokens per session.
- The limits of the fields, the number of open questions per agent, and how long final ones
  are kept.
- Whether a question can change from not waiting to waiting, and whether a provisional
  choice becomes final when its date passes
  ([card-lifecycle](../open-questions/card-lifecycle.md)). The proposal here: the first by a
  revision, the second never. The operator is told that the date passed.
- Whether an operator can put a question aside without an answer. Not here: an agent that waits
  would stay stopped without anybody seeing it.
- Whether an operator can have an input sent again that may have arrived. Not here.
- Whether an answer can be changed after it was sent. Here it cannot.
- Whether a list of open questions replaces the marks that agents raise today.

---
title: Faces after a turn
description: How long a face keeps the picture of a turn that is done or ended with an error, and what goes before it.
status: accepted
last_updated: 2027-01-01
related_specs: [faces, connection, look]
---

# Faces after a turn

When a turn ends, an agent reports `done` or `error` and `waiting_input` directly after it
([state machine](https://github.com/sakuraiyuta/kaoiro/blob/11606031a290a47b60bcc7c894b785db3f836b21/wrapper/agent-common/src/state.ts#L107-L114)).
The [picture](faces.md) of the end is replaced before anybody sees it. A face keeps it for about three minutes.

The bundled dashboard is the model (kaoiro `11606031`, `dashboard/src/lib/statusDisplay.svelte.ts` and
`AgentCard.svelte`).

## Which picture goes first

The first of these that is true gives the picture:

1. The agent is not connected: `idle`, in grey.
2. It waits for a permission or an answer: `waiting_permission`. Either its state says so, or its latest state carries a
   request, by the same rule as the [list of what waits](conversation-cards.md).
3. The end of a turn is kept: `done` or `error`.
4. It is [tired](faces.md#tired): `fatigued`.
5. The picture of its state.

An agent can wait for input and still carry a request, so the state alone does not tell. A
[question for later](later-questions.md) and a [permission setting to be applied again](permission-recovery.md) are no
such request. A viewer is not sent the request, so for a viewer only the state counts.

## Keeping the end

A live event that changes the state of an agent to `done` or `error` begins it.

| What comes then | Kept picture |
|-----------------|--------------|
| `waiting_input` without a request, also several times | Stays. The time does not begin again |
| The same end directly after it | Stays. The time does not begin again |
| The other end, or an end after another state, also `done`, `waiting_input`, `done` | The new one, from the beginning |
| A request, also with the same state | Ends. It does not come back when the request is settled |
| Any other state, also disconnected or unknown | Ends |
| Three minutes | Ends |

- **Time.** It is taken once, when the event arrives, from a clock that only goes forward (`performance.now()`), so a
  change of the time of the computer has no effect. The page looks at it with its one clock, about every minute and when
  the page is shown again. A picture can therefore stay about a minute longer while the page runs, and longer after the
  computer slept.
- **What counts as live.** Only events that replace the present state of an agent, each in its turn, also when several
  arrive together. The first list of a connection, the history, a replay and a `result` in the transcript begin nothing:
  `done` in the first list is shown as the state it is. An event that was sent again and does not say so counts as new.
- **A new connection forgets it**, since what happened in between is not known. While the connection is lost the last
  view stays and the time runs on.
- Each tab has its own. One that is opened later does not show the end of an earlier turn.

## Where

In each face that shows an agent in its state of now, as listed for the [tired picture](faces.md#tired), and for viewers.
`Face` alone chooses the picture. Its grey look, the mark on it, the word, the order and the number of what waits follow
the state at once, as today. Faces that stand for a persona, and the face of a card, stay as they are.

## Differences from the bundled dashboard

| | Bundled dashboard | This client | Why |
|---|---|---|---|
| Word and lamp | Wait with the picture | Follow the state | The page says what is so now |
| Other states | Each is shown for at least 2 seconds, one after the other | At once | Showing them later would delay a face that asks for a person |
| New connection | The time goes on | It ends | See above |
| Waiting for an answer | The `idle` picture | The `waiting_permission` picture | As in [faces](faces.md#differences-from-the-bundled-dashboard) |

## Checked

| Area | Cases | Negative control |
|------|-------|------------------|
| Order | For `done` and `error`, each with a context of 60 percent: `waiting_input` with a permission, with a question, with both, then one and then both settled, then disconnected. A question for later and a setting to be applied again, which change nothing. A viewer without the request | Go by the state alone; bring the end back after the request; ask for the tired picture first |
| Keeping | Each row of the table; `done` and `waiting_input` in one batch | End it on `waiting_input`; begin the time again on it |
| Time | Just before and after three minutes; the time of the computer set forward and back; the page hidden and shown again | Measure with `Date.now()` |
| Live | `done` in the first list, in the history, in a replay and as a `result`; a lost and a new connection | Keep it across connections; begin it from the first list |
| Places | The six files with such a face, also the seats of agents whose room is not known; grey, mark and word unchanged; the pictures of a persona | Give the kept state to the word or to the grey look |

Estimate: 60 lines in `src/` (keeping 25, order 15, faces 20) and 190 in tests. The row "When the picture changes" of
[faces](faces.md) then points here.

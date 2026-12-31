---
title: Faces after a turn
description: How long a face keeps the picture of a turn that is done or ended with an error.
status: draft
last_updated: 2027-01-01
related_specs: [connection, look]
---

# Faces after a turn

When a turn ends, an agent reports `done` or `error` and `waiting_input` directly after it
([state machine](https://github.com/sakuraiyuta/kaoiro/blob/11606031a290a47b60bcc7c894b785db3f836b21/wrapper/agent-common/src/state.ts#L107-L114)).
The picture of the end is replaced before anybody sees it. A face keeps it for a while.

The bundled dashboard is the model (kaoiro `11606031`, `dashboard/src/lib/statusDisplay.svelte.ts`).

## The rule

When a live event changes the state of an agent to `done` or `error`, its faces keep that picture for three minutes, as
long as nothing but `waiting_input` follows.

| What comes in the three minutes | Picture |
|---------------------------------|---------|
| `waiting_input`, also several times | The picture of the end stays. The time does not begin again |
| The same end again, directly after it | The same. The time does not begin again |
| The other end, or an end after another state | The new one, for three minutes |
| Any other state: waiting for permission or an answer, at work, idle, disconnected, or an unknown one | That of the new state, at once |
| Nothing | After three minutes that of the state |

- The time is measured from the arrival here. The page looks at its one clock about every minute and when it is shown
  again, so the picture can stay up to a minute longer.
- **Only the picture.** The word, the mark, the order and the number of what waits follow the state at once, as today.
- The tired picture is for `idle` and `waiting_input`, so it comes after the three minutes. A waiting request goes before
  both, because its state ends the rule.
- It applies to each face that shows an agent in its state of now, for viewers too. All faces of one agent change
  together, since they read one record.
- **A new connection forgets it.** What happened in between is not known. A lost connection keeps the last view, and the
  time runs on. The state in the first list of a connection begins nothing: `done` there is shown as the state it is.
- Each tab keeps its own record. A tab that is opened later does not show the end of an earlier turn.

## Differences from the bundled dashboard

| | Bundled dashboard | This client | Why |
|---|---|---|---|
| Word and lamp | Wait with the picture | Follow the state | The page says what is so now |
| Other states | Each is shown for at least 2 seconds, one after the other | At once | Showing them later would delay a face that asks for a person |
| New connection | The time goes on | It ends | See above |

## Checked

| Area | Cases | Negative control |
|------|-------|------------------|
| Rule | Each row of the table, for `done` and `error`; both states in one batch; just before and after three minutes, with a set clock | End the rule on `waiting_input`; begin the time again on it |
| Before others | A permission, a question and a disconnection within the time; a full context within and after it | Ask for the tired picture first |
| Connection | Lost, new, `done` in the first list | Keep the record across connections |
| Places | Every face with the state of now, viewer and operator; word and mark unchanged | Give the kept state to the word |

Estimate: 45 lines in `src/` (record 18, rule 12, faces 15) and 130 in tests.

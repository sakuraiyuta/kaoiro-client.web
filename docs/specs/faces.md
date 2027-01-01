---
title: Faces
description: Which picture of a persona is drawn for an agent, and when the tired one is used.
status: draft
last_updated: 2027-01-01
related_specs: [connection, desk, look, usage-limits]
---

# Faces

A face shows the picture of the persona that fits what the agent is doing, and a tired one while
its context is filling up.

The bundled dashboard is the model (kaoiro `1027267c`, `dashboard/src/lib/expression.ts`).

## Which picture

The picture is that of the agent's state, by the [order for images](connection.md#persona-images):
the state's picture, else the `idle` picture of the persona, else the initial of its name.

A persona has pictures for `idle`, `thinking`, `tool_running`, `waiting_input`,
`waiting_permission`, `done` and `error`, and may have `fatigued`. The server accepts no picture
for `waiting_question` (the agent waits for an answer), `sending` or `disconnected`.
`waiting_question` shows the `waiting_permission` picture, by the same order, so that an agent
that needs a person shows it in its face. `sending` and `disconnected` show the `idle` picture.
The mark and the word say what the state is. A disconnected face is grey.

A request and the [end of a turn](faces-after-a-turn.md) can go before the state's picture, in the
[order](faces-after-a-turn.md#which-picture-goes-first) of the faces after a turn.

## Tired

A face uses the `fatigued` picture instead of the state's one while nothing
[goes before it](faces-after-a-turn.md#which-picture-goes-first) and all of this is true:

- the state is `idle` or `waiting_input`;
- `ext.session_capabilities.supports_context_usage` of the agent's latest state is `true`;
- `ext.context.used_percentage` is a finite number of 60 or more, compared as sent, not rounded.

In every other case, also with a missing field or one of another type, the picture is that of the
state. A persona without `fatigued` shows its `idle` picture while the three are true.

- This applies to each face that shows an agent in its state of now: the tiles of the desks, the
  seats, the head of a conversation, the list of what waits, the window of a question and the list
  of a desk reset. Pictures that stand for a persona (starting, copying, assignments) and the
  face of a permission card stay as they are.
- A viewer is not given `context` or `session_capabilities`, so a viewer sees no tired face.
- The number and the [mark of the context](look.md#states) stay as they are. The mark warns from
  80 percent; while no mark stands there, the picture is the only sign on a seat.
- The face is decoration and has no alternative text, as today.

## Differences from the bundled dashboard

| | Bundled dashboard | This client | Why |
|---|---|---|---|
| Waiting for an answer | The `idle` picture | The `waiting_permission` picture | A person who has to answer is seen in the face |
| Where the tired picture is used | Cards, the head of an agent's window, the strip | Every face that shows an agent's state of now | The same agent is shown in this client's lists |
| When the picture changes | On cards and heads, each state stays at least 2 seconds, `done` and `error` 3 minutes unless something new happens, and a waiting request keeps its picture | At once, except that [the end of a turn is kept](faces-after-a-turn.md) | A face that waits for a person is not delayed |
| A persona without pictures | A drawn face that changes with the state | The initial of the name | Today's behaviour |
| A broken `session_capabilities` | Ignored as a whole if the attachment or dialog field is not a boolean | Only `supports_context_usage` is read | Differs only for a broken report |

## Checked

| Area | Cases | Negative control |
|------|-------|------------------|
| Condition | Each state, also an unknown one; 59.9, 60 and 100 percent, a text `"70"`, Infinity, no `context`; the capability `true`, `false` and absent, and `true` in a report whose attachment field is not a boolean, which is tired here | Round the number before comparing; leave out the rule on the state; compare without asking whether the number is finite |
| Picture | A persona with and without `fatigued`; a `fatigued` picture that cannot be read | Ask for `fatigued` without the order of images |
| Waiting for an answer | `waiting_question` asks for the `waiting_permission` picture, and shows `idle` if that cannot be read | Ask for the picture of the state |
| Places | A tired agent in each listed place; the pictures that stand for a persona | Leave one listed place out |

Estimate: 33 lines in `src/` (the rule 12, the face 7, the places 14) and 90 in tests.

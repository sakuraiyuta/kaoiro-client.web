---
title: Make the desk of a matter the main screen
status: accepted
date: 2026-12-26
opened: 2026-12-26
supersedes: []
superseded_by: null
related_specs: [desk]
related_adrs: [2, 3, 4]
---

# ADR-0005 — Make the desk of a matter the main screen

## Status

Accepted (operator decision on a throwaway mock-up, 2026-12-26)

## Context

- The bundled dashboard is organised by agent: a grid of agents, and a log for
  each. An operator who runs several agents on one goal has to collect the state
  of that goal from several logs.
- The operator wants to check progress and direction often without managing
  details.
- This client is written from scratch and does not have to follow the screens
  of the bundled dashboard.

## Decision

- The main unit of the client is a **matter**: one goal that one or more agents
  work on.
- Each matter has a **desk**. The operator sits on the near side and the agents
  of the matter on the far side. Questions, state, results, decisions and
  exchanges belong to the desk.
- The centre of the desk is a state sheet that agents keep rewriting, with the
  changes since the last look marked. The log is evidence behind it.

## Consequences

### Positive

- The operator reads one sheet instead of several logs.
- The persona images get a function: they show who works on the matter and who
  needs an answer.

### Negative

- Everything an agent says or does has to be attached to the right matter.
- The state sheet is only as good as the agents that write it.

### Neutral

- kaoiro rooms are the likely base for a matter. How far they fit is open
  ([matter-and-room](../open-questions/matter-and-room.md)).

## Alternatives considered

| Option | Reason rejected |
|--------|-----------------|
| Grid of agents with a log for each | The bundled dashboard already does this, and the state of a goal stays scattered |
| Threads inside the conversation | Too costly, and still a log to read |

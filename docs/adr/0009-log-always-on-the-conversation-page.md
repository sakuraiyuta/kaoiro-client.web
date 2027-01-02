---
title: Keep the log on every conversation page that agents lay out
status: accepted
date: 2027-01-02
opened: 2027-01-02
supersedes: []
superseded_by: null
related_specs: []
related_adrs: [1, 6, 8]
---

# ADR-0009 — Keep the log on every conversation page that agents lay out

## Status

Accepted (operator decision, 2027-01-02). Nothing of it is built.

**This is no specification of the layouts.** The next step is to settle that
specification with the operator, from the list in
[issue 2277](https://github.com/sakuraiyuta/kaoiro/issues/2277) of the kaoiro
repository. No implementation starts before it.

## Context

The conversation with an agent is a list of messages in order of time, in
Markdown with [diagrams](../specs/diagrams.md). The goal of the operator is that
agents build the whole conversation page freely from A2UI components and can
change what they showed. Such a page alone would no longer say what was said, and
when.

## Decision

- Agents lay out the conversation page themselves, from the components of a known
  catalog. Components that only show something come first, those to press or fill
  in second.
- The log in order of time, as it is today, is a **standard part that every
  conversation page contains**, whatever an agent lays out.
- The log can be folded and unfolded, like a window. Folded, it is still on the
  page.
- No layout can remove the log or leave it out. Without a layout, or with one that
  the client cannot draw, the log is there.

## Consequences

- What was said stays readable in its order, also if an agent changes or drops a
  part of its layout.
- The client places the log itself and does not depend on a layout to name it.
- Every layout has to leave room for the log, also on a narrow screen.
- What the log holds for a part of a layout, how its folding behaves and where it
  stands are open. They are in the list of the issue.

## Alternatives considered

| Option | Reason rejected |
|--------|-----------------|
| Layouts inside single messages only | The operator wants the whole page to be open to agents |
| A page without the log, or with the log only where an agent puts it | The log has to be there at all times |

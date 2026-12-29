---
title: Roadmap
description: The order in which the client gains its new experiences and its first agent-driven components.
status: draft
last_updated: 2026-12-29
---

# Roadmap

The order below was decided by the operator on 2026-12-26. It is a guide, not
a strict sequence. What is built first with the current server is in the
[first release](../specs/first-release.md).

The main screen is the [desk](../specs/desk.md)
([ADR-0005](../adr/0005-matter-desk-as-main-screen.md)). The experiences below are
built on it.

## Experiences

| Order | Experience | Goal |
|-------|------------|------|
| 1 | Expressive conversation | Communication between a peer and the operator becomes more comfortable and visually clearer, using A2UI |
| 2 | Attention in one place | Questions, approvals and reports from all agents are gathered in one view. Overlaps with 1: it shows the same cards |
| 3 | Persona presentation | A more appealing presentation, possibly with 3D persona models. Last, because it needs large persona and server changes and is not an essential function |

## First components of the expressive conversation

| Order | Component | Purpose |
|-------|-----------|---------|
| 1 | Question card with comparison | Show background, a comparison of options and a recommendation; the operator answers in place. Also tests whether it can replace form-based questions |
| 2 | Work report card | Show progress, direction and remaining work, so the operator can check often without managing details; the next instruction can be sent from the card |
| 3 | Review card | Comment on lines of a diff or paragraphs of a document and return the comments to the peer |

## Work in the kaoiro repository

The operator decided on 2026-12-27 that this project files issues in the kaoiro
repository and does not implement there. When a server feature arrives is therefore
open.

- [Issue 2012](https://github.com/sakuraiyuta/kaoiro/issues/2012): the record of a
  team's work (matters, state sheet, non-waiting questions, decisions, exchanges).

- [Issue 2092](https://github.com/sakuraiyuta/kaoiro/issues/2092): the first step of the
  state sheet, one report per agent for its room and matter. It is on the `develop` branch
  of kaoiro. This client receives and keeps the reports
  ([state sheets](../specs/state-sheets.md)) and shows them at the desk and for closed
  matters ([reports on the desk](../specs/desk-sheet.md)). Separate from them,
  [team work](../specs/team-work.md) shows the first line of each status line in its parts.
- [Issue 2053](https://github.com/sakuraiyuta/kaoiro/issues/2053): questions that hold no
  turn open. Answering is in kaoiro `v2026.12.28.1`. Asking back,
  ordered answers and the recorded matter are on its `develop` branch.
  This client has [answering and asking back](../specs/later-questions.md),
  including [orders and matters](../specs/ordered-answers.md).
- [Issue 2093](https://github.com/sakuraiyuta/kaoiro/issues/2093): the representative of a
  room, on kaoiro's `develop` branch. This client uses it for [one lead per room](../specs/desk-lead.md).
- [Issue 2094](https://github.com/sakuraiyuta/kaoiro/issues/2094): read-only panels
  and the [client hint](https://github.com/sakuraiyuta/kaoiro/issues/2026)
  are on kaoiro's `develop` branch. This client [draws the panels](../specs/panels.md)
  and declares support on each join.

## Documentation for users

The operator decided on 2026-12-29 that the documents for users, arranged by function, get a
website of this project later. Until then [features](../features.md) lists what is built, and
the [specs](../specs/README.md) stay as they are: one for each subject, with the details.

## Proposals, not decided

- Full coverage of the bundled dashboard is the final goal, not a condition for
  the first release. The first release has the minimum for daily operation plus
  one new experience.
- Extract the dashboard's protocol client into a framework-independent package
  in the kaoiro repository and use it from both clients.
- Keep the current persona images in the first release, behind an interface
  that a later 3D renderer can implement.

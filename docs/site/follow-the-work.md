---
title: Follow the work
description: Give a team a matter with a goal, see where it stands, read its panels, close it and look back.
status: draft
last_updated: 2027-01-01
---

# Follow the work

[日本語](ja/follow-the-work.md)

A **matter** is what a team works on, with a goal. This page is for an **operator**. A viewer sees no matter, report or
panel.

**In short:** open a desk, select **Open a matter** if it has none, and follow the work under **Where it stands**.

![The desk of the made-up team Booking site: the matter with its goal beside what waits, and below them where the lead
stands, with the course of the work](../images/site-matter-en.png)

## Open a matter

On a desk without a matter, select **Open a matter**. Give it a title and, if you like, a goal, which can be Markdown.
A desk has one open matter at a time. **Edit the matter** changes both later.

## Where it stands

When the lead of the team has sent a report, the desk shows **Where it stands**: what was reached and, if given, what
comes next and the **Course**. The agent wrote it, and nobody checked it. While there is no report, the lead's status
line is there instead. A desk without a lead has neither: [choose one](set-up-a-team.md#choose-a-lead).

**What the others say they do** opens the status lines and reports of the other agents. **History** beside a status line
shows the earlier ones. How many are kept applies to all agents, and a lower number removes the rest at once. **Erase
the history** clears the present status line of that agent too. Neither can be undone. Reports need kaoiro://agents
`v2026.12.29.1`.

## Panels

An agent can also write a **panel**, marked **Read only**: a text, a comparison table, a list of steps, or a table of
who does which work. You cannot press anything in it, and nobody checked it either. A panel of the lead is on the paper
of the lead. The others are in **What the others say they do**. Panels need kaoiro://agents `v2026.12.29.1`, a table of
work `v2026.12.31.1`.

![A panel with a table of work: each piece of work with its agent and the stages design, build and review, marked done,
in progress or not started, with date and time](../images/site-panel-en.png)

In that table, each row is a piece of work and each column after the agent is a stage. A mark tells **Done**, **In
progress**, **Stopped**, **Left out** or **Not started** (a dash), and the key below names them all. **(author)** after
a time means that the agent who wrote the panel gave it. The server did not record it.

## Close a matter

**Close the matter** asks first. A closed matter cannot be edited or opened again. The team, its conversations and
sessions stay as they are. If you tick **Then reset this desk**, a confirmation of the reset opens after the close
([what a reset does](../specs/resetting-a-desk.md)).

## Look back

- **Closed matters of this team**, on the matter, lists them, and **All closed matters** on the list of desks lists
  those of every desk.
- **Last reports** of a closed matter shows what the agents reported in the end, and their panels.
- A matter that stays open after its desk was deleted is on the list of desks, under **Open matters without a desk**.

## Read the reports of all desks

**Reports of all desks** is on the list of desks and, in a narrow window, under **Actions and order**. Only an operator
has it. It lists the reports and panels of every desk and of the waiting room, the lead first. The name of a desk leads
there. To reply to a report, go to its desk.

![The window Reports of all desks: for each desk its matter and the reports of its agents, the lead first, with what was
reached, what comes next and the course](../images/site-reports-en.png)

## Details

- [Reports on the desk](../specs/desk-sheet.md) and [of all desks](../specs/reports-of-all-desks.md)
- [Panels](../specs/panels.md) and [the table of work](../specs/assignments.md)
- [What a matter is](../specs/desk.md#what-a-matter-is) and [team work](../specs/team-work.md)

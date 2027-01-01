---
title: Reports of all desks
description: One window that lists the present reports and panels of every desk, to read only.
status: accepted
last_updated: 2027-01-01
related_adrs: [5]
related_specs: [desk-sheet, state-sheets, panels, places, look]
---

# Reports of all desks

**Purpose.** An operator with several teams can read where each of them stands without opening every desk.

The bundled dashboard has this list behind a button (kaoiro `5c7de049`, `StateSheetDialog.svelte`).
[Reports on the desk](desk-sheet.md) put the reports at their desks instead, while the dashboard still had the list. With
the dashboard gone there would be none, and the reports of the waiting room could be read nowhere.
**This withdraws the decision of 2026-12-29 that there is no list of all rooms**, which the operator approved on 2027-01-01; the
reports at the desks stay as they are.

Nothing is asked of the server for it: the client already [keeps the sheet of every room](state-sheets.md#asking) and
hears its changes. It needs the same capabilities as the desk, `state_sheet` and `matters`, and `panels` for the panels.

**Not included:** replying, which is done at the desk; status lines; closed matters; a search, a filter, an order by
time, and marks of what is new.

## Where and who

"Reports of all desks" stands on the list of desks beside "Conversations between agents", in a narrow window in the same
fold. It is there only for an operator whose connection offers sheets. While the connection is lost it stays and is off.

It opens a [wide window](look.md#windows-over-the-page), and not a page of its own or a part of the first page:

| Alternative | Why not |
|-------------|---------|
| On the tiles of the first page | That page answers who waits. Five lines and a course for each agent would bury it |
| A page with an address | It needs a place in the router, a way back and its own rules after a reload, for a look of a minute |

The focus starts at the heading. Escape, a click outside and Close close it, and the focus goes back to the button.
Nothing is lost by that.

## What it shows

One column, at every width. At 360 pixels long names and times wrap; nothing scrolls sideways but a wide panel in itself.

1. Once at the top: that the agents wrote this themselves and nobody checked it.
2. For every desk in the order of the page, then the waiting room: its name, and the title of its open matter or that
   there is none. The name of a desk is a link that closes the window and goes there. The waiting room has no link.
3. Below it the authors: the [confirmed lead](desk-lead.md#what-the-room-says) first with the mark "Lead", then the others
   by name. Each has the parts that the desk uses for an agent that is not the lead: time, what was reached, next step,
   course in lines, then the panel. The mark "Not at this desk any more" follows
   [the same table](desk-sheet.md#where-each-report-goes).

| The sheet of a desk | Said there |
|---------------------|-----------|
| Ready, without a report or panel | "No reports" |
| Ready, and its panels could not be read | The reports, and the words of the desk for that |
| Not confirmed, not available | The words of the desk for it |
| The same one of these two for all | Once at the top, and no list of desks |

Without the list of desks there is no section at all, and the window says once that the reports are not confirmed. That
holds for a report of the waiting room too that has already come. The sections appear by themselves with the list.

It follows what arrives while it is open. A new report takes the place of the older one of its author; nothing is sorted
by time, so a report does not jump to another place.

**Connection.** When it is lost the reports go, as at a desk, and the window says that there is no connection. A new
connection with the same capabilities leaves it open, and it fills again. One that lacks a capability which the last one
had closes it, also when the list does not use that one: the page with its state
[is dropped](connection.md#state) then. The button opens it again where there are sheets. The loss of the role closes it
too.

## Words

| Use | English | Japanese |
|-----|---------|----------|
| Button and heading | Reports of all desks | すべての机の報告 |
| No open matter | No open matter | 進行中の案件なし |
| Nothing there | No reports | 報告なし |

The other words are there: "Lead", the source note with its [explanation](standing-explanations.md), the times, the states of a sheet, the mark of somebody who left, and "no
connection" of the [connected clients](connected-clients.md).

## Differences from the bundled dashboard

| | Dashboard | Here | Why |
|---|---|---|---|
| Status line | Its first line below the report of each agent | Not in the list | It is another text of another time, and the seat and the desk show it |
| Course of the lead | Above all reports of the room | In the report of the lead | One part for all reports |
| To the desk | No way | The name is a link | Replying is done there |

## Checked

| Case | Negative control: this has to make a test fail |
|------|------------------------------------------------|
| Each line of the table of sheets, alone and for all | Say "No reports" for a sheet that is not confirmed |
| Three desks and the waiting room, in each order of the page; a lead with and without a report, a lead that left; a panel without a report; somebody at another desk now | Leave out the waiting room; take the lead without the check of membership |
| Opening and a change of a report: no request | Ask on opening |
| A report, a new matter and a panel that arrive while it is open; a desk that is deleted | Copy the sheets on opening |
| The connection lost and back; the role lost; back without sheets; a viewer; a server without sheets, and one without panels | Show the button by the role alone |
| Text with `<b>`, a link and Markdown in a report: as written. No button to reply | Draw it as Markdown |
| In the browser: 8 desks with 40 reports and a panel, 360 and 1440 pixels, both languages, light and dark, keyboard alone | - |

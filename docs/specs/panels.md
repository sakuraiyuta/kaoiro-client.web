---
title: Read-only panels
description: Where to read an agent's comparison or procedure and how the client checks and draws it.
status: accepted
last_updated: 2026-12-31
related_adrs: [1, 2, 5, 6, 8]
related_specs: [assignments, state-sheets, desk-sheet, team-work, connection, look, places, phone-layout]
---

# Read-only panels

An operator or admin can read the latest panel of each author on the
current sheet of a desk or the lobby, and on the last sheet of a closed
matter. A panel can contain text, a comparison and steps. An agent writes
it independently of its report. Either can stand alone.

No editing, history, deletion, notification, new page or request. Nothing
goes into chat, a draft, a status line or the count, order or marks of
what waits. No controls, questions or permission decisions in a panel.
Draw v1 directly in Svelte under [ADR-0008](../adr/0008-svelte-panels.md).
The catalog v2 adds a table of [assignments](assignments.md). That spec
has its checks and its drawing, and lets a panel show the picture of an
agent. All other rules here hold for both.

## Connection

Follow the [sheet protocol][wire] and [client declaration][join].

- A build that can draw **every** part of a catalog in every current room
  sends its name in `features`, now `["panels.v1", "panels.v2"]`, with its
  existing name and version on every `agents:lobby` join, including
  reconnects. This says
  what the product can draw, before the role or server features are known.
  Use `[]` until the complete view ships, also for a text-only build.
  End the join to withdraw it and declare afresh on the next one.
  No update on navigation or in an instruction. Ending the join need
  not clear the server's [last recorded hint][hint].
- Read and show panels only while live with `matters`, `state_sheet` and
  `panels` all exactly `"v1"` on this join. Ignore panel data otherwise,
  including anything buffered before a viewer's join reply. A viewer
  gets no private reads, frames or notices. Report-only servers keep
  [the existing behaviour](state-sheets.md).
- Keep the existing version `"0"` requests. Rooms can still be read together.
  The acknowledgement and later snapshot for a live room, the direct
  reply for a closed matter and the report rows are unchanged. A client
  without panels ignores the added field and event.

## Two lists on one sheet

Use [the same request, target and lifetime](state-sheets.md#which-answer-counts)
for both lists. Only a matching snapshot replaces both. For `panels`
absent or an empty list show nothing. For `"unavailable"`, a broken list
or duplicate authors show one "The panels cannot be read" line in place
of the panels. Keep the reports. A sheet failure removes both lists,
with the existing sheet message alone.

A panel row requires strings `agent_id`, `reported_at`, `title`, `text`,
a safe integer `revision` and a present `surface`. Ignore extra envelope
fields. One missing or mistyped required field makes the **whole list**
unreadable. Unlike the row rules of [connection](connection.md#state)
and [state sheets](state-sheets.md#what-is-kept), this replaces the list
with a notice and adds nothing to `dropped`. A present but invalid surface
uses the fallback for that row alone. Key by author ID in a Map,
including IDs such as `__proto__`. Never match authors by name.

- Ignore malformed `panel_changed` events without counting them in `dropped`.
  Ignore changes before a baseline.
  Require string `room_id` and `target` and either `unavailable: true`
  or a panel row in `row` and a list of string IDs in `removed`.
- Different target on a held sheet, including an unavailable change:
  drop both lists and ask again for just that room. Same target and
  unavailable: discard only panels and show the line. A single row
  cannot recover an absent or unreadable list. Wait for a new baseline.
- On a readable list, even an empty one, remove the named IDs and the
  author, then insert the whole new panel. Report changes do the same
  for reports alone. Apply in delivery order. Never compare the two
  revisions. Check the data afresh for each author, target and replacement.
- A matter opening, closing or changing identity clears both lists before
  the next read, including between two periods without a matter. Renaming
  it does nothing. A sheet reset restarts live reads. Leaving the room
  changes placement only. Discard both lists on loss of the room or
  connection, logout or loss of access. No browser storage or logging.

## Where to read it

Use the union of report and panel authors, once each. Follow
[the seat and departure rules](desk-sheet.md#where-each-report-goes).

| Author | Place |
|--------|-------|
| [Confirmed lead](desk-lead.md#what-the-room-says) with a seat | After the report and course, before the status line. Without a report, omit "Where it stands" and put the panel before the status line |
| Another seat | Open the paper of the others to read the panel below its status line and any report, across the row |
| No seat | In the same row as its report or a row of its own in the paper of the others, after the seats, by name then ID. Keep the heading even for a lone panel. Open the paper to read it |
| Lobby | On the list of desks, below the lobby seats and absent agents, before the wide last row. By name then ID. Outside the narrow fold and the scrolling seats. No lobby reports or empty heading |
| Closed matter | In "Last reports" in either list, after each author's report if present, by name then ID, without a departure mark |

Give a panel-only row the same author heading as a report row. Show the
departure mark once per row, in the heading if present, otherwise in the
frame. The [explanation of the agents' own words](standing-explanations.md#inventory)
is beside “Where it stands” for the lead with a report. With only a panel,
it is beside “Status line of NAME” after that panel. In the expanded
paper of the others, the mark is beside the fold button. In the lobby
and archive, it follows “Written by the agents”. Show a panel
failure above the lead's content, in the lobby panel position or in the
open reading. Show nothing for an unconfirmed or unavailable lobby sheet.
No report or panel of another room follows an agent that moves. A change
of lead moves the view without a read.

For [a closed matter](desk-sheet.md#a-closed-matter), use the same single
reading and discard both lists when it ends. Require the matching matter
and room and an array of reports. Keep the report outcome separate, even
if all its rows are malformed. With an empty array and panels, say
"No separate reports." With no panels or an unreadable panel list,
keep the existing empty report message.
A panel failure still gets its own line. A refused, late or mismatched
reply can never supply panels. An open reading survives a live sheet reset.

## Frame and content

Every frame, including a fallback, starts with "Read only", the name if
known and different from the ID, the server's author ID and
the panel time. Use the same local time as for reports, followed by
`(YYYY-MM-DD HH:mm UTC)` so everyone can compare the same instant.
Wrap between the two times first. Keep each on one line if it fits
on a line of its own. Otherwise let it wrap inside the frame so even
the closing parenthesis stays visible. For an invalid date show just
one em dash. For seated authors use the seat name.
Without one and in closed matters use the author's report name, then
the agent list, then the directory, then ID alone. Sort panel-only rows
by this name or ID among the report rows.

The frame owns attribution and placement and selects the body by catalog
ID, so the body knows nothing about the frame or the desk.

Use [paper colours and type](look.md) in light and dark. A thin neutral
edge, source text for metadata and notes, a bold heading with a rule
below it for the title and normal text for values. The title is one
level below the heading of its section or author. A lead's panel without
a report has no such heading before it, so its title is on the level of a
section. No status colours,
badges, progress bands or button shapes, except the
[marks of assignments](assignments.md#colours-of-the-marks). Even words asking for approval
are just text. Keep these values out of live announcements of what waits.

Check the entire [v1 catalog][catalog] shape before drawing, or that of
[v2](assignments.md#check) for a surface with the ID of v2. Use the
[shared examples][examples] as the reference. Require exactly the own
keys below inside the surface, with no extra properties at any depth.

1. `version` "1.0" and one `createSurface` with `surfaceId` "panel",
   `catalogId` exactly `https://github.com/sakuraiyuta/kaoiro/catalogs/panels/v1`
   and `components`. Never fetch the ID.
2. First component `id` "root", `component` "Column", `children` the
   ordered IDs `b1` through `bN` of the remaining one to four components.
   Each has that exact `id`, its `component` and only these fields:
   - Text has `text`.
   - At most one Table has `columns` (2–6 headings) and `rows` (1–10
     arrays of that width). A cell is a string or a pair of `mark`
     (`plus`, `minus`, `equal`) and `text`.
   - At most one Steps has `items` (1–12 objects with `state` of `done`,
     `active` or `planned`, `text` and optionally `note`).
3. Require single-line strings for the title and all free values. Reject
   C0, DEL, C1, U+061C, U+200E–200F, U+2028–202E and U+2066–2069.
   Leave byte limits and visibility checks to the server as the dashboard
   does. No data binding, functions, styling or actions.

On any mismatch, including an unknown catalog or surface version, show
only the server's `text` inside the frame, one line per LF including blank
lines. Allow LF only here. If that text is empty or any other forbidden
character occurs in it, replace the entire body with the fixed safety
notice, whatever the catalog ID. Never
mix drawn and fallback parts.

- All content is literal. No HTML, Markdown, links or requests. Preserve
  spaces, wrap long words, isolate each value and each fallback line for
  bidirectional text and clip stacked marks at value and frame boundaries.
- In order, draw paragraphs, a native table with column headers
  (`scope="col"`) and a numbered list. Keep marks outside the value,
  with the spoken word once and the symbol hidden from screen readers.
  Each step has its state in words, text and any note, one below the
  other even at 360 pixels. This list is independent of the report course.
- Equal columns, at least 7 rem each. Use local CSS classes for the five
  widths. Only the table region scrolls sideways. Name it by the panel
  title and make it keyboard focusable, with a visible ring. A swipe in
  it never changes desks. Check replacements afresh but keep the author's
  frame, focus and table scroll position within the new bounds. If the
  table or frame disappears, follow [focus rules](moving-around.md#where-the-focus-goes).
  Do not scroll to or focus a new panel.

## Words

Use the existing [report words](desk-sheet.md#new-words) for departures,
step states and the unchecked note. Leave server text in its original language.

| English | Japanese |
|---------|----------|
| Read only | 表示専用 |
| The panels cannot be read | パネルを読めません |
| This panel is not shown because it cannot be drawn safely | このパネルは安全に表示できないため、内容を省きました |
| No separate reports. | パネルとは別の報告はありません。 |
| Plus (+), Minus (−), Equal (=) | プラス (+)、マイナス (−)、等しい (=) |

## Checked

| Frame in Chrome, both languages | Expect | Negative control |
| --- | --- | --- |
| Give the source line 259 px, then the entire frame 259 px. Double the text alone | Both times fit, including `UTC)`, with no sideways scroll | Force each time onto one line. The UTC time takes about 299 px at 28 px |
| Repeat with ordinary text and room for only one time per line | Both times stay whole | Let the UTC date fill the space left after the local time |

- Stand-in server through the actual connection and page. Omit each
  capability in turn, change roles, reorder join and snapshot, interleave
  rooms, replace a target and send late replies. Exercise every list
  outcome, reset, removal and independent update above. Close and reopen
  a reading before its answer. Include duplicate, inherited and equal-name
  IDs, missing seats, a move, deletion, a lead change and panels alone.
  Check a renamed seat, the note before a lead's lone panel and the
  note above lobby panels. Try an unreadable lobby sheet on the list of desks.
  Two good panels and one missing its title give one notice. In a closed
  matter with all report rows malformed, good panels still appear.
- Real kaoiro at the [pinned revision][wire]. Write both examples through
  the tools, replace just one list, reconnect and close the matter. Check
  the lobby, both closed lists, operator, admin and viewer. Compare the
  declaration on the wire and `drawn` after instructions from declaring
  and plain clients in the same room. Repeat report reads without panels.
- Built page under the unchanged [policy](../guides/deployment.md).
  Follow the [browser matrix](../guides/design.md#before-a-change-of-the-page-lands)
  and [phone measures](phone-layout.md#measure). Try a 6 by 10 table,
  12 steps, long names, repeated spaces, RTL, combining marks, empty and
  large sheets. Check contrast, focus, touch and keyboard scrolling,
  and the accessibility tree for reading order, headers, marks and states.
  Replace a focused, scrolled table, then remove the table and the panel.
  Check focus and scroll position after each change.
- For each structural limit try both edges and one outside. Break one
  key, reference, type, enum, version or control rule at a time. Try
  markup, URLs, permission wording, a cycle and a catalog override.
  Verify fallback, the safety notice, no requests or actions and intact
  neighbouring rows. Prove the browser detects a deliberate policy violation.
- Negative controls: separately bypass capability and target checks,
  retain a stale panel, allow an extra key or bidi control, then omit
  one placement or part while declaring v1. Each must fail the test for
  that rule, placement or part.

[wire]: https://github.com/sakuraiyuta/kaoiro/blob/4973aeed68d8a81d2652394690b23d2cdcd406c6/docs/reference/protocol/channels.md#state-sheets
[join]: https://github.com/sakuraiyuta/kaoiro/blob/4973aeed68d8a81d2652394690b23d2cdcd406c6/docs/reference/protocol/channels.md#connected-clients
[hint]: https://github.com/sakuraiyuta/kaoiro/blob/4973aeed68d8a81d2652394690b23d2cdcd406c6/docs/reference/inter-agent/rooms.md#what-the-operators-client-draws
[catalog]: https://github.com/sakuraiyuta/kaoiro/blob/4973aeed68d8a81d2652394690b23d2cdcd406c6/docs/adr/0093-read-only-panels.md
[examples]: https://github.com/sakuraiyuta/kaoiro/blob/4973aeed68d8a81d2652394690b23d2cdcd406c6/protocol/fixtures/panels-v1.json

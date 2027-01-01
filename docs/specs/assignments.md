---
title: Assignments in a panel
description: Which agent has which piece of work and how far each of its stages is - what is checked, how it is drawn at each width, and the marks.
status: accepted
last_updated: 2026-12-31
related_adrs: [1, 8]
related_specs: [panels, connection, look, phone-layout]
---

# Assignments in a panel

An operator or admin sees at a glance who does which work, how far each stage is and since when. The operator chose
the look on 2026-12-30 from a sample ([issue 28](https://github.com/sakuraiyuta/kaoiro-client.web/issues/28)).

The [catalog v2 of kaoiro][wire] adds one part, Assignments, to the [read-only panels](panels.md). All that spec says
about capabilities, the two lists, places, the frame and the parts of v1 holds here too. This one says what is
different. The part is drawn directly in Svelte for the reason of
[ADR-0008](../adr/0008-svelte-panels.md): its form is fixed and its values are literal.

Not included: editing, filters, sorting, anything to press, a notification, a history, other new parts, a way to add
parts later.

## What the client declares

Every join sends `features: ["panels.v1", "panels.v2"]`, from the release on that draws all of v2. A server that knows
only v1 ignores the second name. It keeps sending v1 panels, and nothing on the pages changes.

## Check

A surface whose `catalogId` is exactly `https://github.com/sakuraiyuta/kaoiro/catalogs/panels/v2` is checked by the
rules here, every other one by [those of v1](panels.md#frame-and-content), whose checks stay as they are. An
Assignments part under the ID of v1 is a mismatch.

- `version`, `createSurface`, `surfaceId`, the root and the references `b1` to `bN` as in v1, with one to four parts.
  Exactly one is Assignments, at most one a Table, at most one Steps. Exactly the own keys below, at any depth.
- **Assignments** has `stages`, 1 to 6 of `{key, name}`, and `rows`, 1 to 20 of `{key, title, agent_id, cells}`.
  The keys of the stages, their names and the keys of the rows are each distinct, compared exactly.
- A key matches `[A-Za-z0-9_-]{1,32}` and an `agent_id` `[A-Za-z0-9._-]{1,256}`, from the first to the last character.
  `agent_id` can be null.
- `cells` has one entry for each stage, in their order: null, `{state, at, source}` with the state `done` or `active`
  and the source `server` or `author`, or `{state, reason}` with the state `stopped` or `skipped`.
- `at` is `YYYY-MM-DDTHH:MM:SSZ` and a date and time that exist, in the years 0001 to 9999. The parser of the browser
  takes 30 February as 2 March and 24:00 as the next day, so the result is compared with the text.
- Text, Table and Steps have the fields and counts of v1.
- Every free value is a string of one line that is not empty and has none of the characters that v1 rejects. **Unlike
  in v1, the client checks the lengths itself**, in bytes of UTF-8, because the widths below are measured within them:

| Value | At most |
|-------|---------|
| Name of a stage | 48 |
| Title of the panel, title of a row, reason, heading of a Table | 96 |
| Cell of a Table, text and note of a step | 256 |
| Text | 384 |

One mismatch in the surface or the title and the frame shows the whole `text` of the server or, if that is empty or has
a character that is not allowed, the safety notice, [as for every catalog](panels.md#frame-and-content). A surface that
can be drawn is drawn, also if its unused text is empty.

The rules for a panel row and for the list are those of [panels](panels.md#two-lists-on-one-sheet), also for a
`revision` of 0 or less, which the server does not send. **Each panel that arrives replaces the one before, without a
look at the numbers.** The server writes, numbers and announces the panels in one process and sends the first list from
there too, so on one connection they arrive in the order of their numbers. `reported_at` never decides: the clock of
the server can go back.

## The two forms

The parts stand in their order below the title of the panel. Assignments is a table or a list of blocks, by the
**width that it has there**, not by that of the window: at 1440 pixels a desk gives it 1194, the lobby 726 and a closed
matter 540.

**The table needs 300 pixels and 130 for each stage.** With less room there are blocks.

| Stages | 1 | 2 | 3 | 4 | 5 | 6 |
|--------|---|---|---|---|---|---|
| Table from | 430 | 560 | 690 | 820 | 950 | 1080 |

- **Table.** The columns are the work, the agent and the stages, 175, 125 and 130 pixels wide at the limit. More room
  is shared in the same proportion, so a longer reason moves no column. A row has the title in bold. A thin line is
  below each row and a thicker one below the headings. What is in a row begins at its top, also next to a long value.
- **Blocks.** One for each piece of work: its title in bold, its agent, then the stages in two equal columns, each with
  its name above its mark. A thin line is below each block.
- Nothing is cut, folded or scrolled sideways. Every value wraps, also a word that is longer than its place. Spaces
  are kept, directions isolated and stacked marks clipped at the edge of the value, as in v1.
- The width is read before the first drawing, so the first frame has the right form. It is read again when the place
  gets another width.
- When another width changes the form, what stands below may move. The focus stays on its element, and the client does
  not scroll. At the same width nothing moves by itself.
- A Table before or after this part keeps its element, its sideways position and the focus when a new panel replaces the
  old one, [as in v1](panels.md#frame-and-content).

**No state, date or time breaks within itself**, from the limits above up and in blocks down to a window of 360. This
holds for the fonts of the page at their normal size. A zoom of the page only takes width away: a table becomes blocks,
and it holds as long as the window still has 360 of its pixels. With the text alone enlarged, or a font that is much
wider, a line may end anywhere in them. Even then nothing in this part is cut or goes sideways, all of it can be read,
and the blocks keep two columns.

## A stage

A mark of 22 pixels, and beside it the state in bold with one more value below. State and value are 14 pixels.

| Cell | Mark | Below the state |
|------|------|-----------------|
| `done` | Green disc, white check | Date and time of the change |
| `active` | Yellow disc with a darker edge, dark triangle | Date and time of the change |
| `stopped` | Red ring with a slash | The reason |
| `skipped` | Grey disc, white double arrow | The reason |
| null | A dash and nothing else | - |

- **Times** are in the zone of the device: `12/30 11:39` in Japanese, `Dec 30 11:39 AM` in English, where `1/2` could be
  two different days. The seconds are dropped. The year is added if it is not the present one of the device:
  `2025/12/30 11:39`, `Dec 30, 2025 11:39 AM`. Date and time can stand on two lines. An exact `datetime` stays with
  each. The year has no era: west of UTC the first hours of the year 1 are shown with the year 1, though it is still
  the year before there.
- **All days, times and years of one table and the name of the zone below it are always of one and the same zone.** It is
  told by its region, because two regions at the same distance from UTC have different names. If the device changes its
  zone while the page is open, the whole table is in the new zone at the latest from the next look at the clock of the
  page: about every minute, and when the page is shown again. Before that it is wholly in one of the two. Only where
  the browser names the zone `Etc/Unknown`, which it refuses as an option, the table uses UTC, as Chrome does for such
  a device. A zone that it names by a distance, such as `+08:00`, is used as it is.
- **A time with the source `author`** is followed by "(author)", in the same line if there is room. This is text, so it
  is seen and heard alike.
- **The key** below shows the four marks and the dash with their words, always all five.
- Below the key, **"Times: Japan Standard Time"** names the zone of the device once, if there is a time. It is the name
  that holds in summer and in winter, because the cells can have times of both.
- Below that, if a time has the source `author`, one line says what "(author)" means.

## The agent

- The name that the lists of the server have now, also for an agent that is offline or at another desk, and beside it
  the picture of its persona, 34 pixels high and at most 28 wide. Its place is kept while it loads. Without a picture
  the first letter stands there, as at other places.
- An ID that no list has, also that of a deleted agent, stands as it is, without a picture. Null is "Unassigned".
- The picture is read as at all other places, by the persona that a list names. No address is made from an ID or a text
  of the panel, and nothing is read for an ID in no list or for null. This is all that a panel makes the client read.
- The picture is that of the state `idle`, whatever the agent does, and never grey.
- **While the states of agents change, nothing in the panel changes.** It says what its author wrote and nothing about
  who works now. Only a new panel, a name or a persona, the language, the width, the turn of the year or the zone
  of the device change it.

## For a screen reader

- The table has the title of the panel as its name, column headings, and the title of the work as the heading of its
  row. The list of blocks has the same name; a block has the word "Agent" before the name, and the stages are terms with
  their values.
- A cell reads as its state, its time or reason, and "(author)". The dash reads as "Not started". The marks are hidden,
  and so is the key, which only repeats the words.
- Nothing in Assignments takes the focus.

## Colours of the marks

The marks belong to this part alone and are no [levels](look.md#states): "Stopped" is what the author says about the
work, not that an agent waits for the person. They count nowhere among what waits, and the frame stays neutral.

| Mark | Light | Dark | Against the paper | Sign against the disc |
|------|-------|------|-------------------|-----------------------|
| Green, new name `--done` | `#2e8b57` | `#349a61` | 4.2, 3.5 | 4.2, 3.5 |
| Yellow, `--warn` with the edge `--warn-edge` and the sign `--warn-ink` | as today | as today | 4.4, 6.2 for the edge | 8.7, 10.2 |
| Red, `--stop` | as today | as today | 5.4, 5.1 | - |
| Grey, new name `--skip` | `#7f8f88` | `#7f8f88` | 3.3, 3.7 | 3.4, 3.4 |

The white of the two signs is the new name `--sign`. The yellow of the sample had no edge and 1.8 to 1 on the light
paper, its green 2.9 on the dark paper and its grey 3.0 on the light one. The edge, the green for the dark paper and
the grey are therefore a little different here.

## Words

| English | Japanese |
|---------|----------|
| Work, Agent, Unassigned | 作業、担当、担当なし |
| Done, In progress, Stopped, Left out, Not started | 完了、作業中、停止中、省略、これから |
| (author) | (申告) |
| Times: Japan Standard Time | 時刻: 日本標準時 |
| (author): a time given by the agent that wrote this panel, not recorded by the server | (申告): このパネルを書いたエージェントが伝えた時刻です。サーバーの記録ではありません |

## Measured

In Chrome 157 with the fonts of the page, both languages, 20 rows:

- At the limit of each number of stages, and in blocks from 259 to 379 pixels (a window of 360 with a scroll bar, up to
  480), nothing was wider than its place, and no state and no date or time broke. With 115 instead of 130 pixels for a
  stage "In progress" took two lines. A font that is much wider (DejaVu Sans) breaks it too, and so does text of twice
  the size, there also a date and a time. In both cases nothing in this part was too wide or cut.
- The longest reason takes 8 lines in the narrowest column. The highest row of a table, 512 pixels, had an ID of 256
  letters.
- Rows with ordinary values are 59 pixels high, 78 with "(author)" on a line of its own, and up to 98 in English.
- Twenty pieces of work with six stages are 1700 to 2100 pixels high as a table and 6300 to 7500 as blocks on a phone.
  At a desk the panel of the lead stands above the status line and the message field, so a large one moves those down.

## Checked

| Check | Expected | Negative control |
|-------|----------|------------------|
| The [shared example][example]; then each rule of [Check](#check) broken alone, each count and length at both edges and one outside, multi-byte text at the limit | The example is drawn with all its values. Every broken surface or title gives the whole text, and the panels beside it stay. A broken row makes the list unreadable, as today | Leave out one rule at a time: the case for that rule fails |
| `at`: 30 February, 29 February in and out of a leap year, 24:00, second 60, year 0000, an offset, fractions, a line break at the end | Only the real one is accepted | Compare only the form: 30 February passes |
| The examples and all tests of v1 | Unchanged. Assignments under the ID of v1 gives the text, and so does a v2 surface without it | - |
| An empty text, and one with a character that is not allowed, for a surface of v1, of v2 and of an unknown catalog that cannot be drawn; an empty text beside a surface that can | The notice for all three; the surface | Give the notice to v2 alone: the unknown catalog leaves an empty frame |
| An update with a higher `revision` and an older `reported_at` | It replaces the panel | Keep the newer `reported_at`: the update is lost |
| 1 to 6 stages at the limit and half a pixel below it; blocks at 259, 274 and 379; both languages | Table, then blocks. Nothing too wide, no state, date or time broken | 115 pixels for a stage and for its column: "In progress" breaks. For the limit alone: the table is wider than its place |
| Four stages at a desk at 1440, the page zoomed to 200 percent | Blocks, and the same as above | - |
| The text alone at twice the size, as a table and at 360 | States, dates and times may break. In this part nothing is cut or goes sideways, and blocks have two columns | - |
| The first frame, at a place just wide enough and one just too narrow | The right form in it | Leave out the reading before the first drawing: the first frame has blocks at both |
| A panel with a Table before Assignments, then after it, and one of v1, each replaced by the next while the Table is scrolled and has the focus | The same element, position and focus | Draw all parts in one list: the Table is made anew |
| The width over the limit and back, with the focus on a Table below | The focus stays on it, and no call of the client scrolls. At the same width nothing moves | - |
| Four stages at 1440: a desk, the paper of the others, the lobby, a closed matter; and a desk at 1280, 1024, 390 and 360 | Table at the first two and at 1280 and 1024, else blocks | Decide by the window: the table in the lobby is wider than its place |
| With the pictures loaded, and width, year, names and personas the same: the states of all assigned agents change every 0.5 seconds for 10 seconds, one of them goes offline | No change of an element, an attribute, a text, the address of a picture or a position in the panel | Draw the picture of the state of the agent: it changes. To show that the observer sees: a new name is a change |
| An agent that is renamed, at another desk, offline, deleted, never known, called `__proto__`; one that from the start only the directory has, with a name and a picture; null; a persona without a picture | [The agent](#the-agent) | Without the look into the directory the one that only stands there is an ID |
| The requests while these are drawn for the first time and each one succeeds | One for each different address of an `idle` picture that is not read yet. None for a persona without a picture, for the unknown, the deleted and null | - |
| Device in Tokyo, New York and UTC; second 59; a time of last year, and an open page over the turn of the year; both sources; only null cells. The first second of the year 1 in New York and the last of 9999 in Tokyo are accepted and drawn | [A stage](#a-stage). No line about the zone without a time, none about "(author)" without one | - |
| The zone of the device changes on an open page: nothing else arrives; a new panel, with and without another part before the table, another width and another language, each before and after the next look at the clock; to a region at the same distance from UTC; to one that the browser names `Etc/Unknown`. Then three looks in the same zone | The days, times, years and the name are never of two zones: before the look all of the old one or all of the new one, from the look on all of the new one. Without another zone nothing in the panel changes | Read only the name again, or only the times, or never look at the clock: the two do not fit. Tell zones by their distance: the name stays |
| A panel of 20 rows and six stages whose surface is larger than the 10,240 bytes that a written panel can have | It is drawn: that limit counts only for what an agent writes | Refuse such a surface: the text is shown |
| Times only in a later row, first of an author, then of the server, then none | Two lines below the key, one, none | Look only at the first row: there is no line |
| The accessibility tree of both forms | [For a screen reader](#for-a-screen-reader), each word once | Without the hidden word the dash has no name |
| Contrast from what is drawn, light and dark | At least 3 to 1 for each mark against the paper and each sign against its disc, 4.5 for the text | Without its edge the yellow fails |
| Titles, names, reasons and stages at their limits, without spaces, right to left, with stacked marks | Nothing leaves its place or the frame | - |
| The join, also after a lost connection, against a server that knows only v1, and the desk, the lobby and a closed matter with v1 panels before and after | Both names on the wire, the same pictures | Leave out each of the two names, and one part while declaring v2: a test fails for each |

The page is looked at in Chrome at the widths of [the design principles](../guides/design.md#before-a-change-of-the-page-lands).
Most checks use the shared example and a stand-in server. On 2026-12-31 a table was also written with the tool
`put_panel` of the wrapper for Claude Code, without a model, to a disposable server of kaoiro
[`36bfded8`](https://github.com/sakuraiyuta/kaoiro/commit/36bfded80ecb2c8e7874eb6aba047bea14461564) and drawn as
written: every state, both sources of a time, the largest input of 10,240 bytes, and all four parts in one panel. Of 35
unusual values the client drew each one that the server took.

[wire]: https://github.com/sakuraiyuta/kaoiro/blob/6de87d615e33890f71b6d8ffad9bc1cb7b60b84d/docs/reference/protocol/panels-v2.md
[example]: https://github.com/sakuraiyuta/kaoiro/blob/6de87d615e33890f71b6d8ffad9bc1cb7b60b84d/protocol/fixtures/panels-v2.json

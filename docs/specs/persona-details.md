---
title: Persona details
description: Reading what a persona is, from the start of an agent and from its conversation.
status: draft
last_updated: 2026-12-31
related_adrs: [5]
related_specs: [starting-agents, moving-around, look, phone-layout, connection]
---

# Persona details

An operator can read what a persona is before starting an agent with it and while talking to one
([issue 7](https://github.com/sakuraiyuta/kaoiro-client.web/issues/7)). The contents follow the dialog of the
bundled dashboard (`v2026.12.29.1`, `PersonaDetailDialog.svelte`), except that the operator asked on 2026-12-30 for a wider
dialog and a formatted personality ([issue 19](https://github.com/sakuraiyuta/kaoiro-client.web/issues/19)); the bundled
one shows its source. The server needs no change.

**Included:** one dialog, a button in the fields of a start, and the picture in a conversation as a button.
**Not included:** the picture inside the dialog, editing, a list of all personas, the instructions the server adds to
the personality, pictures on seats, tiles, cards or in the list of what waits, a switch to the source of the
personality, and any change to how other texts are shown.

## Who and where

Only an operator has the two controls, since the personality can hold private instructions and the server refuses it to
others. For a viewer the picture stays a picture. The dialog closes with the role and with the place it was opened from.

| Place | Control | There when |
|-------|---------|------------|
| [Start an agent](starting-agents.md#start-an-agent), also a row of a [copied team](copying-a-team.md), which has the same fields | A plain button "Details" beside the face above the choice of persona | A persona is chosen that the host lists. Disabled with the other fields while a start is sent |
| Conversation | The picture in the head | The persona of the agent is known, also when the agent is not connected |

When a copied row begins sending, its fields disappear and so does its dialog. Focus goes to the copy dialog heading if its opener is gone. The conversation dialog also requires the operator role.
If a reconnect briefly removes the launch fields, details opened from them close while the launch dialog and its draft stay.
Details opened from the conversation of an agent known only by name also close on reconnect.

- **The picture shows without a pointer that it can be pressed:** a round sign "i" at its lower right corner, 18 pixels,
  in the colours of a plain button. Hover changes the background; the focus has the usual ring.
- The target is the whole picture, at least 48 by 48 pixels on a narrow window, also with the initial instead of a
  picture. The head keeps its height, so the [measures](phone-layout.md#measure) hold.
- Both controls are named "Details of NAME" (NAME の詳細情報), with the name of the persona. The button shows
  "Details" (詳細情報). The sign is not read out.

## What is asked for

`GET /api/personas/:id` with the token runs only when the dialog opens,
when the dialog is given a different persona ID, or when the operator presses "Try again".
The request sets `cache: "no-store"` and a 10-second timeout at the call site.

- **The persona ID, never the sprite set.** The server looks up packs by ID. The dialog shows the image set that the
  pack names, also if the agent has another one.
- The ID is the one at the moment of opening. A later change of the choice or the agent does not change the dialog.
- An ID outside the server's form (`A-Z a-z 0-9 . _ -`, 1 to 256 characters), or `.` or `..`, is not sent. It counts as "no
  details". It could change the path, and the server lets no other origin read a path with a percent escape.
- One request at a time, with the 10 seconds of the login calls. Closing ends it, and a late answer changes nothing.
  It needs no live connection, only the login. A refused token ends the login as everywhere.

| Answer | The dialog says | Japanese |
|--------|-----------------|----------|
| None yet | "Loading…", as a status | 読み込み中… |
| 200 with the asked ID, text for every field that is always there, and a list of texts for `states` | The table and the personality below | |
| 404, or an ID that is not sent: the built-in persona without a pack, or a pack that was removed | "The server has no details of this persona." No retry | このペルソナの詳細情報はサーバーにありません。 |
| Any other status, no answer, or another form | "The details could not be read." as an alert, with "Try again". The alert goes while it reads again, so that a second failure is announced too | 詳細情報を読み込めませんでした。 / 再試行 |

## Contents

The title is the name of the persona: the one the page has, then the one of the pack. Rows in this order:

| Field | English | Japanese | Value |
|-------|---------|----------|-------|
| `description`, `author` | Description, Author | 説明, 作者 | If there |
| `homepage` | Website | Web サイト | If there. See below |
| `version` | Version | バージョン | As it is |
| `license` | License | ライセンス | As it is |
| `id` | Persona ID | ペルソナ ID | As it is |
| `sprite_set` | Image set | 画像セット | As it is |
| `min_kaoiro_version` | Needs kaoiro | 必要な kaoiro | "0.1.0 or later", "0.1.0 以降" |
| `states` | Images for | 画像のある状態 | The words of the client for states, else the raw ID |
| `personality` | Personality (personality.md) | 性格 (personality.md) | Below the table, under a heading |

- **Every value in the table is plain text:** no HTML and no Markdown. Line breaks and spaces stay, long words wrap, and
  each value is isolated in direction. An optional field that is not text is left out.
- The website is a link, in a new page without opener or referrer, only if it is printable ASCII, a web link by the
  [rules for links](connection.md#links-in-agent-text), using the same link check. Its text
  is the address itself. Anything else is plain text.

### Personality

The personality is shown as Markdown by the one reader the client has (`src/ui/markdown.ts`), with its
[rules for links](connection.md#links-in-agent-text). It stays untrusted: HTML is shown as it was written, an image is its
alternative text, and a text that is too long or nested too deep for the reader is plain text with its line breaks.
The whole text is isolated in direction.

Two things differ from other texts, because this one is a file that is often wrapped by hand:

- **A single line break inside a paragraph, a list item or a quotation does not break the line.** An empty line, two
  spaces or a backslash at the end of a line, a new list item and the lines of a code block do what they do in Markdown.
- **Between two Japanese or Chinese characters the line break leaves nothing**, also at the edge of emphasis or a link.
  Everywhere else it is a space: next to Latin letters, digits, ASCII signs, code and Korean. The characters are those that
  Unicode uses with Han, Hiragana or Katakana (this includes 、。「」・ー), the full-width forms U+FF01 to U+FF60, and
  U+2014, U+2015 and U+2026. A space that is written before the break stays.
- **Code is never joined to its neighbours**, also if it holds Japanese text: the break before or after it is a space.
  So is the break after a link that is followed by where it leads, since that stands between the two characters.

**Headings** belong below "Personality", which is a heading of level 3. Levels 1 and 2 of the text become 4, level 3
becomes 5, and all others 6. They look alike, as in every Markdown of the client. "Personality" has a thin line below
it, so that it is not taken for one of them. A heading has the distance of other blocks
to the text above and below it, not the larger one of the browser.

### Width

This dialog is a [wide window](look.md#windows-over-the-page), from the moment it opens. At 1056 pixels a line holds
about 63 Japanese characters. A wide table or code block scrolls in itself; the dialog never scrolls sideways.

Keep the two columns of field names and values. Up to 640 pixels they are one to two; above 640 pixels the column of
names is as wide as its longest name, at most a third ([look](look.md#inside-a-wide-window)). At normal text size
and widths of 360 px or more, keep each word that fits on one line
intact, using a little of the gap between columns if needed. Preserve
the existing line breaks at 360 and 390 px. At twice the text size,
let long words in field names and the personality heading break as needed
so each value remains readable beside its name. Keep the order of the columns and leave the text size unchanged.

## Focus and closing

The dialog lies on top of the one it was opened from. It starts at its title, and "Close" stands beside the title, so that a
long personality hides neither. Close, Escape and a click outside close only this dialog. The focus goes back to
the control, which takes it before opening because some browsers do not focus a pressed button. If the control is gone,
the [usual rule](moving-around.md#where-the-focus-goes) applies. The draft of the start and the unsent message stay.

## Decisions

| Question | Decision | Why |
|----------|----------|-----|
| Raw field names | Words in both languages | A reader knows "License", not `min_kaoiro_version`. The raw names add nothing |
| Picture in the dialog | No | Both places show it already, and an agent can have another image set than the pack |
| Size and sign | 48 pixels and an "i" | A finger needs 40, and a phone has no hover |
| Width | That of a [wide window](look.md#windows-over-the-page) | The operator asked on 2026-12-31 for windows with less wrapping, at the price of long lines |
| Line breaks | Joined here only | In a conversation somebody meant the break. In the bundled packs 71 of 74 such breaks are wrapped lines. The other three stand before an example, which now follows in the same line |
| Joining Japanese lines | By the client | Chrome 157 shows a space of 4 pixels at such a place, inside words too |
| Levels of headings | At least 4 | A reader who moves by headings would otherwise find those of the text beside the title of the dialog |
| Which persona | By ID; 404 has its own words | "Not there" and "not read" differ, and only the second is worth a retry |

## Implementation

Both controls open the same dialog outside the launch forms. It uses
`Dialog` with `focusTitle`, `closeAtHeading` and `wide`, the switch for 720 pixels up to 640. Removing the control ends
the read.

`Markdown.svelte` and `renderMarkdown` get one switch for a wrapped file. Without it their result is the same as before,
character by character. The levels of headings are set before the result is sanitised. Joining happens on the text nodes of
the sanitised result: both characters have to be outside `pre` and `code`, with none of these between them. It only removes a
line break and the spaces after it, so it can make no element or attribute. Its work grows linearly with the text.

With it: a row in the table of [moving around](moving-around.md#closing-by-a-click-outside), in [features](../features.md) and at the
persona field of [starting agents](starting-agents.md#start-an-agent).

## Checked

| With | What | Must fail if |
|------|------|--------------|
| Chrome at normal text size with a description, both languages, 360 px and up | Keep words intact where they fit today. Keep line breaks at 360 and 390 px, including “Description” on one line at 360 px and “Needs kaoiro” on two at 390 px | Break the last letter of “Description” onto a second line or join the two words of “Needs kaoiro” on one line |
| Chrome at 360 and 390 px, both languages, from a start and a conversation | Double the text size. Check Description, License, Persona ID, the required version and the personality heading | A name crosses into its value, the heading widens the grid or the dialog scrolls sideways |
| Tests | Operator and viewer in both places; no persona chosen; unknown persona; not connected; role lost while open | A viewer gets a control |
| Tests | Image set other than the ID; `..`, `a/b` and an empty ID; 200, 404, 403, 503, timeout, broken form, another ID; two failures in a row; close and open before the first answer | The image set is asked for, the ID is not checked, 404 is a failure, the alert stays while reading, or a late answer is shown |
| Tests | HTML, Markdown and a script in every field of the table; website with `javascript:`, no host, the server, this client | Anything but text or an allowed link is drawn |
| Tests | Personality with a heading, nested list, emphasis, code, quotation and table; with HTML, a script, an image, and links to `javascript:`, the server, this client and elsewhere; 100,001 characters; 33 quotations in each other | Marks of Markdown are left, an element of the pack or a forbidden link is drawn, or the text beyond a limit is not plain |
| Tests | Breaks: Japanese to Japanese, to Latin, to code, before and after code that holds Japanese text, at the edge of `**`, before, in and after a link with and without its destination shown, in a list item and a quotation; `a` to `b`; Korean; a character outside the BMP; one space, two spaces, a backslash, an empty line, a code block | A break is left in a sentence, a space is inside Japanese text, code is joined to its neighbour, English words run together, or a meant break is lost |
| Tests | One text with line breaks, spaces, all levels of headings, code and a link, without the switch: equal to a fixed string taken from the client at `1be7db0` | Another text of the client changes, also if both ways change together |
| Tests | Each level from 1 to 6, also underlined headings and one in a list and in a quotation | One of them is not 4, 4, 5, 6, 6, 6 in this order |
| Tests | Draft, choice of persona and unsent message before and after; Escape closes one dialog; focus back on each control | The lower dialog closes or its draft changes |
| Chrome, stand-in server, an agent that changes its state every 0.5 seconds | 1440, 1280, 390 and 360 pixels, light and dark, both languages, with a `personality.md` of a bundled pack and with one that has a long code line and a wide table: the size of a [wide window](look.md#windows-over-the-page); no gap between joined characters; distance of headings; selected text stays and the place of reading holds [as far as look says](look.md#while-a-window-is-open) | The dialog scrolls sideways or the content is drawn again |
| Chrome, stand-in server | 360 pixels and wide, light and dark, both languages: size of the target, height of the head, sign on a picture and on an initial, 5,000 characters of personality, no sideways scroll | |
| Real kaoiro at `v2026.12.29.1` | From the origin of the client: 200 and 404 are readable with the token; a viewer gets 403 | |

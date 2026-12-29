---
title: Persona details
description: Reading what a persona is, from the start of an agent and from its conversation.
status: draft
last_updated: 2026-12-30
related_adrs: [5]
related_specs: [starting-agents, moving-around, look, phone-layout, connection]
---

# Persona details

An operator can read what a persona is before starting an agent with it and while talking to one
([issue 7](https://github.com/sakuraiyuta/kaoiro-client-ng/issues/7)). The contents follow the dialog of the
bundled dashboard (`v2026.12.29.1`, `PersonaDetailDialog.svelte`). The server needs no change.

**Included:** one dialog, a button in the fields of a start, and the picture in a conversation as a button.
**Not included:** the picture inside the dialog, editing, a list of all personas, the instructions the server adds to
the personality, and pictures on seats, tiles, cards or in the list of what waits.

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

- **Everything is text**, the personality too: no HTML and no Markdown. Line breaks and spaces stay, long words wrap, and
  each value is isolated in direction. An optional field that is not text is left out.
- The website is a link, in a new page without opener or referrer, only if it is printable ASCII, a web link by the
  [rules for links](connection.md#links-in-agent-text), using the same link check. Its text
  is the address itself. Anything else is plain text.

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
| Which persona | By ID; 404 has its own words | "Not there" and "not read" differ, and only the second is worth a retry |

## Implementation

Both controls open the same dialog outside the launch forms. It uses
`Dialog` with `focusTitle` and `closeAtHeading`. Removing the control ends the read.

With it: a row in the table of [moving around](moving-around.md#closing-by-a-click-outside), in [features](../features.md) and at the
persona field of [starting agents](starting-agents.md#start-an-agent).

## Checked

| With | What | Must fail if |
|------|------|--------------|
| Tests | Operator and viewer in both places; no persona chosen; unknown persona; not connected; role lost while open | A viewer gets a control |
| Tests | Image set other than the ID; `..`, `a/b` and an empty ID; 200, 404, 403, 503, timeout, broken form, another ID; two failures in a row; close and open before the first answer | The image set is asked for, the ID is not checked, 404 is a failure, the alert stays while reading, or a late answer is shown |
| Tests | HTML, Markdown and a script in every field; website with `javascript:`, no host, the server, this client | Anything but text or an allowed link is drawn |
| Tests | Draft, choice of persona and unsent message before and after; Escape closes one dialog; focus back on each control | The lower dialog closes or its draft changes |
| Chrome, stand-in server | 360 pixels and wide, light and dark, both languages: size of the target, height of the head, sign on a picture and on an initial, 5,000 characters of personality, no sideways scroll | |
| Real kaoiro at `v2026.12.29.1` | From the origin of the client: 200 and 404 are readable with the token; a viewer gets 403 | |

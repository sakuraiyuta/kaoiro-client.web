---
title: Diagrams in a conversation
description: How a Mermaid block in a conversation becomes a picture under the present policy, and what is shown when it does not.
status: accepted
last_updated: 2027-01-01
related_specs: [connection, moving-around, server-bundle, look]
---

# Diagrams in a conversation

**Purpose.** An operator can look at a diagram that an agent wrote in Mermaid, and does not have to read its source.

The text is that of an agent and not trusted. The policy of the page stays as it is, with `script-src 'self'`,
`style-src 'self'` and `img-src 'self' blob:`.

**Included:** the blocks [below](#which-blocks) in the messages of a conversation with an agent, also in those between
agents there. These are the places of the dashboard.
**Not included:** diagrams in goals, questions, reports, panels and status lines; links and clicks in a diagram; zoom;
saving it as a file; formulas in a label, which Mermaid 13 shows as they were written; other languages for diagrams.

## What it promises about safety

1. **The SVG never becomes part of the page.** The page uses it only as the picture of an `img` element, from a `blob:`
   address. In such a picture a browser runs no script and loads nothing from elsewhere.
2. **The drawing has no script in it.** A person can open a picture in another tab, where it is a document with the origin
   of this client. When the page opens it with `window.open`, it has the policy of the page, which refuses scripts. When the
   browser opens the address by itself, the policy can be missing ([measured](#measured)). What holds then is that Mermaid
   writes no script, and that a drawing with an `image`, `script` or `foreignObject` element is not used at all.
3. **What draws it gets no login.** Mermaid runs in a web worker that is given the text and "light" or "dark", and nothing
   else.

The worker **can** reach what the policy allows, which is the kaoiro server. Mermaid is used at its strict level, without
packages of icons or fonts from elsewhere, and in one exact version, which has no HTML in labels. What it asked for with 34
texts is [measured](#measured); nothing is promised for others.

## Which blocks

The reader of Markdown decides by its tokens, and tells the message where such a block is. It allows no attribute that it
did not allow before. As in the dashboard, the first word after the fence counts, as it is written:

| Written | Drawn |
|---------|-------|
| ` ```mermaid `, also in a list or a quotation, also with more words after it | Yes |
| ` ```Mermaid `, ` ```mermaid-js `, no language, code without a fence | No |
| ` ```mermaid ` without its end, as in a message that was cut | Tried with what is there |
| The 21st in one message, and those after it | No |
| A message that is shown as plain text, since it is [too long or too deep](connection.md#links-in-agent-text) | No |

## How it is drawn

The code is shown at once, as today, and **stays until the picture can be seen**. Then, one block at a time:

1. A text of more than 20,000 characters (the `length` of JavaScript) stays code. Nothing is loaded for it.
2. A new worker is started. It loads the core of Mermaid and the kind of diagram that is there, makes the SVG, and gives it
   back with the width and height of the drawing. The `img` has these, also if the text asks for the full width.
3. Width and height have to be finite numbers above 0 and at most 4,000 pixels each. The SVG must have no element `image`,
   `script` or `foreignObject`: 36 bytes of an image inside it can take more than a gigabyte of memory. Otherwise it stays
   code.
4. The page loads the picture, once for all blocks that wait with the same text and colours. Only when the browser has
   read it does it take the place of the code, in all of them at once.

All of this, with the loading, has **10 seconds** from the start of the worker. The worker ends in each case: with its
answer, a failure, the end of the time, or when the block is not wanted any more. Then the next one begins.

20,000 characters, 4,000 pixels, 20 in a message and 10 seconds are where the client gives up. They are not a measure of what is safe or of
what a device can do.

The block that was asked for last is the next, so the lowest one is the first in a conversation that is opened. One that
is being drawn is finished before.

**Nothing of Mermaid is loaded** until a conversation shows such a block.

## What is kept, and when it goes

The open conversation keeps the last 50 results, the address of a picture or a failure, by text and by light or dark.
While a result is among them, a block that comes back into view has its picture at once, and a failure is not tried
again. Later it is drawn or tried again. Nothing is kept outside of the conversation.

- **All of it goes** when the conversation is closed, when the login or the role ends, and when the history of the agent
  is cleared. A worker that runs is ended, and what waits is dropped.
- A block that goes out of the conversation is not drawn any more, unless another one with the same text waits.
- An answer for something that is not wanted any more changes nothing.
- Blocks that were given the same drawing share its address. A block keeps it also while it shows the text. It is given
  back when no block has it and it is not among the last 50 any more, which also is so when all of it goes. If the
  picture cannot be read or the time is over, it is given back at once.
- Once a drawing is not among the last 50 any more, a new block with the same text is drawn again. It can then have
  another address than a block that is still there.

While the connection is lost the conversation stays, and so do its pictures.

## What is shown

- The picture has its natural size. One that is wider than the conversation scrolls sideways in itself, as code does.
- Below it "Show the text" changes to the code and back. The picture is called "Diagram" for a screen reader, which finds
  the content in that text.
- Light and dark follow the system. After a change it is drawn anew. The old picture, or the line below the code, stays
  until the new one is there. A picture gives way to the code if that fails.

| Case | Below the code |
|------|-------|
| Being drawn, or waiting for its turn | Nothing |
| Too many characters, or too wide or high | That it is too large |
| Mermaid refuses the text, a part cannot be loaded, the worker fails, no usable size, an element `image`, `script` or `foreignObject` in the SVG, the picture cannot be read, or the time is over | That it could not be drawn |

The reason that Mermaid gives is not shown: it is in the words of a parser.

A text can ask for lines that move. As long as such a picture is there, it uses the processor all the time.

**What is read stays in place.** There is one rule for every change between code and picture, also by the button:

- While the [end is followed](moving-around.md#where-a-conversation-opens), the end stays in view. If the person stopped
  that, it stays stopped.
- Otherwise, if what changes is **wholly above** the upper edge of the view, the conversation moves by the difference of
  the heights, once.
- Otherwise nothing is moved, also if it lies across the edge.

## The dependency

`mermaid` at the exact version `13.0.0`, MIT. It is the first line that works without a page, and so in a worker. It was
published on 2026-12-16 and is young. A new version is taken only after the measurements below were repeated.

| | Found |
|---|-------|
| Added to a build | 200 files, 2,582,728 bytes, 965,612 compressed one by one. 4,295 of these bytes are in the script of the page |
| Loaded for a flowchart and a sequence diagram together | 39 files, 554 kB, 208 kB compressed |
| Packages of other projects that it needs at run time | None |
| Work of others inside its own packages | Some, such as d3-sankey (BSD). Its files `THIRD_PARTY_NOTICES` name it |

Two things in the build are there for it:

- The worker is built as modules (`worker.format: "es"`). Otherwise it is one file of 2.6 MB that is loaded whole.
- The modules of a worker are not in the output of the page. `package-bundle.mjs` collects the notices from the worker
  too, and takes files named `THIRD_PARTY_NOTICES`.

## Other ways

| Way | Result |
|-----|--------|
| Mermaid 11 as in the dashboard, its SVG in the page | Refused styles: 1,356 reports of the policy for 14 diagrams, some placed differently. It needs `style-src 'unsafe-inline'` |
| Mermaid 11, its SVG as an image | It measures its text in the page, where its styles are refused: 5 of 11 pictures had other positions. A diagram that takes long stops the page |
| Mermaid 13 in the page, without a worker | Right, but nothing can end a text that takes long |
| A smaller library | Other languages or a part of Mermaid. Agents write Mermaid |
| Draw it on the server | A new service for text that is not trusted |
| Do not build it | The code can be read, and the function is lost with the dashboard |

## Words

| Use | English | Japanese |
|-----|---------|----------|
| Name of the picture | Diagram | 図 |
| To the code | Show the text | 元の文を表示 |
| To the picture | Show the diagram | 図を表示 |
| Failed | This diagram could not be drawn. | 図を表示できませんでした。 |
| Too large | This diagram is too large to draw. | 図が大きすぎるため、元の文を表示しています。 |

## Differences from the bundled dashboard

| | Dashboard | Here | Why |
|---|---|---|---|
| In the page | SVG elements | An image | Its policy allows styles in the page, this one does not |
| Width | Shrinks to the conversation | Natural size, scrolls | The text of a wide diagram cannot be read at 360 pixels |
| Colours | Always dark | As the system | The page has both |
| Failure | The code alone | The code and a line | Otherwise nobody knows whether it is still coming |
| Long drawing | Stops the page | Ended after 10 seconds | - |

## Measured

Both builds of this client with Mermaid 13.0.0, in Chrome 157 and Firefox 159, with a stand-in for the kaoiro server. Each
was served in its way, with its policy and headers and without `worker-src`: at the root of an origin of its own, and below
`/web/` of the server. All traffic of each browser went through one proxy that wrote down every request, and the requests
were sorted only afterwards. The browsers reported to it what the policy refused, in the page and in the workers. One
conversation had 34 texts of 22 kinds, 6 of them with foreign addresses, a script, foreign icons or another layout. The
result was the same in all four cases:

| Looked at | Found |
|-----------|-------|
| Requests | 908 for 110 files of the build, all answered. 6 or 7 of the client for its login and its state. None for the foreign host. The rest were the browser's own |
| Refused by the policy | Nothing, in the page and in the workers |
| Pictures | 30. Mermaid refused two texts, one had an image inside, and one was too high |
| Elements of an SVG in the conversation | 0 |
| A picture with a script, opened by the page in another tab | The script did not run, and nothing was requested. The same for the picture of a hostile text |
| A picture with a script, its address opened by the browser and not by the page | **The script ran**, with the origin of this client, in both browsers |

| Control, in the same record | Found |
|---------|-------|
| A foreign picture in a page without a policy | In the record |
| The same picture with a script, opened from a page without a policy | The script ran, and both of its requests are in the record |
| A foreign request by the page, and one by a worker | Refused, and each reported |
| A text run as a script by a worker | Refused, and reported |
| A request of a worker to the kaoiro server | Answered: a worker can do that |

The place of what is read was looked at in both browsers too: with the end followed, wholly above, far above, across the
edge by 10 pixels, in view and below, with another width at the same time, and for the button.

What a hostile text can cost was measured in Chrome, with the build for an origin of its own:

| Text | Found |
|------|-------|
| 3,000 times the same block in one message | 20 pictures after 2.5 s. The page stopped for at most 0.29 s |
| 50 messages with 20 times the same block | 1,000 pictures after 2.6 s. The page stopped for at most 0.27 s. 329 MB for the whole browser |
| 50 messages with 20 blocks, each of them different | 541 pictures in 50 s, when the measurement ended. The page stopped for at most 0.27 s. 524 MB |
| 30 messages with 5 `xychart-beta` diagrams of about 18,000 characters, each of them different | All 150 pictures. The page stopped for at most 0.36 s at a time. 3,426 MB |
| For comparison, 3,000 blocks of other code | The page stopped for 0.27 s. 299 MB |
| A `venn-beta` diagram of 300 characters, and one of 1,000 | 0.2 s. The longer one was ended after 10 seconds, and the next diagram was drawn |
| A flowchart with an image of 36 bytes that says it has 16,383 by 16,383 pixels | Not used. Before such drawings were refused, it took 1.7 GB |

One address for each `img` instead of a shared one stopped the page for 4.6 seconds in the second case, and took twice the
memory: Chrome makes a document for each address.

With a trial page in Chrome: 74 to 201 ms for each diagram, and the page was held for at most 19 ms; a worker that never answers
was ended and the next diagram drawn; 300 nodes took 377 ms; 50 nodes in a chain are 4,556 pixels high. Japanese labels
were inside their boxes.

**Not measured:** https, Safari, a phone, a slow network, the browser's own menu for opening a picture,
and an address in a colour that Mermaid accepts. What happens after an SVG with a wrong size or one that cannot be read was
not tried either.

## Checked

| Case | Negative control: this has to make a test fail |
|------|------------------------------------------------|
| Each line of the table of blocks, the 20th and the 21st in a message. A class written in the text. No such block: no worker and nothing loaded | Take every block; allow the attribute; take 21 |
| 19,999, 20,000 and 20,001 characters. Width and height apart: 3,999, 4,000, 4,001, 0, none, no number | Look at one side only |
| Each of the three elements in the SVG, and their names as words in a label | Leave out the check; look for the words |
| The order: several asked for together, and more while one is drawn | Begin with the first |
| Each case of the table of what is shown, also a worker that cannot be made, and the next diagram after it. The code is there until the picture was read | Change when the worker answers |
| 10 seconds over while it loads, draws and reads the picture | Stop the clock at the answer |
| Close the conversation, end the login, lose the role, clear the history, each while one is drawn and one waits; then the same text anew | Keep one of: the results, the failures, the worker |
| A late answer. The same text twice, one of them goes. The 51st result while the first is shown, and a failure that comes back after 50 others. A picture that could not be read is not read again. Light to dark and back, and to dark with a failure | Take the answer; give back an address that is in use |
| Every address is given back once: shown but not among the last 50, among them but not shown, while it is read, and when all goes | Leave out giving back; give back with the first block that goes |
| The place: wholly above, across the edge by 10 pixels, in view, below; one text in many places; the end followed, and following stopped at the end; the button; another width at the same time | Move also across the edge; move twice |
| In the browser: 3,000 of one block in a message, and 1,000 in 50 messages, beside the same number of other code | An address for each `img` |
| Both builds in Chrome and Firefox, by the record of all requests as above, with its controls. No element of an SVG in the page | Put the SVG in the page |
| The archive of the bundle has the licence of each package of the worker and the text about d3-sankey | Collect from the page only; leave out `THIRD_PARTY_NOTICES` only |
| In the browser: each kind at 360 and 1440 pixels, light and dark; both languages; keyboard alone to the button and to a picture that scrolls | - |

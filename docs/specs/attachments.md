---
title: Attachments
description: Sending images and files to an agent from the input of its conversation, and what happens when that fails.
status: draft
last_updated: 2026-12-27
related_adrs: [2, 7]
related_specs: [connection, first-release]
---

# Attachments

The operator sends photos, screenshots and other files to an agent from the input of its
conversation. The contracts are the kaoiro
[attachment wire](https://github.com/sakuraiyuta/kaoiro/blob/2515afa66d732bf8b0a5ae73b9e764fe995fdf14/docs/reference/protocol/attachments.md)
and [rendering by engine](https://github.com/sakuraiyuta/kaoiro/blob/2515afa66d732bf8b0a5ae73b9e764fe995fdf14/docs/reference/engines/attachment-rendering.md),
at the [protocol revision](connection.md#protocol-revision).

## Built and not built

Built: choosing, pasting and dropping files; a list with a remove button; sending them
with or without text; progress and cancelling; getting the files back when the agent's
computer did not take them.

Not built: a list of earlier attachments, files that an agent sends, editing or resizing
an image, taking a photo inside the page (the chooser of a phone offers the camera),
keeping files after the page is closed, and using an upload a second time.

No byte of a file leaves the device before "Send".

## What an agent takes

Only an agent that says it takes files is offered them (`ext.session_capabilities`):

| The agent says | The client takes |
|----------------|------------------|
| `supports_attachments: true`, no `attachment_types` | Images, text, PDF, Office |
| `attachment_types` | Only `image` and `text` as listed |
| `supports_attachments: false`, or an empty list | Nothing. "Attach" is off and says so |
| Nothing | Nothing. "Attach" is off and says that the agent has not said yet |

The last row matters: the Antigravity adapter of this revision passes on only the text of
an operator's instruction and drops its files without a word (read from its source, not
run).

- Images: PNG, JPEG, WebP, GIF. The chooser asks for these types, not for every image.
- Text: `text/*`, JSON, XML, YAML, JavaScript, TypeScript and SQL. A file that ends in
  `.md .txt .log .csv .json .yaml .yml .toml .ts .tsx .js .py .ex .exs .clj .rs .go .sh`
  and whose type the browser does not name, or names as one that is not taken, is sent as
  `text/plain`.
- PDF. Office: docx, xlsx, pptx.

At most 10 files in a message and 128 MiB for a file. These are limits of the agent's
computer, which decides in the end; some engines also refuse files that are too large
together.

## Choosing

- "Attach" opens the chooser of the system. Pasting into the text field and dropping onto
  the input add files too. If the clipboard holds files, they are added and no text is
  pasted, as in the bundled dashboard. While an input is open, a file dropped elsewhere on
  the page does nothing; the browser would open it and leave the page.
- A file that is not taken is not added, and a line names it and says why. So are the
  files beyond 10.
- The list shows name, size and, for an image, a small picture. It belongs to the agent
  like the text of a draft: it survives a lost connection and a change of the agent, and
  ends with the page or the login.
- "Send" is off while the list holds a file that the agent does not take now.

## Sending

For each file `attach_open`, then its pieces of 64 KiB as binary frames, then
`attach_close`; the server answers the first and the last with `ok`. After all files
`instruction` with the text and `attachment_ids`. Ids are new at every send.

- Until `instruction` is sent no message was sent. A failure before that is "refused":
  "Not sent".
- While files are sent, a line shows which file of how many and how much was handed to
  the network, with "Cancel". The list and "Send" are off; the text field stays usable.
  The text and the files are those at the time of "Send".
- The client reads a file piece by piece and sends no further piece while more than
  256 KiB wait in the socket. Events still arrive, and other requests, the heartbeat
  included, wait behind at most one such queue.
- The server routes the pieces by socket, so an upload is never continued on another
  connection.
- The agent's computer drops an upload five minutes after it began. The client gives up
  4½ minutes after the first `attach_open`.

After `ok` for `instruction` the text leaves the draft, the files leave the list, and the
line says "Passed on with N files". `ok` means relayed, not taken.

## When the agent's computer does not take them

It says so later: `attach_rejected` for one file, `instruction_rejected` for the message.
The client looks for the ids of its own last message; the reason of a file wins over the
reason of the message.

- Before `instruction` is sent: the sending stops. "Not sent", with the reason.
- After it: the line under the input says that the message was not taken and why, with
  "Put back". That puts the files into the list again, and the text into an empty field.
  The files are held for this until the next message to the agent is sent.

Some engines write the words into the conversation before they look at the files, so the
words can show there although the message was not taken. The line about the refusal,
which follows, gives the reason in words. A message of files without text is shown as
"Files without text".

A rejection is a state envelope that says nothing about the agent, so the client keeps
the `ext` of the envelope it replaces ([connection](connection.md#state)). Without that,
"Attach" would go off until the next turn.

| Reason | Words |
|--------|-------|
| `size_over` | A file is too large, or did not arrive whole |
| `mime_denied` | The agent does not take this kind of file |
| `count_over` | Too many files, or earlier uploads are still held; they are dropped after five minutes |
| `timeout` | The agent's computer did not have all the files |
| `interrupted` | Stopped before the message was taken |
| `unfittable_image`, `unfittable_pdf` | A file could not be made small enough |
| `text_too_large` | A text file is too large |
| `total_request_over` | The files are too large together. Send fewer at a time |
| `sdk_error` | The agent's computer could not read a file |

## Failures

Nothing is ever sent again by itself. "Kept" means the text and the list.

| What happens | What the person sees | Kept | Send again |
|--------------|----------------------|------|------------|
| The connection is lost or replaced during the upload, also on return to a page hidden for a minute | Not sent: the connection was lost | Yes | Yes, from the start |
| The same after `instruction` was sent, or no answer to it | No answer, it may have arrived | Yes | By the person, after a look at the conversation |
| The agent disconnects during the upload | Not sent: the agent is not connected, shown when the input is back | Yes | Yes |
| A session reset of the agent starts during the upload | Not sent: the session is being reset | Yes | After the reset |
| Somebody presses "Stop" during the upload | Not sent: stopped | Yes | Yes |
| "Cancel" | Cancelled, nothing was sent | Yes | Yes |
| `attach_open`, `attach_close` or `instruction` is refused | Not sent, with the reason | Yes | When the cause is gone |
| No answer to `attach_open` or `attach_close` | Not sent: the server did not answer during the upload | Yes | Yes |
| A file cannot be read (changed or removed on the device) | Not sent, with its name | Yes | After choosing it again |
| Not done after 4½ minutes | Not sent: too slow, send fewer or smaller files | Yes | Yes |
| Another agent is opened or the conversation closed | The sending goes on; its line is shown there | — | — |
| Logout, or the login ends | — | Nothing | No |
| The page is closed or reloaded during the upload | — | Nothing; no message was sent | No |

## Secrets

- Names and contents of files are held in memory only: never in the console, the storage
  of the browser, a URL or an error report. The `detail` of a rejection is not shown.
- The small pictures are `blob:` URLs, which the policy of the page allows, and are
  released when a file leaves the list and at logout.
- Files go as they are, with what they carry inside, for example the place where a photo
  was taken.

## Small screens and keyboard

- At 360 pixels each file is one row: name (wrapping), size, remove button. Nothing
  scrolls sideways. The reason why "Attach" is off is text, not only a tooltip.
- "Attach", the remove button of each file (named after it), "Cancel" and "Put back" are
  reached with Tab; drag and paste are extra ways. After a removal the focus goes to the
  next remove button, else to "Attach".
- Progress is announced when the next file begins, not at each percent.

## Scope

Classification L: new behaviour that the operator sees, files of the operator, a new part
of the protocol, concurrency and premises about other software. About 1,200 added lines,
500 of them tests.

Checks, each with a case that fails without the rule:

1. Frames and order with a fake transport. No `instruction` after any failure of the
   upload.
2. A socket whose queue stays full gets no further piece. In Chromium, against a stand-in
   server that stops reading, the queue stays under 320 KiB, events still appear, and the
   heartbeat is answered once the server reads again.
3. "Attach" for each row of [what an agent takes](#what-an-agent-takes).
4. Rejections of own and of other ids; `ext` stays after a rejection.
5. Choosing, pasting, dropping and removing with the keyboard, at desktop size and 360
   pixels.
6. Against a real kaoiro server with a stand-in agent computer: what arrives has the
   SHA-256 of the file.

## Not measured

- The client does not see the path from the server to the agent's computer. A slow one
  makes pieces wait in the server and can eat into the five minutes.
- Whether a phone converts its own photo format (HEIC) into one of the four image types
  when the chooser asks for them.
- Whether opening the camera makes a phone discard the page, which loses text and list.
- How fast an upload goes on in a page in the background, where timers are slowed.
- That the real server takes the frame: it follows the serializers of Phoenix 1.8.18
  (server) and 1.8.8 (client) as read, not as run. Check 6 closes this.

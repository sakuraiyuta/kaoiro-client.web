---
title: Attachments
description: Sending images and files to an agent from the input of its conversation, and what happens when that fails.
status: accepted
last_updated: 2026-12-29
related_adrs: [2, 7]
related_specs: [connection, first-release]
---

# Attachments

The operator sends photos, screenshots and other files to an agent from the input of its
conversation, and from the input for the lead [at a desk](#at-a-desk), while the agent
[may be connected](#while-the-agent-is-not-connected). This adds what the
[first release](first-release.md#not-in-the-first-release) left out. The contracts are the
kaoiro [attachment wire](https://github.com/sakuraiyuta/kaoiro/blob/2515afa66d732bf8b0a5ae73b9e764fe995fdf14/docs/reference/protocol/attachments.md)
and [rendering by engine](https://github.com/sakuraiyuta/kaoiro/blob/2515afa66d732bf8b0a5ae73b9e764fe995fdf14/docs/reference/engines/attachment-rendering.md),
at the [protocol revision](connection.md#protocol-revision).

## Built and not built

Built: choosing, pasting and dropping files; a list with a remove button; sending them
with or without text; progress and cancelling; getting the files back when the agent's
computer did not take them.

Not built: a list of earlier attachments, files that an agent sends, editing or resizing
an image, taking a photo inside the page (the chooser of a phone may offer the camera),
keeping files after the page is closed, and using an upload a second time.

No byte of a file leaves the device before "Send".

## What an agent takes

This section is the one rule for which files may be attached. The button, the chooser,
dropping, pasting, "Send", "Put back" and the check before dispatch all use it and add
nothing to it. Whether there is an input at all is
[another question](#while-the-agent-is-not-connected).

An agent says what it takes in `supports_attachments` and `attachment_types` of
`ext.session_capabilities`. A report of its state (a state change, a rejection, or a
request for a permission or an answer) that names them says it anew, also while the agent
has no session id yet; a transcript line does not. What was said holds until one of these:

- the latest state of the agent does not name them, unless it is a rejection, or a request
  for a permission or an answer, with a session id;
- the agent is seen in another session;
- a session reset of the agent completes;
- the agent is deleted, or the connection is a new one.

Then it is unknown until an envelope names them again. What has ended never comes back by
itself: not by a rejection or a request, not by a line, and not because the former session
is seen again. The client does not merge `ext` from earlier envelopes; what it holds is the
server's decision.

**Seen sessions.** The session an agent was last seen in is that of the last report of its
state, live transcript line or cleared history. A line without a session id says nothing.
When a session reset of the agent completes, no session is known until the next of these
names one, whatever was seen before and whichever session the reset names.

**Replays.** The lines of a history replay say nothing either. A replay begins with
`history_reset` and ends with the `history_replay_complete` of the same id, or, since it
cannot be finished then, when the agent is seen to disconnect or a session reset completes.
The client cannot always tell a replayed line, and promises nothing then: a page that joins
in the middle of a replay takes its lines as live, and after a replay that was cut off
without the agent being shown as disconnected, lines go on saying nothing (the reports of
the state still count).

| They say | The client offers |
|----------|-------------------|
| `true`, no `attachment_types` | Images, text, PDF, Office |
| `true` and `attachment_types` | Only the `image` and `text` it lists |
| `false`, or an empty list | Nothing: "this agent does not take files" |
| Unknown | Nothing: "the agent has not said yet" |

The next report that names what the agent takes ends "unknown"; a message without files
makes it report. Unknown is not "no": files that are in the list stay there, and files that
are dropped or pasted into the input then, or come back from a
[chooser](#choosing) that may still give them, are added, while "Send" waits.

These are the kinds this client can send. An agent may take fewer of them, for example
only PNG images; it then refuses, and the reason is shown. The client does not go by the
name of the engine. An agent that has not said yes may drop files without a word: the
Antigravity adapter passes on only the text of an instruction
([kaoiro issue 2049](https://github.com/sakuraiyuta/kaoiro/issues/2049)).

- Images: PNG, JPEG, WebP, GIF. The chooser asks for these types, not for every image.
- Text: `text/*`, JSON, XML, YAML, JavaScript, TypeScript and SQL. A file that ends in
  `.md .txt .log .csv .json .yaml .yml .toml .ts .tsx .js .py .ex .exs .clj .rs .go .sh`
  and whose type the browser does not name, or names as one that is not taken, is sent as
  `text/plain`.
- PDF. Office: docx, xlsx, pptx.

At most 10 files in a message, each of 1 byte to 128 MiB. The agent's computer decides in
the end; some engines also refuse files that are too large together.

## Choosing

- "Attach", at the left of the text field, opens the chooser of the system. Pasting into
  the field and dropping onto the input add files too. If the clipboard holds files, they
  are added and no text is pasted, as in the bundled dashboard. While an input is open, a
  file dropped elsewhere on the page does nothing; the browser would open it and leave the
  page. The same holds for a file dropped anywhere while
  [what is shown in place of an input](#while-the-agent-is-not-connected) is there.
- A file that is not taken is not added, and a line names it and says why: its kind, its
  size, empty, or more than 10.
- The list shows name, size and, for an image, a small picture. It belongs to the agent
  like the text of a draft: it survives a lost connection and a change of the agent, and
  ends with the page, the login, or [the deletion of the agent](#a-deleted-agent).
- The chooser of the system gives its files to the agent it was opened for, if, when they
  come back, the input it was opened from is still on the page and that agent
  [may be connected](#while-the-agent-is-not-connected). Otherwise the selection is lost
  and has to be made again. What is in the list already stays, unless the agent was
  [deleted](#a-deleted-agent).
- "Send" is off while the list holds a file that [the rule](#what-an-agent-takes) does not
  allow.

## Sending

A send with files has one record: the agent, new upload ids made before the first
`attach_open`, the text and the files. For each file come `attach_open`, its pieces of
64 KiB as binary frames, and `attach_close`; the server's `ok` to the first and the last
says only that it relayed them. Then comes `instruction` with the text and
`attachment_ids`. Handing `instruction` to the socket is the **dispatch**, and it is the
one boundary:

| | Before dispatch | After dispatch |
|-|-----------------|----------------|
| "Cancel" | Offered | Not offered. Nothing calls the message back, also not a reload or logout |
| Outcome | "Instruction not sent" and why. Pieces may have reached the agent's computer, which drops them later | As for any instruction: passed on, refused, or no answer ([connection](connection.md#requests)) |
| Time limit | 4½ minutes from the first `attach_open`, counted by the clock | No upload deadline; the wait for the answer is the one of every instruction |

A deletion that the client learns of ends a send without a word, before dispatch and after
it ([A deleted agent](#a-deleted-agent)).

Before dispatch:

- A line shows which file of how many, how much was handed to the network, and "Cancel".
  The list and "Send" are off; the text field stays usable. The text and the files are
  those at the time of "Send".
- A piece is handed to the socket only while `bufferedAmount` plus the whole encoded frame
  is at most 256 KiB. Only the client's small requests, the heartbeat among them, come on
  top. If the server stops reading, it either reads again before the heartbeat gives up,
  or the connection ends and no instruction is sent.
- A send ends at once, and says "Instruction not sent", when the client observes one of
  these, by whatever envelope shows it (also a rejection that is not about this send), also
  if the former state is back before the next answer: the connection is lost or
  replaced; a session reset of the agent starts; the agent is seen in another
  [session](#what-an-agent-takes) (in a report of its state, none counts as a value); the
  agent disconnects; or [the rule](#what-an-agent-takes) no longer allows one of the files,
  for example when the agent withdraws a kind.
- The time limit is checked by the clock each time the upload goes on after waiting, and
  right before the dispatch, not only by a timer, which a page that slept runs late.
- Right before dispatch the same conditions are checked once more. The server does not check
  them together with the relay, and the client promises nothing about a change that it has
  not observed.
- The server routes the pieces by socket, so an upload is never continued on another
  connection.
- "Cancel" is local. It stops reading and sending and does not interrupt the agent. The
  agent's computer drops an upload at its first sweep after five minutes (it sweeps once a
  minute), and counts it against its limit of uploads until then. The server keeps the
  route of an upload that is still open until the connection ends.
- "Stop" of the agent, pressed in this client, also ends a send that is not dispatched.

Every send again is made by the person, with new ids. A send ends when it ends before
dispatch, when the server refuses it, when the next send with files to the agent is
dispatched, or when the agent is deleted.

## The line about a send

Under the input, one line tells the latest news about an attempt to send a message to the
agent, with files or without. It need not be about the last attempt: a later send without
files does not end the wait for a refusal of an earlier one with files, so once the line
about the later one is gone, that refusal can show there.

One rule holds **while the line says anything but "passed on"**: the send is under way, was
refused, was not sent, was not taken, or got no answer.

- The line does not give way to the one about a lost link or a session reset.
- Where there is [no input](#while-the-agent-is-not-connected), it is read in the
  conversation.
- It counts as something the input holds, so a [desk](#at-a-desk) links to it.

"Passed on" gives way to those two lines, and is not kept in view for an agent without an
input.

## While the agent is not connected

The input, with its text field, "Attach" and "Send", is there only for an agent that may
be connected: the client has a state of it that is not `disconnected`, or it has no state
only because the list of the agents was cut off, and it still knows the persona. A lost
link to the server does not by itself take the input away. This is one judgement for each
agent id: it decides whether the input of that agent is there, and whether files that come
back from a [chooser](#choosing) are taken for it.

That the input is there does not mean that "Send" is on. While the list is cut off and the
agent has no state, a message without files is sent as always, and a refusal of the server
shows its reason. A message with files waits, since
[what the agent takes](#what-an-agent-takes) is unknown without a report of its state.

For any other agent, the conversation shows in that place what the input holds, to be read:
[the line](#the-line-about-a-send) unless it says "passed on", the list, and the
notes. A note can be closed; after that the focus goes to the "Close" of
the next note, and if there is none, to the button that closes the conversation. Nothing
else can be done with what is shown: there is no "Put back" and no remove button, and no
file is taken. The draft, the list and the notes stay, and are in the input again when it
returns.

## At a desk

The input for the lead of a desk is the same as that of a conversation, and is there while
the desk shows the lead connected. What it holds belongs to an agent, not to the desk:

- A chosen file stays with the agent it was chosen for, also if the lead changes: it does
  not appear in the input of the new lead and is not sent to that agent.
- If clearing the lead or moving it to another desk removes the input that opened the
  chooser, the selection is lost. If that same input stays after a change of lead, the
  chooser still gives its files to the agent it was opened for, even if that agent has
  moved to another desk, provided it may still be connected. See [Choosing](#choosing).
- A send goes once, to the agent it was made for, also if the lead changes meanwhile.

A desk shows nothing of what an input holds for a lead that it does not show connected;
that is shown in the conversation. While the client does not see the chosen lead connected
and its input holds something (a line other than "passed on", a file or a note), the desk
has one link to that conversation. This goes by the id of the chosen lead alone, also if the
desk does not show that agent. While [writing is paused](desk-lead.md#writing-at-a-desk),
only the original agent can have a link here, under the rules of that pause.

## A deleted agent

When the client learns that an agent was deleted, everything of the input for it ends: the
draft, the list, the line, the notes and the record of each send. A send that is not
dispatched stops, and no `instruction` follows. A dispatched one cannot be called back;
the client only stops showing what becomes of it. For this id nothing is added or sent
again in this login: not by a chooser, a drop or a paste, not by an answer that arrives
later, and not on a new connection.

The client learns of a deletion from `agent_deleted` or from the `ok` to its own request
([Changing agents](changing-agents.md#delete)). It is not told of one that happens while
its link is down: what the input held then stays until the login ends, to be read like that
of any agent that is not connected.

## What becomes of a dispatched message

On "passed on" the sent files that are still in the list leave it. The text leaves the
field only if words were sent and the field holds exactly what it held at "Send", blanks
included; this holds for a message without files too. The message carries the words without
the blanks around them; blanks alone are not sent and stay. `ok` means relayed, not taken.

The agent's computer says later that it did not take them: `attach_rejected` for a file,
`instruction_rejected` for the message. A rejection belongs to a send only if it comes from
that agent and names it: the `upload_id` is one of the send's, or `attachment_ids` are
exactly the send's. Any other (no ids, other ids, an ended send) is not counted as an
outcome of the send and changes nothing of the input: an `instruction_rejected` still shows
in the conversation, an `attach_rejected` is not shown. It is still a report of the
agent's state. If it ends what the agent takes, or shows another session, a send that is
not dispatched ends for that reason ([Sending](#sending)).

- A rejection that belongs to a send outweighs the `ok`, whether it comes before or after
  it, and the reason of a file wins over that of the message.
- Before dispatch it ends the send: "Instruction not sent".
- After dispatch the line says "Not taken" and why. What is still in the input stays there.
  What "passed on" had taken out of it, and nothing else, stays in a note with the reason,
  the text to copy, and "Put back", which adds the files to the list (those that fit and
  that [the rule](#what-an-agent-takes) allows) and puts the text into a field that holds
  nothing. It sends nothing. There is no note if the person had taken all of it out
  before. The note stays until everything is back, the person closes it, the login ends,
  [the agent is deleted](#a-deleted-agent), or a role or ability that the server had
  granted is taken away (the draft and the list stay).

Some engines write the words into the conversation before they look at the files, so the
words can show there although the message was not taken. The line about the refusal
follows and gives the reason in words. A message of files without text is shown as "Files
without text".

## Failures

Nothing is ever sent again by itself. Before dispatch the text and the list stay as they
are, except at logout, when the page goes, and when the agent is
[deleted](#a-deleted-agent).

[The line](#the-line-about-a-send) unless it says "passed on", the list and a note
stay, also when the agent disconnects or the link is lost; where there is no input, they are
[read in the conversation](#while-the-agent-is-not-connected). A deletion that the
client learns of ends them.

| Before dispatch | What the person sees | Send again |
|-----------------|----------------------|------------|
| "Cancel" or "Stop" here | Instruction not sent: cancelled or stopped | Yes |
| The connection is lost or replaced, also on return to a page hidden for a minute | Instruction not sent: the connection was lost | Yes |
| The agent disconnects, its session changes or is reset, or it no longer takes one of the files | Instruction not sent, saying which | When that is over |
| `attach_open` or `attach_close` is refused | Instruction not sent, with the reason | When the cause is gone |
| No answer to one of them | Instruction not sent: the server did not answer during the upload | Yes |
| A rejection of this send | Instruction not sent, with its reason | After the cause |
| A file cannot be read (changed or removed on the device) | Instruction not sent, with its name | After choosing it again |
| 4½ minutes are over | Instruction not sent: too slow, send fewer or smaller files | Yes |
| The agent is deleted | Nothing: [everything of it ends](#a-deleted-agent) | — |
| Logout, or the page is closed or reloaded | Draft and list are gone | — |

| After dispatch | What the person sees | Send again |
|----------------|----------------------|------------|
| The server refuses | Not sent, with the reason | Yes |
| No answer, or the connection is lost | No answer, it may have arrived | By the person, after a look at the conversation |
| A rejection of this send | Not taken, with the reason | By the person |
| The agent is deleted | Nothing more (the message may arrive or have arrived) | — |
| Logout, or the page is closed or reloaded | — (the message may still arrive) | — |

A send goes on while another conversation is open; its line is shown in its own.

Rejections of the agent's computer:

| Reason | Words |
|--------|-------|
| `size_over` | A file is too large, or did not arrive whole |
| `mime_denied` | The agent does not take this kind of file |
| `count_over` | Too many files, or earlier uploads are still held; they are dropped after some minutes |
| `timeout` | The agent's computer did not have all the files |
| `interrupted` | Stopped before the message was taken |
| `unfittable_image`, `unfittable_pdf` | A file could not be made small enough |
| `text_too_large` | A text file is too large (in the wire's list, not expected) |
| `total_request_over` | The files are too large together. Send fewer at a time |
| `sdk_error` | The agent's computer could not process the files |

Refusals of the server have their words for `unknown_upload` (the server no longer has
this upload), `agent_unavailable`, `unknown_agent`, `forbidden`, `payload_too_large`,
`invalid_payload` and `session_reset_pending`; any other code is named in the common
sentence.

## Secrets

- Names and contents of files are held in memory only: never in the console, the storage
  of the browser, a URL or an error report. The `detail` of a rejection is not shown.
- The small pictures are `blob:` URLs, which the policy of the page allows, and are
  released when a file leaves the list and at logout.
- Files go as they are, with what they carry inside, for example the place where a photo
  was taken.

## Small screens and keyboard

- At 360 pixels each file is one row: name (wrapping), size and, in the input, the remove
  button. Nothing scrolls sideways.
- Why "Attach" is off is text near the field and part of its description, so it is found
  without focus on a disabled button.
- "Attach", the remove button of each file (named after it), "Cancel", "Put back" and the
  "Close" of a note are reached with Tab; drag and paste are extra ways. After a removal
  the focus goes to the next remove button, else to "Attach". When "Cancel" or "Put back"
  goes away with the focus on it and the input stays, the focus goes to the text field.
- Progress is announced when the next file begins, not at each percent.

## Scope and checks

Classification L: new behaviour that the operator sees, files of the operator, a new part
of the protocol, concurrency and premises about other software. About 1,300 added lines,
600 of them tests.

Checks, each with a case that fails without the rule:

1. With a fake transport: each row of "Before dispatch" ends without an `instruction`,
   also a session replaced while the socket stays open, or first shown by a live line;
   lines of a history replay do not end it, and lines after a replay that cannot be
   completed do; the time limit also when the timer has not run; after dispatch,
   cancelling, the time limit, a "Stop" and a lost connection keep the outcome, also with
   the frame still queued; nothing is repeated.
2. A rejection of this send before and after the `ok`; no ids, other ids, a part or more
   of the ids, an ended send, also the sweep's refusal of the uploads of a send that the
   server refused: none counts for the send. An edit during the upload stays after the
   `ok`; an edit of blanks only, also of a message without files, and blanks that were not
   sent; "Put back" with a new draft, a field of blanks and a full list; files removed and
   text changed while the answer to `instruction` is out, so that the note holds only what
   was taken out; a role taken back.
3. [The rule](#what-an-agent-takes): each row of its table through the button, the
   chooser, drop, paste and the check before dispatch. A report without a session id
   allows files, and a rejection after it leaves them unknown; with a session id they stay
   through a rejection and a request, and not through a `state_change` without the fields,
   another session or a new connection; a report, a line or a cleared history of another
   session, and then one of the first, brings nothing back. During an upload: kinds
   narrowed while the flag stays true, a reset that starts and fails before the next
   answer, and a capability withdrawn and given back each end the send. The completion of
   a reset that arrives after the new session has said what it takes makes that unknown
   again: the files stay, "Send" waits, and an upload ends. A refusal of another upload
   during an upload, in the same session, without a session id and in another session:
   only the first lets it go on. What is chosen while it is unknown is kept. A card of a
   request shows only what the `ext` of the latest envelope holds.
4. A queue that stays full gets no further piece; the bound counts header and bytes; a
   short last piece; an empty file. In Chromium, against a stand-in server that stops
   reading while a file larger than the buffers of the operating system (32 MiB) is sent and
   nothing else is done: the queue stays within 256 KiB plus the heartbeats; if the server
   reads again before the heartbeat gives up the send completes, else no `instruction` is
   sent.
5. Choosing, pasting, dropping and removing with the keyboard, at desktop size and 360
   pixels.
6. Against a real kaoiro server with a stand-in agent computer, with the code of the
   client: what arrives has the SHA-256 of the file.
7. At a desk: a change of the lead before and during a send, and with the chooser open,
   also when the input goes away, and when the former lead disconnects after the change:
   nothing is added then. When the lead changes while a chooser is open and the former lead
   then moves to another desk, still connected, the files go to the list of the former
   lead alone: the list of the new lead and the number of sends do not change. A lead that
   the desk does not show connected has no input there, and one link to its conversation
   only while its input [holds](#at-a-desk) something, also for a lead that the desk does
   not show. With neither a file nor a note, a text alone with no answer and one that was
   refused bring the link; one that was passed on does not.
8. With the link lost, the line, the list and the notes stay in the input. With the link
   lost and during a session reset, the line of a text alone with no answer or refused
   stays, and "passed on" gives way. For an agent that is reported as disconnected, and
   for one that only the directory names: no text field, "Attach", "Send", "Put back" or
   remove button; the line, the list and the notes are there to be read, a note can be
   closed, and all of it is in the input again when the agent is. There, with neither a
   file nor a note, a text alone with no answer or refused is read, and nothing after
   "passed on". A chooser that comes back for such an agent adds nothing, a file dropped
   on that view does nothing, and closing its last note leaves the focus on the button
   that closes the conversation. With a list that was cut off the input stays, a message
   without files is sent, and one with files waits.
9. A deletion: before dispatch no `instruction` follows; after it nothing more is shown;
   the draft, the list, the line and the notes are gone; a chooser, a drop, a paste and a
   late answer add nothing, also on a new connection.

## Measured and not measured

Measured on 2026-12-27 through the `/client` and `/wrapper` sockets of a
production-compiled kaoiro server of revision `c62a6f8d`, with a client and a stand-in
agent computer written for it (Node 22.23.3); the pieces were assembled with the adapters'
own `parseChunkPayload`, `validateClose` and `assembleBytes`. Files of 1,572,871 bytes,
20 MiB and 0 bytes arrived with equal SHA-256, open and close answered `ok`. Pieces sent on
another connection did not arrive, and closing there was refused (`unknown_upload`). For a
file one byte short, `attach_close` was `ok` and `attach_rejected` with its id followed;
`instruction` naming it was `ok` and `instruction_rejected` with the id followed. A
rejection had only `delivery_policy` in `ext`, and a client that joined then got it as the
latest state.

Measured on 2026-12-28 with the client as of commit `2bf844f` of this repository. In
Chromium 151, against the same server revision and a stand-in agent computer, three files
(one of 20 MiB) arrived with equal SHA-256, their names and types as chosen, and a refusal
came back as a note whose "Put back" restored text and file. In Chrome 157, against a
stand-in server that stopped reading for 15 seconds while 32 MiB were sent, at most 197,060
bytes waited in the socket, events still appeared and the file arrived whole; stopped for
90 seconds, the connection was given up and no `instruction` was sent. With the limit of
the socket raised to 64 MiB in a throwaway copy of the client, 30,641,575 bytes waited and
the run of 15 seconds failed. Later commits are not covered by these runs.

Not measured: a phone's browser, a proxy in between and real speed; the path from the
server to the agent's computer, which the client does not see (a slow one makes pieces wait
in the server and eats into the five minutes); whether a phone converts its own photo
format (HEIC) into one of the four image types when the chooser asks for them; whether
opening the camera makes a phone discard the page, which loses text and list; how fast an
upload goes on in a background page, where timers are slowed.

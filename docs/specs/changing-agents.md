---
title: Changing agents
description: Name and deletion of one agent from its desk.
status: accepted
last_updated: 2026-12-31
related_adrs: [5]
related_specs: [starting-agents, connection, desk, agent-permissions]
---

# Changing agents

An agent sometimes needs another name, and one that is not needed any more should go from its
desk. Both are done at the desk, for one agent at a time, with the requests the server has. Its permission is in
[agent permissions](agent-permissions.md).

The contracts are in the kaoiro repository at `c62a6f8d31691d9213b64bcf9fd66f54433ca7db`:
[channels](https://github.com/sakuraiyuta/kaoiro/blob/c62a6f8d31691d9213b64bcf9fd66f54433ca7db/docs/reference/protocol/channels.md).
Only operators see any of this.

## Not included

- Several agents at once.
- Revoking the token of a connected agent.
- Deleting what an agent left on its host. The server cannot do that.

## Name

- "Rename" is next to the name in the conversation, on a [phone](phone-layout.md) in its
  settings. It can be sent whatever the lists say. The server sends its directory after a
  rename and at the beginning of a connection, but not after a start, so an agent that has no
  row there may well have an entry. If it has none, the reply says so (`unknown_agent`).
- The conversation owns one name form for both places. Crossing 640 px
  moves the entry point only. Keep the same form, starting name, input,
  selection and focus over the same underlying dialog. Use the phone's
  16 px body text throughout, a little larger than the 14 px of the
  conversation header above 640 px.
- Give both Rename buttons the same `data-control` for this conversation.
  On dismissal return focus to the usable Rename button inside the top
  dialog, otherwise to that dialog's heading, by the
  [usual focus rule](moving-around.md#where-the-focus-goes). An entry
  behind Settings cannot take focus even when visible. Closing
  the conversation or deleting the agent closes the form with it. A
  temporarily empty list during reconnection does not.
- A name has at least one visible character, at most 64 characters as a person counts them and
  256 bytes, and no control characters. The field says what is wrong before anything is sent.
  Blanks around it are cut off.
- **The reply says what was saved, and changes no name on the page.** The names come from the
  directory and from the reports of the agents, as before. So a late reply does not undo what
  somebody else wrote after it.
- "Save" sends what is in the field, also if the agent is called so already. What the page shows
  can be behind, so it does not decide that nothing has to be done.
- After a refusal the field stays as it was typed. Without a reply the dialog closes, and a note
  says that the server may have taken the name, and which one it was.
- Two agents may have one name; the page says so and does not forbid it, since the id tells them
  apart.

### Checks for the name form

| Case | Expect | Negative control |
| --- | --- | --- |
| Open from each place at 640 and 641 px, height 700. Type, select part of the name and cross the boundary in both directions | Same focused field and selection. Save once for that id, or cancel back to the dialog below | Recreate the form, copy just the text or open Settings on resize |
| Close after crossing once, then try a round trip from each side | Body text stays 16 px. Focus returns to the top heading after one crossing and to Rename after the round trip | Inherit the header size, lose the shared control or focus a button behind Settings |
| Reconnect with the form open, then close the conversation or report deletion. Open another agent | Reconnection keeps the draft. Closing or deletion discards it | Lose the form with the opener or carry a draft to another agent |

## Delete

- For an offline agent, Delete stands to the right of Restore
  [under its plate](places.md#buttons-under-a-name-plate). The host
  need not be connected or known. Delete is also available beside a name
  without a seat, in the conversation, in
  [Settings](agent-settings.md#after-stopping-an-agent) and in the note
  of a failed start. All open the same confirmation.
- The confirmation names the agent and its id. As long as no list has an agent whose start
  failed, its name is the one in the note of the start. It says what happens:
  - gone for good: its entry, its conversation here, what is needed to restore it, and its right
    to connect;
  - left: what it said to others, in their conversations; the record of its starts and sessions
    on the server; its files and what its engine kept on the host;
  - a process that still runs there goes on and cannot connect any more.
- It is open for this agent in this state. If the agent connects, is renamed, is known to have
  moved, or is deleted meanwhile, it closes with a word about it. A new connection alone does not
  close it, and neither does a list that has not arrived.
- It closes when "Delete" is pressed. What is known afterwards is in a note that the person can
  close:

  | Known | Said | Offered again |
  |-------|------|---------------|
  | `ok` or `agent_deleted` | It was deleted | Never on this connection |
  | Not sent, `forbidden`, `invalid_agent_id`, `missing_agent_id` | Nothing was changed, with the reason | Yes |
  | `unknown_agent` | The server does not know it. Not that it was deleted | Only if a later connection lists it |
  | `not_disconnected` | The server found it connected while it worked on this, and did not finish this deletion. Its right to connect may be gone | While the lists have it, and as not connected |
  | Any other refusal, or no reply | It is not known what was deleted. Parts may be gone | Only if a later connection lists it as not connected |

- **`ok` and `agent_deleted` are the last word**, whatever other reply or list comes before or
  after them: it is gone from its desk, from the lists and from the choice of the lead, and
  [nothing brings it back](starting-agents.md#in-every-case) on that connection. Its page goes at
  once with everything that was open in it, and the person is led to the desk.

## In every case

- A request is sent once. While one waits for its reply, no other of this kind is possible for
  this agent in this page, also not from a dialog that was opened again.
- What waits when the connection ends is not known, not refused. The note for that is the one
  that a change of the model has: it can be closed and ends with the login.
- **A deletion is the last word for these notes as well.** Once the agent is known to be deleted,
  a note about a change of it goes, and none is added for a request that is answered, or given
  up, after that. This goes for the notes about its model, its effort and its session too.
- **A request needs only what it is about**: a name the id of the agent, a deletion that the
  agent is there and not connected. For this the reply to a start and
  the report of its host count like a list, on their own connection only. Neither its desk nor its host is needed. What is not known
  yet, as at the beginning of a new connection, takes away nothing that was typed and closes
  nothing. It only keeps the request from being sent, and the page says what it waits for.

## Measured

On a server and a runner made for this, at the commit above, with a stand-in for the model:

| What | Found |
|------|-------|
| A rename of a connected agent, by one person | The reply, the directory and a report with the new name, all at once. Blanks around it are cut off; empty, 65 characters or a control character: `invalid_name` |
| A rename of one that is not connected | The reply and the directory |
| A start | The agent has its entry at once, and a rename succeeds. No directory is sent |
| A deletion of a connected one, of one that is not, and once more | `not_disconnected`; `ok` and `agent_deleted`; `unknown_agent`. Neither the lists of the next connection nor a restore know it |
| A deletion while the process runs without a connection | `ok`. The process goes on and does not come back |

## Checked

- With a stand-in server:
  - each row of the tables above;
  - a name for an agent that no directory has, and a second one while the first waits;
  - the deletion after a failed start, on the same connection and on the next one;
  - a rename by somebody else before and after the reply to the own one;
  - a deletion with another reply, a list and a new connection after it; a change that waits
    while the agent is deleted, with its answer, and without one, before and after that;
  - 360 px and a finger.
- With a real server and runner before it lands: a name and a deletion, each from the page.
- The links to the bundled dashboard for a deletion are gone from
  [starting agents](starting-agents.md), and that spec names this one.

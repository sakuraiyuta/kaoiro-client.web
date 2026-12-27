---
title: Starting agents
description: Starting, stopping, restoring and deleting an agent, and starting a copy of a whole team.
status: draft
last_updated: 2026-12-27
related_adrs: [5]
related_specs: [connection, desk, first-release]
---

# Starting agents

Work on a desk needs its agents. Today they are started, stopped and restored in the bundled
dashboard. This brings it to the desk, with the requests the server has.

It is built in two steps, each complete by itself:

1. One agent: start, stop, restore, delete.
2. A copy of a team.

The contracts are in the kaoiro repository at `c62a6f8d31691d9213b64bcf9fd66f54433ca7db`:
[runner control](https://github.com/sakuraiyuta/kaoiro/blob/c62a6f8d31691d9213b64bcf9fd66f54433ca7db/docs/reference/protocol/runner-control.md)
and
[channels](https://github.com/sakuraiyuta/kaoiro/blob/c62a6f8d31691d9213b64bcf9fd66f54433ca7db/docs/reference/protocol/channels.md).
Only operators see any of this.

## Not included

- Continuing an older session, for a new agent or an existing one.
- Changing permissions of a running agent, and renaming it.
- Asking a host to read its models again. The list it sent is used.
- How messages are delivered while an agent works. The default of the host applies.
- Saved templates.

## Start an agent

"Start an agent" is at a desk, at the waiting room and in a desk without agents. It opens a
dialog with these fields:

| Field | Choices | At first |
|-------|---------|----------|
| Host | Those connected now. Shown only if there are several | The first |
| Persona | Those the host allows, with their face | None |
| Name | Free text | Empty: the name of the persona |
| Directory | Those the host allows | The one most agents of this desk were started in, if known and allowed; else none |
| Engine | Those the host offers | The first |
| Model, effort | Those the host lists for the engine and the model | The default of the engine |
| Permission | See below | See below |
| First message | Free text | Empty: the agent waits |
| Desk | All desks and the waiting room | Where the dialog was opened |

- A choice that depends on another one and is not offered any more goes back to its first
  value, and the dialog says so. That also happens when the host sends new lists.
- "Start" is possible when everything without a default is chosen, the connection is live
  and the host is connected.
- An engine that is not one of the known ones and brings its own list of operations is
  offered only if it says that it can be started. It gets no permission fields.

### Permission

What an agent may do without asking is decided here, so it is always visible and never
folded away.

| Engine | Field | At first |
|------|------|------|
| Claude Code | The six modes | "Asks before it acts" (`default`) |
| One whose host offers a sandbox (`launch_permission_axes`) | The three levels, and the network for the middle one | Writing in its directory, no network |
| One whose host offers an approval | `untrusted`, `on-request` and `never` | On request |
| Any other | None. The dialog says that kaoiro does not set what this engine may do and that the settings on the host count | — |

- What a field shows is always sent, also when it was not touched. Nothing is left to a value
  that this client does not know.
- The choices that take the brakes off (`bypassPermissions`, `danger-full-access`) carry a
  warning in words next to the field. They need no second dialog.

## What happened

Three things can be known, one after the other, and each is said as what it is.

| Known from | Said |
|------------|------|
| The reply, with the id of the new agent | "Asked the host to start it" |
| `spawn_result` for this id with `ok` | "Started, not here yet" |
| The first state of the agent | The agent is there. The note goes |
| A refusal | The reason, in the open dialog. Nothing was started, and the fields stay |
| `spawn_result` with a failure | The reason, and that the server keeps an entry of this name, with links to delete it and to start again with the same fields |
| No reply | Not known whether it was started. The note names the desk to look at. Nothing is sent again |
| A reply and then nothing for a minute, or the connection ended | "Nothing heard since". It may still come |

- The notes are kept for the login, one for each agent, until it is there or the person closes
  the note. A new connection does not repeat results, so after it only the state of the agent
  counts.
- If the server does not confirm the desk that was asked for, the note says where the agent
  is.
- The entry of a failed start is not deleted by the client on its own. Restoring it is not
  suggested: for some engines the server keeps only the directory of an agent that never
  ran, so it would come up with another model than was chosen.

## Stop, restore, delete

They are in the settings of the conversation, below everything else, and "restore" also next
to an agent that is not connected, on its desk.

| Action | Offered when | Before it | `ok` means |
|--------|--------------|-----------|-----------|
| Stop | The agent is connected | A confirmation: the session is kept and can be restored; work under way is broken off | Passed on. That it is offline shows it |
| Restore | It is not connected and its host is | Nothing | The host was asked, as with a start |
| Restore everybody of the desk | Two or more can be restored | A list of them, each can be left out | The same, one after the other |
| Delete | It is not connected | A confirmation that names what is lost | Deleted. The agent disappears by the event of the server |

- Restoring a connected agent and deleting one are refused by the server, too
  (`not_disconnected`). If the state changes while a confirmation is open, the confirmation
  closes with a word about it.
- **Restore says `already_running`** when the host still has the process but the connection
  is lost. Then "stop" is offered in its place, with the sentence that the host ends the
  process and that restoring works afterwards. That may take ten seconds and more.
- Deleting removes the agent for everybody: its state, its transcript on the server, its
  place on the desk, its marks and its access. Its messages stay in the transcripts of the
  others. The files of its sessions on the host are not touched, but this client cannot
  reach them any more. The confirmation says this
  and names the agent with its id.
- An agent whose host is not connected says so in place of "restore".
- A stop, a restore and a delete are each sent once. Two at a time for one agent are not
  possible in this page.

## Copy a team

On a desk: "Start a copy of this team". The conversations, the matter and the lead's work are
not copied; the copies know nothing of the originals.

The dialog has the name of the new desk and one row for each agent that is known to belong
to the desk:

| In the row | From |
|------------|------|
| Whether it is copied | Yes at first, if it can be |
| Name, persona | The agent |
| Host | Its id |
| Directory | What the server says it was started in (`get_restore_cwd`) |
| Engine, model, effort | Its last state |
| Permission | Its last state, see below |

- **A row can be copied only if everything in it is known and the host offers it now.** What
  is missing is named in the row: the host is not connected, the persona or directory is not
  allowed any more, the model is not offered, or nothing is known of the agent but its name. Such a row can be filled in with the fields of "Start an agent", or left out.
- The permission is what the original has now, shown in words in every row, and never more.
  If it is not known, the row starts with the values of "Start an agent" and says so. Levels
  that take the brakes off are named above the button with the names of the agents: "2 of
  them act without asking".
- The network of a sandbox is copied only for the middle level. For the others the reported
  value follows from the level and is not a choice of its own.
- The lead of the new desk is the copy of the lead, in this browser as always.

### Doing it

1. The desk is created. If that is refused, nothing else happens. If it is not known, it
   stops here and says so: a second desk would not help.
2. The agents are started one after the other. A refusal or a missing reply of one does not
   stop the others.
3. Each row shows what is known about its agent, with the words of
   [what happened](#what-happened).

- "Open the desk" is offered as soon as the desk exists. The rest goes on, and the notes
  appear there.
- Closing the page stops what was not sent yet. The dialog says that while it sends.
- If the connection ends in between, the agents that were not asked for yet are not started
  later by themselves. The rows say which ones, and the person can start them when the
  connection is back: the desk is already there and is not created again.
- A row that was refused can be changed and tried again. One whose outcome is not known can
  be tried again only after the sentence that there may then be two.
- Nothing is undone when some fail. A desk with half of a team is a result that the person
  can go on from.

## In the state of the connection

- `hosts` is a full list that replaces the one before. Without it nothing can be started, and
  the page says that no host is connected, or, if the list was cut, that there may be more.
- `spawn_result` is kept for each agent, the last one only, and belongs to the connection.
- The directory of an agent is asked for only when a dialog needs it, and only if the join
  reply has `restore_cwd`.

## Words

"Start", "stop", "restore", "delete" for agents; in Japanese 起動, 停止, 復元, 削除. A session
reset stays "new session".

## Open

- Whether a copied agent should get a first message, the same for all. Proposal: one optional
  field for the lead, nothing for the others.
- Whether the settings of the copy can be changed for all rows at once. Not in this step.

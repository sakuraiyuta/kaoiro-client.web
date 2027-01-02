---
title: Resetting all desks
description: Closing the conversations between agents and giving every connected agent a new session, in one dialog.
status: accepted
last_updated: 2027-01-02
related_adrs: [5]
related_specs: [resetting-a-desk, restoring-agents, places, look, connection]
---

# Resetting all desks

**Purpose.** An operator can begin anew with all teams in one act, also without the bundled dashboard.

It is the [reset of a desk](resetting-a-desk.md) with all desks as its scope: the same dialog, the same requests, one
run. That spec holds here except for what this page says. The server needs nothing new: `list_conversations` with the
scope `room_cleanup`, `close_conversation` and `session_reset` with the mode `clear`, as in kaoiro `5c7de049`
(`agents_channel.ex`). The server takes all three from operators and admins only.

**It is one run and not one for each desk**: one confirmation, one list of targets and one result. It asks for the list of
conversations twice in all, and not twice for each desk. A conversation between two desks is closed too. The server of
today refuses a message to another desk and closes what a move would split, so normally there is none.

**Not included:** choosing desks (each has its own reset), keeping the conversations of an agent that is left out,
interrupting agents at work, agents that are not connected, trying again, and a button that stops a run.

## Where and who

"Reset all desks" is on the list of desks, for an operator, when there is a desk besides the waiting room. It has the
level [Gone](look.md#actions) and is off while the connection is not live.

| Window | Place |
|--------|-------|
| Wide | In a row of its own at the end, named "All desks", below the row of the waiting room |
| Narrow | At the end of the fold with the controls of the list, apart from the others, below the name "All desks" |

The name stands beside it because the button for the waiting room alone is near. A page has one reset at a time,
whether of a desk or of all.

## What it is about

Worked out from one reply and the lists of that moment, as for a desk:

- **agents**: every connected agent whose desk is known;
- **conversations**: every open one whose participants all have a known desk, also between desks.

Which desk somebody has is worked out [as for one desk](resetting-a-desk.md#what-it-is-about). So an agent with a state
that the whole list of the desks leaves out was started since and is one of the waiting room: it is a target and has a
row. What stays unknown is left out:

| Case | Effect |
|------|--------|
| A connected agent at a desk that the list does not have any more | Left out, and named in the dialog |
| An open conversation with such a participant, with one that only the conversation names, with a deleted one, or without any | Left open. The dialog gives the number of those in the reply, if there are any |
| The request fails or its reply is cut; the list of desks is missing or cut; the list of agents is cut; an open conversation cannot be read | No targets. Nothing can be reset |

The reset of one desk refuses in these two cases, since the unknown agent could be at that desk. Here it is enough
to leave it out and say so. Who sits at which desk does not matter either, so a move does not spoil the targets.

**Second look.** When the person presses the button, the targets are worked out again. What is asked for is what stands
in **both** lists and is still chosen. Without targets the second time, nothing is asked for.

| Between the two | Effect |
|-----------------|--------|
| A conversation was closed | Not asked for, and not counted |
| A conversation was opened, or an agent connected, also one that is left out because a desk is not known | Left as it is, and said in the result |
| An agent went away | Its row says that it is not connected |
| A row has a [new name](resetting-a-desk.md#names) | Nothing is asked for, as for a desk |

For one desk any difference ends the act. With all desks there is nearly always some agent that opens a conversation
while the person reads, and the act would rarely begin. Nothing that the person did not confirm is touched in either case. Only a
person renames an agent, and seldom, so a new name ends the act here too.

## What the person confirms

1. How much: the number of desks, of connected agents and of conversations. The number of desks
   is from the first targets and does not change as the list changes while the dialog is open.
2. Who is left out because the desk is not known, if anybody, and how many conversations stay open because of somebody
   whose desk is not known, if any. There is no line that says 0: the server leaves some conversations of deleted agents
   out of its reply. They stay open and cannot be counted.
3. The rows of the agents as for one desk, under the name of each desk, in the order of the page, the waiting room
   last. All are chosen at first. A desk without a connected agent has no heading.
4. The notes of the desk, without the one about moving, and with the one that the conversations of line 1 are closed,
   also those of an agent that is left out. That one is there only if there are any.
5. The button that does it. It says the numbers that it would ask for now and changes with the choice. A number that
   is 0 is not said. It never has the first focus. With both numbers at 0 it is off and says "Reset".

No word has to be typed: the list with names and the numbers on the button say more than a word does.

## The run and the result

As for a desk, in the same order: first all conversations, then the agents, by id, one request at a time, nothing twice.
One failure does not end the run. Loss of the connection, of the role or of a list ends it, also if a list
is cut, and the result names what was not asked for. While conversations are closed, their number counts up, since no row
changes then.

The dialog cannot be closed during the run. A request without an answer ends after 10 seconds, and a connection that is
gone ends the run, so it does not stay for ever. Leaving or reloading the page ends it: nothing more is sent, and there is
no result. If two people or two tabs do it at once, the server holds one reset for each agent; the other one gets
`session_reset_pending`, which is "not known".

## Words

Everything else is that of the desk.

| Use | English | Japanese |
|-----|---------|----------|
| Button | Reset all desks | すべての机をリセット |
| Name of the row | All desks | すべての机 |
| Heading | Reset all desks? | すべての机をリセットしますか? |
| How much | {d} desks, {a} connected agents, {c} open conversations between agents | 机 {d} 台、接続中のエージェント {a} 人、エージェント間の会話 {c} 件 |
| Left out | Left out, because their desk is not known: {names} | 机が分からないため対象外: {names} |
| Stay open, from 1 on | Conversations that stay open, because the desk of somebody in them is not known: {n} | 机が分からない相手がいるため、閉じない会話: {n} 件 |
| Note, from 1 on | The {c} conversations are closed, also those of agents that you leave out. | 上の会話 {c} 件を閉じます。選択から外したエージェントの会話も閉じます。 |
| Go | Reset {a} agents, close {c} conversations | {a} 人をリセットし、会話 {c} 件を閉じる |
| Go, without conversations | Reset {a} agents | {a} 人をリセット |
| Go, without agents | Close {c} conversations | 会話 {c} 件を閉じる |
| Came up since | Came up after this window opened and left as it is: {n} conversations; agents: {names} | この画面を開いた後に増えたため対象外: 会話 {n} 件、エージェント {names} |

## Differences from the bundled dashboard

| | Dashboard | Here | Why |
|---|---|---|---|
| Who is named | Numbers only | Names, and each can be left out | As at a desk. It cannot be taken back |
| Agent at a desk that is gone from the list | Reset as well | Left out and named | Nobody is hit whose place cannot be said |
| After confirming | The first list is used | Only what is in both lists | What is gone by then is not asked for |
| Result | Numbers | One line for each agent | As at a desk |
| Place | Settings | List of desks | This client has no page of settings |

## Checked

| Case | Negative control: this has to make a test fail |
|------|------------------------------------------------|
| A conversation inside a desk, one between two desks, one with the waiting room: all closed | Close those inside a desk only |
| A connected agent that the whole list leaves out: a row of the waiting room, and it is reset | Leave it out |
| An agent at a desk that is gone, a deleted one, a participant that no list has; a conversation with each: no request names them | Count every unknown desk as the waiting room |
| A reply without a conversation that is open: no line says that none stays open. Two in the reply that stay open: the number 2 | Show the line also for 0 |
| Each reason for no targets, at each of the two looks: no request that changes something | Ignore the mark of a cut list |
| Between the looks: one conversation less, one more, an agent more, each also with an unknown desk, an agent gone, a move | Use the second list alone; use the first alone |
| A refusal and a missing answer in the middle: the next one follows. The connection, the role and a list lost or cut in the middle: nothing follows | Go on after the loss |
| Two presses, a desk's reset while this is open, and the other way round: one run | Keep two dialogs |
| The numbers on the button with rows left out, and none | Take the numbers of the opening |
| Names exchanged between two desks; equal names at two desks and among those left out | Keep the names of the opening; compare the names of one desk only |
| In the browser: 40 agents at 8 desks, 360 and 1440 pixels, both languages, light and dark, keyboard alone | - |
| With a real server, runner and Claude Code: two desks, a conversation at one of them, one agent at work, one started after the page connected | - |

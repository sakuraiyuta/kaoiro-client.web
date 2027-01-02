---
title: Features
description: What a person can do with the client today, who can do it, what it needs from the server, and which spec has the details.
status: draft
last_updated: 2027-01-02
---

# Features

The client comes in two builds: the [server bundle](specs/server-bundle.md), which comes with the server and uses its
login, and the separate-origin build, which is hosted at another address. They differ in the login. Everything else below
holds for both, unless a row names a build. See also [bundled notifications](specs/bundled-notifications.md).

This page lists the functions of the client by the place where a person meets them. It says what is built now. The
linked spec is the source of truth and has the details: rules, limits, wording and what is not included. Some specs
also describe targets; what is missing of those is under [Not built](#not-built).

## How to read the tables

- **Who.** An *operator* is a person to whom the server gives the role `operator` or `admin`. A *viewer* only looks.
  The server decides in any case ([roles and capabilities](specs/connection.md#roles-and-capabilities)).
- **Needs from the server.** "-" means the baseline: a server that meets the
  [deployment guide](guides/deployment.md#the-kaoiro-server), from kaoiro `v2026.12.27.1` on. A word in code is the
  capability that the server has to announce. Without it the function is not shown, unless the table says otherwise.
- **Lead.** The server must include `representative_agent_id` in the room list. This is a field, not a capability.
  Without it the lead is unknown and the operator can only write in direct conversations.
- **Capabilities.** `matters`, `action_marker_clear` and `restore_cwd` are part of the baseline.
  `operator_questions` is in kaoiro from `v2026.12.28.1` on. `operator_question_exchanges` and `state_sheet`
  are available from `v2026.12.29.1`.

Some functions for one agent also depend on what the agent reports about itself: model, effort, new session,
permission and files. What it does not offer is left out, or the page says so.

## Login and connection

In this table, *bundle* is the client that comes with the server, so it needs
[a server that ships it](specs/server-bundle.md#what-a-server-that-ships-this-client-provides). *Separate origin* is the
client hosted at another address.

| Function | Build | Who | Needs from the server | Spec |
|----------|-------|-----|-----------------------|------|
| Log in with the shared token | Bundle | Both | The server offers the token login | [Opening and signing in](specs/server-bundle.md#opening-and-signing-in) |
| Log in with a Google, GitHub or Nextcloud account | Bundle | Both | The server offers that service | [Opening and signing in](specs/server-bundle.md#opening-and-signing-in) |
| Stay logged in after the tab is closed, until neither the client nor the legacy dashboard was open for three days, or 30 days after the login | Bundle | Both | - | [Opening and signing in](specs/server-bundle.md#opening-and-signing-in) |
| Log out, which also ends the login of the legacy dashboard in this browser | Bundle | Both | - | [Session changes and logout](specs/server-bundle.md#session-changes-and-logout) |
| Log in with a code that is approved on a page of the server | Separate origin | Both | - | [Login](specs/connection.md#login) |
| Stay logged in on this browser, or only in this tab | Separate origin | Both | - | [The life of a login](specs/connection.md#the-life-of-a-login) |
| Log out, which removes the login from this browser and not from the server | Separate origin | Both | - | [What a logout does](specs/connection.md#what-a-logout-does-and-what-it-does-not) |
| Go on reading the last state while the connection is lost; the client connects again by itself, or at once by a button | Both | Both | - | [Connection](specs/connection.md#connection) |

## The list of desks

A desk is the place of a team, which is a room of kaoiro. Agents without a team are in the waiting room.

| Function | Who | Needs from the server | Spec |
|----------|-----|-----------------------|------|
| See all desks with their agents and the waiting room | Both | - | [Pages](specs/places.md#pages), [phone](specs/phone-layout.md#list-of-desks) |
| See how much waits at each desk, and how much of it has stopped an agent | Operator | - | [States](specs/look.md#states) |
| Order the desks by what waits first or by name, and the agents by name; an operator also by the latest answer. Nothing waits for a viewer, so the first choice is the order of the server there | Both | - | [Order](specs/moving-around.md#order-of-desks-and-agents) |
| Read the reports and panels of all desks and the waiting room in one window | Operator | `state_sheet` and `matters`; `panels` for the panels | [Reports of all desks](specs/reports-of-all-desks.md) |
| Read and close open matters that have no desk | Operator | `matters` | [First release](specs/first-release.md#rules-for-the-parts) |
| Read the closed matters of all desks; those of one team are at its desk | Operator | `matters` | [First release](specs/first-release.md#rules-for-the-parts) |

## A desk

| Function | Who | Needs from the server | Spec |
|----------|-----|-----------------------|------|
| See who sits at the desk and what state each agent is in, one row at first in a wide window, with marks on the button for the folded seats | Both | - | [Seats of a desk](specs/places.md#seats-of-a-desk) |
| See in a face that an agent waits for an answer; an operator also that its context is filling up | Both | - | [Faces](specs/faces.md) |
| See in a face for about three minutes that a turn is done or ended with an error | Both | - | [Faces after a turn](specs/faces-after-a-turn.md) |
| See on a seat that the context of an agent is nearly full, or a usage limit nearly or fully used | Operator | - | [Usage limits](specs/usage-limits.md#where-it-is-shown) |
| Go to the desk before or after this one, by a link or a swipe | Both | - | [From desk to desk](specs/moving-around.md#from-desk-to-desk) |
| Read status lines in parts or in full, opening the paper for the other agents | Both | - | [Team work](specs/team-work.md) |
| Read the earlier status lines of an agent, also in the waiting room | Both | - | [History of a status line](specs/status-line-history.md) |
| Choose how many status lines are kept of each agent, and erase those of one | Operator | - | [History of a status line](specs/status-line-history.md#how-many-are-kept) |
| Open standing explanations with the mark beside their subject | Both | - | [Standing explanations](specs/standing-explanations.md) |
| See the lead and their status line, choose or clear the lead for all devices, including in the lobby | Operator | Lead field | [One lead per room](specs/desk-lead.md#what-the-room-says) |
| Write to the lead, with files | Operator | Lead field | [Attachments at a desk](specs/attachments.md#at-a-desk) |
| Open a matter with a title and a goal, edit it and close it | Operator | `matters` | [What a matter is](specs/desk.md#what-a-matter-is) |
| Read where the lead stands and its course, and open the reports of the others | Operator | `state_sheet` and `matters` | [Reports on the desk](specs/desk-sheet.md) |
| Reply from a desk to a particular report | Operator | `state_sheet` and `matters` | [Reply to a report](specs/desk-sheet.md#reply-to-a-report) |
| Read panels on a desk, in the waiting room or in a closed matter | Operator | `state_sheet`, `matters` and `panels` | [Panels](specs/panels.md) |
| See in a panel which agent has which work, and since when each stage is done or in progress | Operator | A server that sends the catalog `panels/v2`; without it nothing is shown | [Assignments](specs/assignments.md) |
| Read the last reports of a closed matter | Operator | `state_sheet` and `matters` | [A closed matter](specs/desk-sheet.md#a-closed-matter) |

## What waits for you

One list over all desks is on the list of desks; each desk shows its own part of it. The number is in the bar on every
page.

| Function | Who | Needs from the server | Spec |
|----------|-----|-----------------------|------|
| See what waits, first the agents that cannot go on | Operator | - | [What waits](specs/later-questions.md#what-waits) |
| Open the permission settings of a blocked agent or reapply a reported Codex setting | Operator | `action_marker` | [Permission recovery](specs/permission-recovery.md) |
| Remember an offered tool approval for the session | Operator | `ext.pending_permission.remember` | [Session tool approvals](specs/session-tool-approvals.md) |
| Allow a tool once or deny it, after reading what the tool would do | Operator | - | [Permissions and questions](specs/first-release.md#rules-for-the-parts) |
| Allow a tool once although its input was cut or did not arrive, after saying that you have not seen it | Operator | - | [Unseen requests](specs/conversation-cards.md#allowing-a-request-without-seeing-what-it-would-do) |
| Answer or decline a question that an agent holds its turn open for | Operator | - | [Permissions and questions](specs/first-release.md#rules-for-the-parts) |
| Answer a question that an agent left for later | Operator | `operator_questions` | [Answering](specs/later-questions.md#answering) |
| Read the matter at the time of asking, if recorded | Operator | `operator_questions` | [Matter at asking](specs/ordered-answers.md#matter-at-the-time-of-asking) |
| Rank all options when asked for an order | Operator | also `operator_question_exchanges` (without it the question is visible but no answer can be sent) | [Ordered answers](specs/ordered-answers.md) |
| Ask back about such a question before deciding | Operator | also `operator_question_exchanges` | [Asking back](specs/later-questions.md#asking-back) |
| Look up such questions that are over, and whether the answer arrived | Operator | `operator_questions` | [Questions that are over](specs/later-questions.md#questions-that-are-over) |
| See that an agent asks for you, and mark that as done | Operator | `action_marker_clear`, for "done" only | [Clearing a mark](specs/first-release.md#rules-for-the-parts) |
| See that the last turn of an agent ended with an error, until you have looked at it | Operator | - | [Errors](specs/notifications.md#errors-and-the-focus) |

## A conversation with an agent

| Function | Who | Needs from the server | Spec |
|----------|-----|-----------------------|------|
| Open an agent and see its name, state and id | Both | - | [Conversation](specs/phone-layout.md#conversation) |
| Read the status line of the agent there, closed to one line until it is opened | Both | - | [Work status](specs/dashboard-gaps.md#1-the-status-line-in-the-agent-view) |
| See points for running child tasks at the seat and in the conversation, and open the list of running work, closed at first | Operator | `task_snapshot`, `task` | [Running work](specs/running-work.md) |
| Resize the conversation from the left edge of a wide window | Both | - | [Conversation width](specs/moving-around.md#conversation-width) |
| Open a waiting card from its agent's conversation | Operator | - | [Waiting cards in a conversation](specs/conversation-cards.md) |
| Read the conversation, from the newest entry back | Operator | - | [Where a conversation opens](specs/moving-around.md#where-a-conversation-opens) |
| Show or hide the messages between agents, and the tools and system entries | Operator | - | [Conversation](specs/phone-layout.md#conversation) |
| See a diagram that was written in Mermaid as a picture, and its text by a button | Operator | - | [Diagrams](specs/diagrams.md) |
| See when the server allowed less than an agent requested for a message | Operator | - | [Changes of delivery mode](specs/delivery-results.md) |
| Write to the agent directly; an unsent text stays while the page is open | Operator | - | [Field for a message](specs/phone-layout.md#field-for-a-message) |
| Complete the commands of a session with `/`; `/new`, `/clear` and `/reset` ask before they start a new session | Operator | `ext.slash_commands` of the agent | [Slash commands](specs/slash-commands.md) |
| Put the last instruction back into the field after a turn that ended with an error | Operator | - | [Putting it back](specs/putting-an-instruction-back.md) |
| Attach files by choosing, pasting or dropping, cancel the upload, and get files back that were not taken | Operator | - | [Attachments](specs/attachments.md) |
| Stop the current work of the agent | Operator | - | [Requests](specs/connection.md#requests) |
| See its model, permission, use of the context and usage limits; in a narrow or low window the use and the limits are in Settings | Operator | - | [Usage limits](specs/usage-limits.md), [permission](specs/starting-agents.md#permission) |

## Managing an agent

The conversation's [Settings dialog](specs/agent-settings.md) drafts changes
to the desk, model, effort and permission. Apply sends the changed groups
in order. Session and stop actions have their own confirmations.

| Function | Who | Needs from the server | Spec |
|----------|-----|-----------------------|------|
| Start an agent at a desk or in the waiting room, with its persona, directory, engine, model and permission; the effort begins with the one kept for the persona | Operator | - | [Start](specs/starting-agents.md#start-an-agent), [kept effort](specs/dashboard-gaps.md#2-the-first-effort-of-a-start), [unavailable Start](specs/start-disabled-reason.md) |
| Read the persona's details from a start, a copy row or the conversation | Operator | - | [Persona details](specs/persona-details.md) |
| Have the host read the models of Claude Code or Codex, by itself and by a button, in the dialogs of a start and of a copy; other engines only if they offer it | Operator | - | [Models](specs/starting-agents.md#the-models-of-an-engine) |
| Follow what became of a start, and try a failed one again | Operator | - | [After a request](specs/starting-agents.md#what-is-known-after-a-request) |
| End an agent, restore one that is not connected, and end a process that is left over from it | Operator | - | [Stop](specs/starting-agents.md#stop), [restore](specs/starting-agents.md#restore) |
| Restart an agent and follow whether it goes and comes back | Operator | - | [Restart](specs/starting-agents.md#restart) |
| Change delivery during a turn for one agent | Operator | `delivery_policy_control: "v1"` and wrapper support | [Delivery during a turn](specs/delivery-policy.md) |
| Continue a selected older session at start or for an existing agent | Operator | Runner session listing and resume support | [Continuing an older session](specs/continuing-sessions.md) |
| Restore or delete directly under an offline agent's name plate | Operator | - | [Seat buttons](specs/places.md#buttons-under-a-name-plate) |
| Restore or delete an offline agent from Settings | Operator | - | [After stopping an agent](specs/agent-settings.md#after-stopping-an-agent) |
| See in Settings which version of the kaoiro part runs the agent | Operator | - | [Version of the agent software](specs/agent-software-version.md) |
| Rename an agent | Operator | - | [Name](specs/changing-agents.md#name) |
| Delete an agent that is not connected | Operator | - | [Delete](specs/changing-agents.md#delete) |
| Move an agent to another desk, after seeing how many conversations that closes | Operator | - | [Moving](specs/first-release.md#rules-for-the-parts) |
| Change its model and its effort | Operator | - | [Requests](specs/connection.md#requests) |
| Ask for another permission | Operator | - | [Agent permissions](specs/agent-permissions.md) |
| Read session events in Settings or by agent id, even after deletion | Operator | - | [Session events](specs/session-history.md#reading-events) |
| Clear earlier display logs for one agent with a confirmation | Operator | Current session and conversation history received | [Clear earlier logs](specs/session-history.md#clearing-earlier-logs) |
| Start a new session, with or without clearing the screen | Operator | - | [Session reset](specs/first-release.md#rules-for-the-parts) |

## Managing desks and teams

| Function | Who | Needs from the server | Spec |
|----------|-----|-----------------------|------|
| Create and rename a desk | Operator | - | [Controls of a desk](specs/places.md#controls-of-a-desk) |
| Delete a desk; its agents go to the waiting room | Operator | - | [Deleting](specs/first-release.md#rules-for-the-parts) |
| Restore selected offline agents of one desk or all desks after one confirmation | Operator | - | [Restoring agents together](specs/restoring-agents.md) |
| Make a new desk with agents like those of another one, with their model and effort choices as far as the host lists them now | Operator | `restore_cwd`, only to fill in the directories | [Copying a team](specs/copying-a-team.md) |
| List the conversations between agents and close them one at a time | Operator | - | [Conversations between agents](specs/agent-conversations.md) |
| Reset a desk or the waiting room: close the conversations inside it and give its agents new sessions; also right after closing the matter of a desk | Operator | - | [Resetting a desk](specs/resetting-a-desk.md) |
| Reset all desks and the waiting room in one run, and leave out agents by name | Operator | - | [Resetting all desks](specs/resetting-all-desks.md) |

## Notifications

All but those with all tabs closed work while a page of the client is open.

| Function | Who | Needs from the server | Spec |
|----------|-----|-----------------------|------|
| See in the title of the page how many things wait | Operator | - | [The title](specs/notifications.md#the-title) |
| Receive permission requests, immediate questions and selected turn ends with all tabs closed | Operator with a saved login | [Web Push](guides/deployment.md#the-kaoiro-server) from kaoiro v2026.12.28.1 on | [Settings](specs/closed-notifications.md#on-this-browser) |
| Turn on notifications of the browser for new things that wait and for turn ends | Operator | - | [The switch](specs/notifications.md#the-switch) |
| Choose which waits and turn ends produce page notifications and sounds | Operator | An unmarked turn counts as your request | [Notification items](specs/page-notification-choices.md) |
| See a hint about the notification settings, only in the server bundle, until they are on or the hint is dismissed | Operator | - | [Setup hint](specs/notification-setup-hint.md) |
| Hear a short sound with such a notification, another one when an agent is stopped; on plain HTTP, turn on sounds alone | Operator | - | [Sound of a notification](specs/notification-sound.md) |

## Everywhere

| Function | Who | Needs from the server | Spec |
|----------|-----|-----------------------|------|
| Use the client in English or Japanese | Both | - | [Conditions](specs/first-release.md#conditions-for-all-units) |
| See it in light or dark, as the system is set | Both | - | [Colours](specs/look.md#colours) |
| Read a window over the page with room above and below it, and wider where something is read, chosen or written | Both | - | [Windows over the page](specs/look.md#windows-over-the-page) |
| Change how it looks in this browser with your own CSS, and open it without that by a mark in the address | Both | - | [Custom CSS](specs/own-css.md) |
| Install it as an app | Both | - | [Home screen](specs/home-screen.md) |
| List the clients that are connected to the server now, with their versions | Operator | `client_list` | [Connected clients](specs/connected-clients.md) |
| List the registered users and change the display name of one of them | Operator | `action_marker` | [Users](specs/users.md) |
| Use it on a phone, where a narrow window folds controls away | Both | - | [Phone layout](specs/phone-layout.md), [folds](specs/places.md#folds) |
| Use it with the keyboard alone | Both | - | [Where the focus goes](specs/moving-around.md#where-the-focus-goes) |
| Close the window on top with the "back" of the browser or the phone, and keep the page | Both | - | [Back with a window open](specs/moving-around.md#back-with-a-window-open) |
| Keep the bar with what waits and the connection in sight while the page scrolls | Both | - | [The bar at the top](specs/places.md#the-bar-at-the-top) |
| Come back after a reload to the place on the page that was read, with its folds open | Both | - | [After a reload](specs/places.md#after-a-reload) |
| Be asked, and told what is lost, before something is closed, moved, reset, ended or deleted; stopping the current work does not ask | Operator | - | [Actions](specs/look.md#actions) |
| Avoid confirming, closing Settings or opening a conversation by mistake when a control moves under a finger | Operator | - | [Pressing a button](specs/moving-around.md#pressing-a-button) |
| Be told when it is not known whether a change was made | Operator | - | [Requests](specs/connection.md#requests) |

## Not built

**Left to the legacy dashboard.** The client links to it from what waits and from the note after an unconfirmed move.

| Function | More |
|----------|------|
| Server settings | [First release](specs/first-release.md#not-in-the-first-release) |

**Planned or described, and not built.**

| Function | More |
|----------|------|
| Interactive UI from agents in A2UI: work report cards | [Roadmap](plans/roadmap.md) |
| Comment on a document's paragraphs when an agent asks for a review | [Review card](specs/review-card.md) |
| The rest of the state sheet: changes of direction, concerns, results, evidence, marks of what changed | [The state sheet](specs/desk.md#the-state-sheet) |
| Pointing at a place on the sheet to comment, and delegating decisions | [Desk](specs/desk.md#pointing) |
| References on a question | [Question card](specs/question-card.md), [not included](specs/later-questions.md#not-included) |
| Files that an agent sends, and a list of earlier attachments | [Attachments](specs/attachments.md#built-and-not-built) |
| A richer presentation of the personas | [Roadmap](plans/roadmap.md#experiences) |

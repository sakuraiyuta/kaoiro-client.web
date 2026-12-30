# Website: proposed structure

A proposal for the [website of this project](../plans/roadmap.md#documentation-for-users). Nothing is published, and one
page is written: [read a desk and answer a question that waits](answer-a-question.md).

The pages are for a person who uses the client. Each says what that person does. The details stay in the
[specs](../specs/README.md) and are linked, not copied. Where something needs the operator role or a newer kaoiro
server, the page says so in short.

## Pages

| # | Page | You want to | Details in |
|---|------|-------------|------------|
| 1 | Get started | Check what you need, log in, stay logged in and log out | [login](../specs/connection.md#login), [deployment](../guides/deployment.md) |
| 2 | [Read a desk and answer a question that waits](answer-a-question.md) | See what a team needs from you and answer it, clear a mark with **Done**, order desks and agents | [places](../specs/places.md), [questions for later](../specs/later-questions.md), [order](../specs/moving-around.md#order-of-desks-and-agents) |
| 3 | Decide what a tool may do | Read what an agent wants to do, then allow it, remember that for the session or deny it | [permissions](../specs/first-release.md#rules-for-the-parts), [session approvals](../specs/session-tool-approvals.md) |
| 4 | Talk to an agent | Read what it did, write to it with files, stop its work | [conversation](../specs/phone-layout.md#conversation), [attachments](../specs/attachments.md) |
| 5 | Follow the work | Give a team a matter with a goal, see where it stands and its panels, close it, read old ones and the open matters without a desk | [reports](../specs/desk-sheet.md), [panels](../specs/panels.md), [team work](../specs/team-work.md) |
| 6 | Be told when something waits | Turn on notifications, also with all tabs closed | [notifications](../specs/notifications.md), [closed tabs](../specs/closed-notifications.md) |
| 7 | Set up a team | Create a desk, move agents to it, choose a lead, copy a team | [desk controls](../specs/places.md#controls-of-a-desk), [lead](../specs/desk-lead.md), [copying](../specs/copying-a-team.md) |
| 8 | Start, restore and end agents | Start an agent, bring back one that is not connected, end or delete it | [starting](../specs/starting-agents.md), [restoring](../specs/restoring-agents.md), [deleting](../specs/changing-agents.md#delete) |
| 9 | Change how an agent works | Set its model, effort, permission and name, start a new session, watch its context and limits | [settings](../specs/agent-settings.md), [permissions](../specs/agent-permissions.md), [limits](../specs/usage-limits.md) |
| 10 | Start again or clean up | Reset or delete a desk, close conversations between agents | [resetting](../specs/resetting-a-desk.md), [deleting](../specs/first-release.md#rules-for-the-parts), [conversations](../specs/agent-conversations.md) |
| 11 | When something does not go as expected | Read what a lost connection, an unknown outcome, an error or a stopped permission setting means | [requests](../specs/connection.md#requests), [recovery](../specs/permission-recovery.md) |
| 12 | Phone, keyboard, language and colours | Find the folded controls, get around without a mouse, choose the language; light or dark follows the system | [phone layout](../specs/phone-layout.md), [moving around](../specs/moving-around.md), [colours](../specs/look.md#colours) |

The rows are in the order in which a newcomer needs them. The first pages to write would be 1 to 4.

What only the bundled dashboard does ([not built](../features.md#not-built)) gets one line on the page where a person
would look for it.

## Not decided

The operator decides these after the sample page: the first language, where the website lives, when it is published and
which pages come first.

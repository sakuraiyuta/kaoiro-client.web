# Website: structure

The structure of the [website of this project](../plans/roadmap.md#documentation-for-users). Nothing is published.
Pages 1 to 12 are written, in English and Japanese.

The pages are for a person who uses the client. Each says what that person does. The details stay in the
[specs](../specs/README.md) and are linked, not copied. Where something needs the operator role or a newer
kaoiro://agents server, the page says so in short.

## Pages

| # | Page | You want to | Details in |
|---|------|-------------|------------|
| 1 | [Get started](get-started.md) ([日本語](ja/get-started.md)) | Check what you need, log in, stay logged in and log out | [login](../specs/server-bundle.md#opening-and-signing-in), [login at another address](../specs/connection.md#login), [deployment](../guides/deployment.md) |
| 2 | [Read a desk and answer a question that waits](answer-a-question.md) ([日本語](ja/answer-a-question.md)) | See what a team needs from you and answer it, clear a mark with **Done**, order desks and agents | [places](../specs/places.md), [questions for later](../specs/later-questions.md), [order](../specs/moving-around.md#order-of-desks-and-agents) |
| 3 | [Decide what a tool may do](decide-what-a-tool-may-do.md) ([日本語](ja/decide-what-a-tool-may-do.md)) | Read what an agent wants to do, then allow it, remember that for the session or deny it | [permissions](../specs/first-release.md#rules-for-the-parts), [session approvals](../specs/session-tool-approvals.md) |
| 4 | [Talk to an agent](talk-to-an-agent.md) ([日本語](ja/talk-to-an-agent.md)) | Read what it did, write to it with files, stop its work | [conversation](../specs/phone-layout.md#conversation), [attachments](../specs/attachments.md) |
| 5 | [Follow the work](follow-the-work.md) ([日本語](ja/follow-the-work.md)) | Give a team a matter with a goal, see where it stands and its panels, close it, read old ones and the open matters without a desk | [reports](../specs/desk-sheet.md), [panels](../specs/panels.md), [team work](../specs/team-work.md) |
| 6 | [Be told when something waits](be-told-when-something-waits.md) ([日本語](ja/be-told-when-something-waits.md)) | Turn on notifications, choose what they tell, also with all tabs closed | [notifications](../specs/notifications.md), [items](../specs/page-notification-choices.md), [closed tabs](../specs/closed-notifications.md) |
| 7 | [Set up a team](set-up-a-team.md) ([日本語](ja/set-up-a-team.md)) | Create a desk, move agents to it, choose a lead, copy a team | [desk controls](../specs/places.md#controls-of-a-desk), [lead](../specs/desk-lead.md), [copying](../specs/copying-a-team.md) |
| 8 | [Start, restore and end agents](start-restore-and-end-agents.md) ([日本語](ja/start-restore-and-end-agents.md)) | Start an agent, bring back one that is not connected, end or delete it | [starting](../specs/starting-agents.md), [restoring](../specs/restoring-agents.md), [deleting](../specs/changing-agents.md#delete) |
| 9 | [Change how an agent works](change-how-an-agent-works.md) ([日本語](ja/change-how-an-agent-works.md)) | Set its model, effort, permission and name, start a new session, watch its context and limits | [settings](../specs/agent-settings.md), [permissions](../specs/agent-permissions.md), [limits](../specs/usage-limits.md) |
| 10 | [Start again or clean up](start-again-or-clean-up.md) ([日本語](ja/start-again-or-clean-up.md)) | Reset or delete a desk, close conversations between agents | [resetting](../specs/resetting-a-desk.md), [deleting](../specs/first-release.md#rules-for-the-parts), [conversations](../specs/agent-conversations.md) |
| 11 | [When something does not go as expected](when-something-goes-wrong.md) ([日本語](ja/when-something-goes-wrong.md)) | Read what a lost connection, an unknown outcome, an error or a stopped permission setting means | [requests](../specs/connection.md#requests), [recovery](../specs/permission-recovery.md) |
| 12 | [Phone, keyboard, language and colours](phone-keyboard-language-and-colours.md) ([日本語](ja/phone-keyboard-language-and-colours.md)) | Find the folded controls, get around without a mouse, install it as an app, choose the language, change the look with your own CSS; light or dark follows the system | [phone layout](../specs/phone-layout.md), [moving around](../specs/moving-around.md), [colours](../specs/look.md#colours), [custom CSS](../specs/own-css.md) |

The rows are in the order in which a newcomer needs them.

What only the legacy dashboard does ([not built](../features.md#not-built)) gets one line on the page where a person
would look for it.

## Decided

The operator decided on 2026-12-30, after the sample page:

- **Languages**: English and Japanese. The Japanese pages are in [ja/](ja/), with the same file names. Both say the
  same, with the words of the client in that language.
- **Place**: later below the website of kaoiro://agents itself, not a site of its own.
- **Publishing**: not now.

# Specs

Functional specs by topic, one for each subject. They are the source of truth for how the client
behaves. [Features](../features.md) lists what is built, with the spec of each function.

*Accepted* means reviewed and built. *Draft* means that it describes a target of which only a part is
built, or that it is not built or not reviewed yet.

| Spec | Status | Contents |
|------|--------|----------|
| [first-release](first-release.md) | accepted | What is built now, what stands in for missing server features, and the units |
| [connection](connection.md) | accepted | Login, connection, state and requests |
| [server-bundle](server-bundle.md) | accepted | Co-hosted login, integration, and bundle distribution |
| [desk](desk.md) | draft | The main screen for one matter, and direct conversations |
| [desk-lead](desk-lead.md) | accepted | One shared choice of lead, including the lobby |
| [team-work](team-work.md) | accepted | What each agent of a desk works on, read from its status line |
| [session-history](session-history.md) | accepted | Reading session events, including those of deleted agents. Clearing earlier logs is pending |
| [status-line-history](status-line-history.md) | accepted | Earlier status lines of an agent, how many are kept, and erasing them |
| [state-sheets](state-sheets.md) | accepted | The reports of agents about their work: how they are received and kept |
| [desk-sheet](desk-sheet.md) | accepted | What a desk and a closed matter show of the reports of agents |
| [reports-of-all-desks](reports-of-all-desks.md) | accepted | One window with the present reports of every desk |
| [panels](panels.md) | accepted | Read-only panels on live and closed state sheets |
| [assignments](assignments.md) | accepted | The part of a panel that says which agent has which work and how far it is |
| [question-card](question-card.md) | draft | Fields, answers and revisions of a question card |
| [conversation-cards](conversation-cards.md) | draft | Opening waiting cards from the conversation, and allowing a request that cannot be shown |
| [question-delivery](question-delivery.md) | draft | How a card reaches the operator and the answer the agent; input for kaoiro |
| [review-card](review-card.md) | draft | Reviewing a version of a document with paragraph comments |
| [later-questions](later-questions.md) | accepted | Seeing, answering and asking back about a question that holds no turn open |
| [ordered-answers](ordered-answers.md) | accepted | Ranking the options and seeing the matter attached to a question |
| [moving-around](moving-around.md) | accepted | Closing dialogs (also with "back"), order of desks and agents, going from desk to desk |
| [look](look.md) | accepted | Colours for dangerous actions and urgent states, the sizes of text and of windows over the page |
| [faces-after-a-turn](faces-after-a-turn.md) | accepted | How long a face keeps the picture of a turn that ended |
| [own-css](own-css.md) | accepted | A person's own CSS for this browser, and the address that opens the page without it |
| [places](places.md) | accepted | Where things are on the pages, what folds away and at which width, and what a reload comes back to |
| [phone-layout](phone-layout.md) | accepted | The small window of a phone |
| [attachments](attachments.md) | accepted | Sending images and files to an agent, and what happens when that fails |
| [start-disabled-reason](start-disabled-reason.md) | accepted | The first reason Start is unavailable |
| [starting-agents](starting-agents.md) | accepted | Starting, stopping, restarting and restoring one agent |
| [continuing-sessions](continuing-sessions.md) | accepted | Choosing a saved session at start or for an existing agent |
| [dashboard-gaps](dashboard-gaps.md) | draft | Status line in the agent view, first effort of a start, sounds at an insecure address |
| [running-work](running-work.md) | draft | Child tasks reported on the seat and in the conversation |
| [restoring-agents](restoring-agents.md) | accepted | Restoring offline agents of one desk or all desks |
| [persona-details](persona-details.md) | draft | Reading what a persona is, from a start and from a conversation |
| [copying-a-team](copying-a-team.md) | accepted | A new desk with agents like those of another one |
| [slash-commands](slash-commands.md) | accepted | Completing the commands of a session in the message field, and starting a session from there |
| [putting-an-instruction-back](putting-an-instruction-back.md) | accepted | Putting the last instruction back into the message field after a failed turn |
| [delivery-results](delivery-results.md) | accepted | A mark when the server grants a lesser delivery mode |
| [diagrams](diagrams.md) | accepted | A Mermaid block in a conversation as a picture, and what is shown when that fails |
| [agent-conversations](agent-conversations.md) | accepted | Listing conversations between agents and closing one at a time |
| [connected-clients](connected-clients.md) | accepted | Which clients are connected to the server now |
| [users](users.md) | accepted | Listing the registered users and changing a display name |
| [resetting-a-desk](resetting-a-desk.md) | accepted | Closing the conversations of a team and giving its agents new sessions |
| [resetting-all-desks](resetting-all-desks.md) | accepted | The same for all desks in one run |
| [usage-limits](usage-limits.md) | accepted | How much of the limits of its account an agent has used |
| [changing-agents](changing-agents.md) | accepted | Name and deletion of one agent |
| [agent-settings](agent-settings.md) | draft | Editing and applying the settings of one agent |
| [delivery-policy](delivery-policy.md) | accepted | Choosing whether an agent can take messages during its turn |
| [agent-software-version](agent-software-version.md) | accepted | Which version of the kaoiro part runs an agent |
| [agent-permissions](agent-permissions.md) | accepted | Changing what a connected agent may do |
| [session-tool-approvals](session-tool-approvals.md) | accepted | Remembering a tool approval for the session |
| [permission-recovery](permission-recovery.md) | accepted | Reapplying a stopped Codex permission setting |
| [notification-setup-hint](notification-setup-hint.md) | accepted | A one-time hint for page notification setup |
| [notifications](notifications.md) | accepted | Telling a person who looks elsewhere that something new waits |
| [home-screen](home-screen.md) | draft | Install on a home screen or computer |
| [closed-notifications](closed-notifications.md) | accepted | Receiving a wait with all tabs closed |
| [page-notification-choices](page-notification-choices.md) | accepted | Per-item settings and live turn ends |
| [notification-sound](notification-sound.md) | accepted | The sound of a page notification, its switch, and several tabs |
| [bundled-notifications](bundled-notifications.md) | accepted | Dashboard-compatible notifications in the server bundle |
| [faces](faces.md) | draft | Which picture of a persona an agent has, and the tired one |

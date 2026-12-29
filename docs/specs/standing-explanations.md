---
title: Standing explanations
description: Optional standing explanations open from a small mark beside what they explain.
status: draft
last_updated: 2026-12-29
---

# Standing explanations

Keep the desk and dialogs easy to scan by giving optional standing explanations a small mark
beside what they explain.

## Scope

One shared component and the placements in group 1 below are in scope. Existing wording stays
in both locales. The layout of the top bar, folding the other agents' work, notification choices,
and existing control tips stay with their respective features. Requests, stored settings and
permissions keep their current meaning.

## The mark

Use a small question mark in a real button, separate from any control it describes. Give it the
localized name “About {subject}” / “{subject} の説明” and `aria-describedby` pointing at the
explanation. The button is a normal Tab stop with the surface's focus indication. Assistive
technology gets the same text from the button with the explanation closed or open.

Use a native `popover="auto"` inside its owner's DOM, anchored to the button. The browser's top
layer clears the scroller and keeps help above its own modal. Position against a viewport edge
when needed and scroll within the explanation if it is too tall. Put the mark in the existing
space beside the subject, outside other controls' targets. The mark adds zero row height and
moves the adjoining text by zero pixels. [HTML Standard — Popovers](https://html.spec.whatwg.org/multipage/popover.html)

| Input | Behaviour |
| --- | --- |
| Mouse | Open on hover. Keep open over the mark and the explanation, with a short grace period for crossing between them. Allow text selection. Close when the pointer leaves both, unless the explanation is still open by focus or activation. |
| Keyboard | Open on keyboard focus. Enter or Space toggles. Tab and Shift+Tab leave normally and close help opened by the keyboard. The explanation contains plain text and adds zero Tab stops. |
| Touch | A tap on the mark toggles. Tap elsewhere dismisses. Pointer focus during that tap does not count as a second activation. |
| Dismissal | A press outside, another explanation opening, or the host closing or being removed dismisses the explanation. Opening by hover and closing with Escape preserve focus. Outside presses keep their usual focus behaviour. |
| Escape | Handle the first Escape while help is open before the modal can act. Close the top explanation and preserve focus. Suppress repeats of that keypress until keyup. The next separate Escape follows the underlying modal's own rules, including a busy modal. Leave text composition and native controls' active pickers to the browser. |

Retain the same button, explanation and IDs during updates to a still-present section. Status
reports, timestamps and text can change independently, with the help and focus staying in place.

## Inventory

Keys identify the exact paired words in `src/i18n/ja.ts` and `en.ts`. The inventory uses
`6495424` for the client and the `push.*` words in the [closed notifications spec][push].
Group 1 is the entire set moved behind a mark. Group 3 lists effects and warnings; all other
keys belong to group 2 and keep their existing visibility. A key with dynamic content keeps
each of its current conditions.

| 1. On demand | Words and placement |
| --- | --- |
| `desk.ownWords` | “Written by the agents themselves and not checked. After a move, a status line can be about the desk before.” In `Desk`, one mark beside “Status line of NAME” covers the lead's report, panel-only and status-only paths. The fourth path has one mark inside the expanded other agents' section (issue 5). |
| `reports.unchecked` | “Written by the agents themselves and not checked.” One mark for the lobby panels in `Home`, and one for the reports inside the opened archive in `ClosedReports`. Place at the group, independent of the first author's row. |
| `roomActions.countsNote` | “These numbers can change until you confirm.” Beside the preview in `AgentSettings` for a move and `PreviewConfirm` for a desk deletion. The count itself remains visible. |
| `launch.permissionNote` | “This is what is asked for. What applies is what the agent reports after the start.” Beside the permission heading in `LaunchFields`, for start and expanded copy fields. |
| `permission.canBeBehind`, `permission.canAsk` | “This is the last report. It can be behind.” Add “Below you can ask for a change.” where choices are present. Use the mark by the permission heading in `AgentPermission` on the reported-axes path. |
| `permission.modeNotTold` | “Nothing tells whether the agent took a mode that was asked for.” Use the same permission-heading mark on the mode path when the agent reports mode-based permissions. |
| `copy.note` | “It is what the new agents are asked for. What they may do is what they report after the start.” Beside the copy dialog heading. Keep the `copy.asOf` timestamp visible. |

| 2. Existing visibility | Reason and examples |
| --- | --- |
| State, counts, provenance and results | Includes `desk`, `reports`, `panels`, `copy`, `settings`, `permission` and `change` reports, timestamps, pending or stale values, status and draft results, failures and missing or incomplete data. The fixed top bar still shows `connection.*`, `notices.states.*` and waiting counts with their current conditions. |
| Available actions and recovery | `login.intro`, `desk.addressee`, `permission.{choosePermission,chooseWithinLimits,checkReviewer,sendAgain}`, and `later.{hint,withoutWaiting,askAgent}` tell the operator what can be done or how to continue. |
| Context that could look optional | `desks.waitingNote` identifies who belongs in the waiting room. `panels.only` distinguishes a read-only panel from a control. `matters.{nameHint,goalHint,long,control}` and `cards.{several,incomplete}` describe input rules. |
| Labels and existing control tips | Keep labels, placeholders, titles and accessible names in place. This includes `composer.{hint,inside}` (composer keyboard help), `launch.{nameHint,promptHint}` (placeholders) and `desks.hidden` (a changing count). |

| 3. Always visible where applicable | Effect or warning |
| --- | --- |
| Login and lead selection | `login.{keepNote,compare}` give persistence and approval limits. `desk.leadNote` says the choice affects everyone. |
| Launch, restore and permission setting | `launch.{warnOpen,warnUnknown,advisory,modes.*,sandboxes.*,approvals.*,network,networkOn,networkOff,networkUnknown}` and `permission.{onlyIfAllowed,needsNetwork,networkNotKnown}` give permission scope or limits. Keep `launch.restoreHint` in its existing form because Restore may start a new session. |
| Tool permission | `cards.{inputCut,noInput,cannotAllow,remember.*}` explain missing inputs and the extent of a permission. |
| Closing, moving, deleting and ending | `matters.closeWarning`, `roomActions.{counts,deleteNote}`, `launch.{stopNote,stopKeeps,endNote,endKeeps}`, `change.{removeGone,removeStays,removeProcess}`, `agentConversations.notify` and `band.*` describe effects and reversibility. |
| Reset and copy | `deskReset.{conversations,forgets,atWork,checkedOnce,noWayBack}`, `settings.{newLoses,clearLoses,resetKeeps}` and `copy.{twice,dropping,notCopied,notAsked}` explain the reach or effect of the action. |
| Closed notifications | Keep the three consent warnings `push.private` (names on the lock screen and use of a private device), `push.expiry` (about three days), and `push.twice` (duplicate notifications) in the dialog before the switch. `push.always` and `push.warning` also stay visible when applicable. |

[push]: https://github.com/sakuraiyuta/kaoiro-client-ng/blob/0787dd105dc4cda0820f0c74c4c0bd8fc9751f87/docs/specs/closed-notifications.md

## Browser check

A native test page in desktop Chrome 157.0.8103.38 used mouse, keyboard and emulated touch.
The open explanation extended 34 CSS px beyond a 76 px scroller. A mouse drag selected
“The text is written”. Updating the fixture heading kept it open with focus unchanged. The 42 px fixture
row stayed 42 px and the heading moved 0 px. At 360 × 240 the 324 × 100 px explanation flipped
above the mark and tap-to-toggle and outside tap worked. At 359 × 240 a long explanation
was capped at 156 px with 488 px of internal scroll. Chrome's accessibility tree described the
button while the explanation was closed. After hover alone, one unhandled Escape closed both
layers.
With the guard the first press and its repeat sent zero modal `cancel` events, and a second
press closed the modal. Physical Android and TalkBack are implementation checks.

| Verify on the implemented page | Expected |
| --- | --- |
| Desktop and Android Chrome, 360 px and wide, English and Japanese, light and dark | Adjacent item positions and row metrics are unchanged by the mark. The operator's sample shows the heading, time, agent text and mark. Test a long name and a small viewport. |
| Mouse, keyboard, tap, screen reader | Check opening, every dismissal route, selection, and the localized name and full description. The text remains reachable by keyboard and touch in scrolling panes and at viewport edges. Check Android Chrome with TalkBack. |
| Help in a normal and a busy modal | First Escape and its repeats close help alone. Next distinct press follows modal rules. Focus and Tab order stay usable. |
| Reports update, other agents fold, notification settings open | Open help survives a report update. Collapsing its owner removes the help. Group 2/3 state, errors, counts, scope and warnings stay available. |

Estimate 130–185 net source lines across the component, styles, placements and localized
labels, with a cap of 185 net lines. With implementation update `docs/features.md` and the affected desk, report, permission,
launch and settings specs that describe the same text.

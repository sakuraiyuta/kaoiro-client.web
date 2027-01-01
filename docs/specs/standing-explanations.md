---
title: Standing explanations
description: Optional standing explanations open from a small mark beside what they explain.
status: draft
last_updated: 2027-01-01
---

# Standing explanations

Keep the desk and dialogs easy to scan by giving optional standing explanations a small mark
beside what they explain.

## Scope

One shared component and the keys in the group 1 table below are in scope. Keep their wording in
both locales and add only the mark labels and the short source label in the table. The layout of the top bar, folding the other agents' work, notification choices,
and existing control tips stay with their respective features. Requests, stored settings and
permissions keep their current meaning.

## The mark

Use a question mark in a button next to the subject, outside the heading, control, status
or alert it describes. Keep the subject's accessible name. Name the button “About {subject}”
or “{subject} の説明” and point its `aria-describedby` to the same text even when closed.
The mark is a normal Tab stop. On opening any dialog, focus starts where it does today.
In the copy dialog it starts in the desk name field for mouse and keyboard entry alike.

Use a 14 px mark everywhere, drawn 2 px beyond the last character with a 1 px outline and
surface ink. A zero-width end anchor keeps the mark out of line layout. Its 40 × 40 px
target may extend left over plain text or into padding. Beside a clickable heading,
extend the target to the right. Adjacent controls have priority where their targets
meet. The visible circle is always clickable and the focus ring follows the circle.
Text position, row height and horizontal scrolling stay unchanged. Each mark anchors
only to its own subject.

Use a native `popover="auto"` and `popovertarget` within the owner's DOM. The browser handles
toggling by click, tap, Enter and Space, light dismissal, and replacing an open explanation.
Its top layer clears the scroll container. Place the explanation 4 px below the mark
or flip it above, keep it within the viewport and scroll within long text.
Where CSS anchor positioning is unavailable, use a readable
position within the viewport. [HTML Standard — Popovers](https://html.spec.whatwg.org/multipage/popover.html)

| Input | Behaviour |
| --- | --- |
| Mouse | Open on hover. Keep open while over the mark or the explanation and allow selection. Give the pointer 250 ms to cross between them. Close a hover-opened explanation on leaving both. A click pins hover-opened help. Click again, press outside or press Escape to close. Closing help under a stationary pointer leaves it closed. |
| Keyboard | Open on focus arriving by Tab or Shift+Tab. Initial, restored and programmatically placed focus do not open help. Enter and Space toggle it. Help opened by keyboard closes when the mark loses focus. The plain explanation adds zero Tab stops. |
| Touch | Native toggle on activation. Focus placed by a tap does not toggle it again. |
| Outside press | Use native light dismissal. When help is open in a modal, the first outside press dismisses help alone, on the backdrop. The dialog checks whether help was open at pointerdown, before native light dismissal. A press on another help mark opens that explanation through the native control. |
| Escape | Dismiss the explanation before the modal sees the first press. Suppress its repeats until keyup and keep focus in place. A later press follows the modal's existing rules. Leave text composition and active native pickers to the browser. |

A host being removed or another dialog opening dismisses its help. Updating a still-present
subject keeps its mark, open help and focus. The lead's mark moves when its report comes
or goes. Help may close on that change of owner.

## Inventory

Keys identify the exact paired words in `src/i18n/ja.ts` and `en.ts`. The inventory uses
`1846fd4` for the client, including `push.*` for [closed notifications](closed-notifications.md).
Group 1 is the entire set moved behind a mark. Group 3 lists effects and warnings; all other
keys belong to group 2 and keep their existing visibility. A key with dynamic content keeps
each of its current conditions.

| 1. On demand | Place beside | Subject (Japanese / English) |
| --- | --- | --- |
| `desk.ownWords`, lead | “Where it stands” when there is a report, otherwise “Status line of NAME”. Keep time and author visible. | 作業状況 / the status |
| `desk.ownWords`, other agents | To the right of the fold button as its sibling, while expanded, for viewers and operators. | ほかのエージェントの作業状況 / what the others say |
| `reports.unchecked` | Leave “エージェントの記入” / “Written by the agents” in the lobby panel group, in the [reports of all desks](reports-of-all-desks.md) and inside opened archived reports. Put the mark just after this label. | エージェントの記入 / what the agents wrote |
| `roomActions.countsNote` | At the end of the visible move or delete counts, outside their status or alert. | 件数 / the numbers |
| `launch.permissionNote` | The permission heading in start and expanded copy fields. | 権限 / the permission |
| `permission.canBeBehind`, `permission.canAsk`, `permission.modeNotTold` | One mark by the settings permission heading. Use the words for the current mode or reported axes. Include `canAsk` when choices are present. | 権限 / the permission |
| `copy.note` | After the visible `copy.asOf` in the copy dialog. The whole timestamp string stays visible. | 引き継ぐ設定 / the copied settings |
| `deliverySetting.help` | Beside the heading in [Delivery during a turn](delivery-policy.md). | 作業中の配達 / delivery during a turn |
| `sessionEvents.note` | Beside Agent ID in the [session event lookup](session-history.md#reading-events) at the foot of the page. | セッションの出来事 / session events |
| `notices.soundNote` | To the right of the switch of the [sound](notification-sound.md) in the [Notification items dialog](page-notification-choices.md), as the sibling of the box around that switch. | 通知音 / the sound |
| `talk.delivery.note` | To the right of the [messages filter](delivery-results.md) as its sibling, only while checked. | 配達の印 / delivery marks |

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

In the same Chrome, the overlaid mark on the client at `1846fd4` and 360 px gave 0 px of
height or text shift. Japanese names of 13, 31 and 49 characters, English names of 21 and
51 characters, and the settings permission heading in both languages all passed. The extra
full-line English case with 19.22 px of room crossed the paper edge by 2.78 px with a 20 px
mark. The 14 px mark left 3.22 px. The open fold button kept a 2 px gap from help in both
languages. The 1 px mark outline on paper had 15.25:1 light and 11.04:1 dark contrast.

| Verify on the implemented page | Expected |
| --- | --- |
| Desktop and Android Chrome, 360, 390, 640, 641, 901 and 1280 px, both languages and schemes | Check text and row geometry, long names, settings and counts, the adjacent persona detail “i” and the edges of adjacent targets. Check the outline and contrast. Each visible circle is clickable. No added horizontal scroll. |
| Mouse, keyboard, tap and TalkBack | Check the 250 ms crossing, selection, native toggling and fallback placement. The closed mark has its full description. Names of headings and dialogs are unchanged. |
| Copy and other dialogs opened by mouse or keyboard | Focus starts at the previous control or title, and in Copy at the desk name. Only Tab or Shift+Tab into help opens it by focus. |
| Normal or busy modal with help open | The first outside press or Escape dismisses help alone. Escape repeats leave the modal open. Check a second press, a different mark, and a newly opened dialog. |
| Same lead updates; report arrives or goes; other-agent fold opens for operator and viewer | Stable marks keep focus and open state. Moving the lead mark may close help. The fold's mark is present only while expanded. |
| Exact set of words behind marks | Across both languages and all placements, compare the rendered help keys with all keys in the group 1 table. Including any group 2 or 3 key fails the check. |

Budget at most 230 net source lines. On implementation update `docs/features.md`
and these specs: `desk-sheet.md`, `panels.md`, `team-work.md`, `agent-permissions.md`,
`agent-settings.md`, `starting-agents.md`, `copying-a-team.md` and `moving-around.md`. Preserve attribution and
time. In `panels.md` specify the report or status heading that owns the lead's note. In
`moving-around.md` record the first outside press and Escape rules for help above a modal.

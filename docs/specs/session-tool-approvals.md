---
title: Remembering a tool approval for the session
description: How an operator reads and accepts a session approval on a tool card.
status: draft
last_updated: 2026-12-29
related_specs: [first-release, connection, phone-layout]
---

# Remembering a tool approval for the session

An operator can approve a tool call and the full set of calls described by the
agent's offer for the rest of its session. This is a Class L change. It adds an
operator action, extends the approval client's use of the wire protocol, and
touches the tool authorization boundary. The existing channel and reply guard
handle competing answers. There are no new dependencies, storage schemas,
release steps, or shared test harness changes.

Use the [permission request contract][contract], [ADR-0094][adr], and
[tool authorization reference][authorization] from kaoiro v2026.12.29.1. Use its
bundled dashboard's validation, explanation, and explicit confirmation. Add the
choice to the shared tool card where the operator already answers. This keeps
the existing navigation, operator check, and request handling in one place. The
wrapper owns matching, grant lifetime, and session updates. Grants survive
another turn, interruption, and compaction. Resetting the session or
restarting the wrapper, including resume, clears the rules. The client has
no grant list or individual withdrawal control.

## Entry points on the design base

The paths and lines here refer to ng at commit
`eaf7452e0238d3324d177347338620df540aac69`.

| Place | How the operator reaches a permission |
| --- | --- |
| Waiting list | The global waiting link opens Home (`src/ui/Bar.svelte:106`). Home draws the list at `src/ui/Home.svelte:70`. Its row puts the card in the workspace at `src/ui/WaitingList.svelte:104`. |
| Desk | The desk filters the same list by room at `src/ui/Desk.svelte:56` and uses the same row at `src/ui/Desk.svelte:205`. |
| Conversation | The agent panel shows the transcript and composer at `src/ui/AgentPanel.svelte:129`. It has no permission card entry. The permission dialog links to the conversation at `src/ui/CardDialog.svelte:89`. |

`src/ui/Root.svelte:55` mounts the operator-only dialog. The dialog renders
`PermissionCard` at `src/ui/CardDialog.svelte:86`. The card is built from
`ext.pending_permission` at `src/ui/waiting.ts:181`, using the request ID,
tool name, timestamp, input, and truncation flag. A notification payload alone
creates no card. `PermissionCard.svelte:46` invokes
`Workspace.decide` (`src/workspace.svelte.ts:163`), which sends
`permission_decision` with `agent_id`, `request_id`, `allow`, and an optional
remark as `message`. Keep ng's rule requiring the complete input for Allow.

## Reading the offer

On both snapshots and live envelopes, validate the optional
`ext.pending_permission.remember` in one parser under `src/protocol/` used by
the common envelope entry. Give the card only the parsed offer. The extension
record always wins over `permission_request.payload`, including when the
extension has no offer, has a malformed offer, or marks the input as truncated.
An offer in a notification payload cannot enable or restore the choice.
The valid extension offer itself advertises support. With an older wrapper
or an engine that omits it, the ordinary permission card is sufficient.

Apply these checks to the entire offer, as the [dashboard parser][parser] does.

- The offer is an object with exactly `id`, `scope`, and `allows`.
  `id` is a hyphenated UUID in 8-4-4-4-12 ASCII hex form, case-insensitive.
  `scope` must be `session`. `allows` is an array of 1 through 5 items.
- Each item is an object. Its complete key set is `tool`, `match`, and,
  for the four value-bearing pairs below, `value`. Only `WebSearch/any`
  requires the `value` key to be absent. Unknown pairs and any extra field
  anywhere in the offer invalidate it.
- A value must be a string with non-whitespace content, at most 500 Unicode
  code points, and no characters in categories Cc, Cf, Zl, or Zp. Check for
  content without changing the string that is shown.
- Count UTF-8 bytes of the complete offer after standard JSON serialization
  without indentation. Accept at most 2,048 bytes, including all JSON syntax
  and escaping. Measure before projecting any fields for display.
- A truncated request has no usable offer. A request without complete
  displayable input has no session choice under ng's existing approval rule.

| Tool | Match | Additional value check |
| --- | --- | --- |
| `Bash` | `exact`, `prefix` | Contains no `*`. |
| `Read` | `directory` | Starts with `/`, differs from `/`, and contains no backslash, star, question mark, brace, or square bracket. |
| `WebFetch` | `domain` | Contains only ASCII letters, digits, dots, and hyphens. |
| `WebSearch` | `any` | The value key is absent. |

If any check fails, omit the entire session choice and all of its text.
Ordinary Allow and Deny follow the existing card rules. The client checks
what it can faithfully describe. The wrapper checks the engine's suggestions,
host paths, and the live offer before building a session update.

## Reading and confirming the choice

Show an unchecked checkbox and the complete explanation together, before the
operator selects it. Associate the explanation with the checkbox for assistive
technology. Show each grant in order. Render values as literal code text with
all whitespace preserved, wrapping even unbroken strings. Keep the full
explanation and both action buttons reachable by scrolling inside the
existing dialog in a 360 CSS pixel viewport, with keyboard and touch. Checking
the box changes the Allow label. Pressing Allow is the separate confirmation.
Deny remains available whenever the ordinary card can be answered.

Use the dashboard's English and Japanese copy for the offer and ng's existing
copy for the ordinary buttons. The last row supplements ng's existing notice
only after an unconfirmed session approval. Angle-bracketed `<value>` marks
the code text insertion.

| Part | English | Japanese |
| --- | --- | --- |
| Checkbox | Do not ask again in this session | この session では次から聞かない |
| Allow when checked | Allow and do not ask again | 許可して、次から聞かない |
| Allow when unchecked / Deny | Allow this once / Deny | 今回だけ許可 / 許可しない |
| Agents | Applies to this agent and all of its helper agents. | この agent と、その手伝いの agent の全部に効きます。 |
| Independent items | Each item below is allowed on its own. | 下の項目は、1 つずつ別に許可されます。 |
| Any Bash item | Also applies to Monitor, and when the command is part of a longer line. | Monitor にも、長い命令の一部として現れた時にも効きます。 |
| Any Bash item | Input given to the command (a here-document or a pipe) is not limited, even when it is a program. | 渡す入力 (ヒアドキュメントや pipe) の中身は、プログラムの時も限定しません。 |
| Bash exact | This command: `<value>` | この命令: `<value>` |
| Bash prefix | Commands that begin with `<value>`, whatever follows | `<value>` で始まる命令 (後ろに何が付いても) |
| Read directory | Reading anything under `<value>`, also with commands such as cat | `<value>` の下を読む事 (cat などの命令でも) |
| WebFetch domain | Fetching pages on `<value>` | `<value>` の page を取得する事 |
| WebSearch any | Every web search | Web 検索の全部 |
| Unconfirmed session approval | The session approval may already be in effect. | このセッションの許可はすでに有効になっている可能性があります。 |

The Bash explanation describes the matching command within the line. Other
commands remain subject to their own rules. An exact grant covers the specified
arguments. Claude Code decides how it recognizes command parts.

## Answering and clearing the selection

Keep selection in the open card, for its displayed agent, request, offer
content, and live connection. Clear it on leaving or closing that card,
changing the current request or its content, losing knowledge that it is
current, changing sessions, reconnecting, losing the operator view, or
starting a send. A return to the same request starts unchecked, including a
return after a newer pending request. Repeated reports of the same live
request alone do not clear a selection.

When Allow is pressed with the choice checked, compare the displayed card,
including the entire offer, to the current answerable request. If it still
matches, send one `permission_decision` with `allow: true` and
`remember: "<offer UUID>"`. Get the ID from the parsed current offer and
preserve it verbatim. Do not send rules, destinations, or offer values.
Use the existing live request check and shared in-flight guard. If the
selection is stale at confirmation, send nothing. A click on unchecked
Allow or on Deny omits `remember`
entirely. A click that only changes the checkbox sends nothing.

| Event | What the operator sees and can do |
| --- | --- |
| Reconnect | The selection clears even if the same request returns. Sending is disabled until the authoritative live state says the displayed card is still current. |
| Refusal or no reply | Keep ng's existing status. If the same card is live and answerable, the button has returned to ordinary Allow. Pressing it now sends a one-time approval unless the operator selects the checkbox again. No automatic resend. |
| No reply after sending the offer ID | Also say that the session approval may already be in effect. The base notice covers delivery, but the cleared checkbox and one-time retry label alone cannot convey possible longer-lived effects. Keep a boolean on the existing reply outcome for this notice. |
| Relay acknowledged | Show the existing passed-on status. A relay acknowledgement confirms neither acceptance nor a grant. The first valid answer is settled at the wrapper. |
| Answered elsewhere, cancelled, or replaced | When live state shows that the displayed request ended or changed, clear the selection and disable its actions. Keep the existing card status. Avoid attributing the outcome to a person or concluding that the grant took effect. |

Reuse the client operator check at the card entry and confirmation. A
viewer sees neither the offer nor its values, including after a role loss.
The [server's viewer projection][viewer] also removes the pending extension
and permission payload. Keep offer values out of notifications, history,
and persisted client state.

## Verification before implementation review

Use the ordinary snapshot and live-envelope reducers and the shared card
and request entry points. Use local fixtures and a real browser for layout.
The published client and production service are outside the test scope.

| Area | Positive cases and negative controls |
| --- | --- |
| Protocol | Exercise all five accepted pairs, absent offer, and live and reconnect snapshots. Hold the base permission valid and vary UUID, scope, count (0 and 6), array/item shape, exact field sets, tool/match, value type/presence, whitespace-only value, and each prohibited character category. Include truncated and missing input. Assert that each invalid offer leaves the base decision reachable according to its input. |
| Text and size | Check 500 versus 501 Unicode code points with an astral character, spaces, and a value with JSON-escaped characters. Independently test 2,048 versus 2,049 serialized UTF-8 bytes using Japanese text, with each value under the code-point limit. The text and byte cases fit their other limits so a wrong check cannot pass by accident. |
| Authority and roles | Supply differing valid IDs in notification and extension, then an absent or invalid extension offer with a valid notification offer. Exercise a viewer projection, plus a viewer UI fixture carrying operator-shaped state to test the UI check independently. Test role loss with an open checked card. Look for the literal sentinel values and assert that no decision is issued from the viewer UI. |
| Decision and races | Through the real card action assert exact outgoing bodies and counts for checked Allow, unchecked Allow, Deny while checked, and checking without confirmation. Cover double click, refusal, no reply and retry, relay acknowledgement, agent or request change, same-ID changed offer, A to B to A, same request after reconnect, and another operator settling before the click. An old checked card may never send an ID for the current card. Pin the added status text to unconfirmed session approval only. |
| Layout and language | Open through Home and the desk. At 360 × 575 CSS px in a real browser, use a five-item offer with a 500-code-point value within 2 KiB. Try a long unbroken value, repeated spaces, and a shorter viewport. Read the explanation before selection and reach both buttons with touch or equivalent scrolling and with keyboard. Check both locales and the changed button label. The offer exceeding 2 KiB is a separate fixture. |

Temporarily remove each approval guard and the new test wiring in the
implementation phase to check that the corresponding test fails through the
same entry. Restore the candidate and run the normal verification.

## Implementation footprint

Estimated source diff is 125–175 lines added and 10–20 deleted across the
protocol parser and types, card model, permission card and dialog, workspace
decision, and both locales. Reuse the existing dialog and reply tracking,
with no new dependency or shared fixture/harness change. Estimated test diff
is 160–230 added lines in protocol and card tests, plus the real-browser
layout observation. Independent design review precedes implementation.

At implementation, update [Features](../features.md) and the existing
permission paragraph in [First release](first-release.md) to reference this
spec. Update the [spec index](README.md) when the feature is accepted and built.
The draft uses its own file to keep it independent of the concurrent desk
changes to those indexes.

[contract]: https://github.com/sakuraiyuta/kaoiro/blob/e150079fc15832358f4587f71cc4ad464ac41f5f/docs/reference/protocol/permission-requests.md#remembering-a-tool-approval
[adr]: https://github.com/sakuraiyuta/kaoiro/blob/e150079fc15832358f4587f71cc4ad464ac41f5f/docs/adr/0094-session-tool-approvals.md
[authorization]: https://github.com/sakuraiyuta/kaoiro/blob/e150079fc15832358f4587f71cc4ad464ac41f5f/docs/reference/security/tool-authorization.md#tool-authorization--canusetool--permissionbroker
[parser]: https://github.com/sakuraiyuta/kaoiro/blob/e150079fc15832358f4587f71cc4ad464ac41f5f/dashboard/src/lib/protocol.ts#L219-L274
[viewer]: https://github.com/sakuraiyuta/kaoiro/blob/e150079fc15832358f4587f71cc4ad464ac41f5f/server/lib/kaoiro_server_web/viewer_agent_projection.ex#L12-L28

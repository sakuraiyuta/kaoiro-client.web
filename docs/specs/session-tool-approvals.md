---
title: Remembering a tool approval for the session
description: How an operator reads and accepts a session approval on a tool card.
status: accepted
last_updated: 2027-01-01
related_specs: [first-release, connection, phone-layout]
---

# Remembering a tool approval for the session

An operator can approve a tool call and the full set of calls described by the
agent's offer for the rest of its session. The operator opens the same
permission card from the global waiting list or the desk's waiting list.
The conversation has no permission card entry.

The [permission request contract][contract], [ADR-0094][adr], and
[tool authorization reference][authorization] describe the wrapper's rules.
Grants survive another turn, interruption, and compaction. Resetting the
session or restarting the wrapper, including resume, clears the rules. The
client has no grant list or individual withdrawal control.

## Reading the offer

`permissionOf` uses one function in `src/protocol/` to read and validate
`ext.pending_permission.remember` from snapshots and live envelopes. The
extension record always wins over `permission_request.payload`, including when
it has no offer, has a malformed offer, or marks the input as truncated.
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
  and escaping.
- Read the offer only when `truncated` is absent or `false` and the input
  is complete and displayable. Ordinary approval uses its existing check.
  A request that is [allowed unseen](conversation-cards.md#allowing-a-request-without-seeing-what-it-would-do)
  never has the choice, also not after the statement.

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

After the optional remark, place the checkbox, the full explanation, and
then the Allow and Deny buttons in that order. Associate the explanation with
the checkbox for assistive technology. The whole explanation is visible before
a selection. Show each grant in order. Render values
as literal code text, preserving whitespace and wrapping even unbroken
strings. Show values left to right in character order. Keep the explanation
and values expanded in the dialog's scroll area, with both buttons in the
flow. The full explanation and both actions are reachable
by keyboard and touch at 360 CSS pixels wide. Checking the box changes the
Allow label. Both buttons keep the same visual treatment. Pressing Allow
is the separate confirmation.

Use the dashboard's English copy for the offer and kaoiro-client.web's existing copy for the
ordinary buttons. The last row is kaoiro-client.web's notice for a session approval whose
outcome is unknown. `<value>` marks the code text insertion.

| Part | English | Japanese |
| --- | --- | --- |
| Checkbox | Do not ask again in this session | このセッションでは次から聞かない |
| Allow when checked | Allow and do not ask again | 許可して、次から聞かない |
| Allow when unchecked / Deny | Allow this once / Deny | 今回だけ許可 / 許可しない |
| Agents | Applies to this agent and all of its helper agents. | このエージェントと、その補助のエージェントすべてに適用されます。 |
| Independent items | Each item below is allowed on its own. | 以下の項目は、それぞれ単独でも許可されます。 |
| Any Bash item (Monitor) | Also applies to Monitor, and when the command is part of a longer line. | Monitor で実行する場合や、長いコマンドの一部に含まれる場合にも適用されます。 |
| Any Bash item (input) | Input given to the command (a here-document or a pipe) is not limited, even when it is a program. | コマンドに渡す入力 (ヒアドキュメントやパイプ) の内容は、プログラムであっても制限されません。 |
| Bash exact | This command: `<value>` | このコマンド: `<value>` |
| Bash prefix | Commands that begin with `<value>`, whatever follows | `<value>` で始まるコマンド (後に何が続いても) |
| Read directory | Reading anything under `<value>`, also with commands such as cat | `<value>` 以下の読み取り (cat などのコマンドを含む) |
| WebFetch domain | Fetching pages on `<value>` | `<value>` のページの取得 |
| WebSearch any | Every web search | すべての Web 検索 |
| Unconfirmed session approval | The session approval may already be in effect. To clear it, start a new session. | このセッションの許可は、すでに有効になっているかもしれません。取り消すには、新しいセッションを開始してください。 |

The Bash explanation describes the matching command within the line. Other
commands remain subject to their own rules. An exact grant covers the specified
arguments. Claude Code decides how it recognizes command parts.

## Answering the request

The checkbox can be changed only while Allow and Deny can be pressed. It
starts unchecked each time the card is opened and each time it becomes
answerable. During sending and
after a relay acknowledgement, the submitted selection and button label
remain visible and disabled. If the card becomes answerable after refusal
or no reply, pressing Allow now approves once unless the operator selects
the checkbox again. Each attempt requires an explicit action.

The offer is part of the `Card` content. An offer change alone makes the
open card stale even under the same request ID. All actions on that card,
including ordinary Allow and Deny, then send nothing. Reopening shows the
current card with an unchecked choice. The old card's remark stays with it. The
existing `requestKey` guard prevents a second answer while one is sending
or has been passed on, including across content changes.

On checked Allow for a current card, send one `permission_decision` with
`allow: true` and `remember: "<offer UUID>"`. Use the current parsed offer's
ID verbatim. The ID is the only offer field sent. Keep the ordinary request
fields, including any allowed remark. Unchecked Allow and Deny omit
`remember` entirely. Changing the checkbox alone sends nothing.

Keep the existing card status on a refusal, no reply, relay acknowledgement
or request end. A relay acknowledgement indicates that the answer was passed
on. The wrapper settles only the first valid answer. When a session approval
ends without a reply, record that fact for the `requestKey` until the login
ends. The record stays in memory. Keep showing the
notice while that fact is recorded for the displayed request, through later
attempts, their outcomes, request end and reopening. A later answer says
nothing about whether the earlier session approval took effect.

Only an operator can open the card. Viewers see neither the offer nor its
values, including after role loss. The [server's viewer projection][viewer]
removes the pending extension and permission payload. Offer values stay out
of notifications, history, and persistent client state.

## Checked

Acceptance checks use normal client entry points and local
fixtures. Layout checks use a browser.

| Area | Cases |
| --- | --- |
| Offer | Use the contract's JSON example unchanged for one item, and accept five items covering the five pairs. Reject 0 and 6 items, wrong UUID, scope, shape, fields, pairs, value type or presence, whitespace-only values, and each prohibited Unicode category. Reject each additional value check: `*` in Bash, `/`, a relative path and each listed character in Read, and any other character in WebFetch. Check absent, false, true, and malformed truncation flags and missing input. Failure hides the entire offer while ordinary actions follow their input rules. |
| Limits | Use 500 and 501 code points with an astral character. Test 2,048 and 2,049 bytes of serialized JSON independently with Japanese text and an escaped quotation mark, keeping each value under the character limit. |
| Authority and roles | Use differing IDs in the notification and the extension, including an absent or invalid extension offer, on live and reconnect paths. Assert that the extension alone determines the card. Exercise server-projected viewer state, a viewer UI given operator-shaped state, and loss of the operator view with a checked card. Neither controls nor literal values are visible and no decision is sent. |
| Decision | Compare exact bodies and counts for checked and unchecked Allow, checked Deny, checkbox alone, and double click. Cover refusal, no reply, relay, settlement elsewhere, A to B to A, and reconnect. Check disabled controls offline and during send by inspecting `disabled` or clicking in a real browser. After relay the disabled choice and label show what went out. When answerable again the card starts unchecked. Select, then close and reopen the same card, and lose and regain the operator view. Confirm the card stays closed after regaining the role. Open it from the list and check that the box is unchecked. On a same-ID offer change, all actions on the old card are disabled, with no payload, while reopening shows current content and an empty remark. |
| Unknown outcome | After an unconfirmed session approval, attempt either once-only Allow or Deny. For each, check that the notice remains while sending and after each of relay acknowledgement, refusal, or no reply. It also survives reopen and request end on the open card. A once-only approval without a reply never introduces the notice. A session approval that is refused or passed on introduces no notice. The next request of the same agent shows none. |
| Layout and language | Open from both waiting lists. At 360 × 575 CSS px and at a shorter height, use five items with a 500-code-point value within 2 KiB. Include an unbroken string, repeated spaces, and a path containing right-to-left characters. In both languages, verify the explanation appears in full before the two controls, neither control is fixed, and both are reachable by keyboard and touch. While the box is unchecked, compare the whole explanation for each of the five pairs. The two Bash lines appear only with a Bash item. Check the label change with selection. The two buttons look the same, also when the box is checked. |

[contract]: https://github.com/sakuraiyuta/kaoiro/blob/e150079fc15832358f4587f71cc4ad464ac41f5f/docs/reference/protocol/permission-requests.md#remembering-a-tool-approval
[adr]: https://github.com/sakuraiyuta/kaoiro/blob/e150079fc15832358f4587f71cc4ad464ac41f5f/docs/adr/0094-session-tool-approvals.md
[authorization]: https://github.com/sakuraiyuta/kaoiro/blob/e150079fc15832358f4587f71cc4ad464ac41f5f/docs/reference/security/tool-authorization.md#tool-authorization--canusetool--permissionbroker
[parser]: https://github.com/sakuraiyuta/kaoiro/blob/e150079fc15832358f4587f71cc4ad464ac41f5f/dashboard/src/lib/protocol.ts#L219-L274
[viewer]: https://github.com/sakuraiyuta/kaoiro/blob/e150079fc15832358f4587f71cc4ad464ac41f5f/server/lib/kaoiro_server_web/viewer_agent_projection.ex#L12-L28

---
title: Users and their names
description: Listing registered users and changing a display name.
status: accepted
last_updated: 2027-01-01
related_specs: [connected-clients, connection, changing-agents]
---

# Users and their names

An operator or admin can rename **any listed user**, including themselves.
The server has no self-only rule. This changes only a display name.
It gives no access, changes no role and does not [rename an agent](changing-agents.md).

## Where

Put Users after [Connected clients](connected-clients.md) at the foot of
each signed-in page, wrapping at 360 px. The dashboard puts it in Settings.
This client has no general settings page and both lists are rarely needed.
Use the same wide Dialog at 1440 and 360 px. Focus its heading. Show Refresh,
the time of the last successful read, the list and Close. One row per user,
in server order, with name, role, id and Rename. Show the full id as wrapping
text where the dashboard uses eight characters and a tooltip. On a phone
even two identical names must be distinguishable. Stack controls below.

## Reading

[Operator access](connection.md#roles-and-capabilities) on this login and
`action_marker: "v1"` gate the button and dialog independently of the
client list. Recheck before any request. A viewer gets neither. On logout,
user change or loss of access discard rows, edits, results and late replies.

- [List users](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/docs/reference/protocol/channels.md#L99-L104) by `request("list_users", {})`.
  [The channel](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server_web/channels/agents_channel.ex#L2179-L2219) gets `version: "0"` from the client.
  [The registry](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server/users.ex#L278-L323) lists known users with a role that
  resolves now. This is neither presence nor the entire access list.
- Require a `users` array. Read `id` (1 to 256 ASCII letters, digits,
  dots, underscores or hyphens), `kind: "user"`, string `display_name`
  and `role` (viewer, operator or admin). Accept even an empty or overlong
  existing name for repair. Render as text. Omit malformed rows and all
  copies of duplicate ids with a warning. Only a complete empty list says
  No users. No guess about which row is the person here.
- Read on opening, Refresh, every live reconnect while open and after
  either acceptance or refusal. No broadcast or polling. Only the latest
  read for this opening and connection counts. Keep dated rows during
  refresh, disable saving. On failure, timeout or disconnect drop rows
  and say so. Refresh retries a failed read without a reconnect.

## Changing a name

Rename opens one inline editor by full id, initialized from that row.
While editing, disable other Rename buttons. Close and Escape cancel
an unsent edit and close the window. Return focus to Users on close.
Save and Cancel sit beside the field. A click outside cannot discard a
draft. Cancel leaves the list open. Keep the draft through resizing,
refresh and reconnect. The dashboard drops it on reconnect. Show the
latest name beside the draft so the operator can compare them and save
without starting over. If the user disappears from the list, disable Save.

Save sends `rename_user` once by [change()](connection.md#requests),
with `user_id` and `display_name`. Require a live, current row. Trim the
input before checking it is nonempty and differs from the current name.
The server [trims and validates](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server_web/channels/agents_channel.ex#L3315-L3341)
against [64 graphemes and no ASCII controls or DEL](https://github.com/sakuraiyuta/kaoiro/blob/5c7de049993066beb2a6a3ecc5a3b4365e2d67f0/server/lib/kaoiro_server_web/channels/agents_channel.ex#L305-L312).
Never impose the agent byte limit or an HTML limit of 64 UTF-16 units.
There is no expected revision. An unseen concurrent save can win in either
order. Say so before Save. Freeze editing, refreshing and dismissal while
saving. Invalidate earlier reads.

- On `ok` end the edit, report success and read the list again. Show the
  name from the list even if it differs from the one submitted.
- On refusal keep the draft, show the reason and read again. Use Invalid
  for `invalid_name` and Missing for `unknown_user`. A corrected
  name needs a fresh Save.
- On timeout or loss of the reply, `change()` reports an unconfirmed save
  and reconnects. Keep the note, submitted text and id until dismissal,
  even if the name now matches. Require a new Rename after dismissal.
  No automatic repeat.

## Words

Reuse Refresh, Loading, Save, Cancel, Close, connection and refusal text.

| Use | English | Japanese |
| --- | --- | --- |
| Button and heading | Users | 利用者 |
| Note | Registered users as of {time}. | {time} に取得した登録利用者です。 |
| Roles | Viewer / Operator / Admin | 閲覧者 / 操作者 / 管理者 |
| Empty / partial | No users. / Some entries could not be read. | 利用者はいません。 / 一部の利用者を表示できません。 |
| Read failure | Could not load users. | 利用者を取得できませんでした。 |
| Action / field | Rename / Display name for {id} | 名前を変更 / {id} の表示名 |
| Warning | Saving can overwrite a change on another page. | 別の画面での変更を上書きすることがあります。 |
| Invalid (`invalid_name`) | Use 1 to 64 characters without controls. | 制御文字を除いて 1〜64 文字で入力してください。 |
| Missing (`unknown_user`) | User not found. | 利用者が見つかりません。 |
| Result | Saved. / Save not confirmed. Check the list. | 保存しました。 / 保存を確認できません。一覧を確かめてください。 |
| Current name | Current name: {name} | 現在の名前: {name} |
| Sent, in the note | Sent: "{name}" for {id}. | 送信した内容: 「{name}」 ({id}) |
| Dismiss the note | Close this note | このお知らせを閉じる |

## Checks and landing

One change (about 175 lines of source including words, 170 of tests and
25 of docs). Update the user settings exclusion in first-release. Check
keyboard and focus at both widths in both languages and use two operator pages.

| Check | Negative control |
| --- | --- |
| Viewer, admin renaming another operator, same name and id prefix, malformed or revoked row, empty name, markup | Gate on self or client list, target by position or hide an invalid old name |
| Blank, unchanged after trimming, controls, 64 and 65 graphemes including joined emoji over 256 bytes | Compare before trimming, apply the agent limit or count UTF-16 units |
| External rename during reconnect, then missing target | Lose the draft or warning, force Cancel or allow saving a missing user |
| Refresh out of order, failed refresh after success, refusal, disconnect during Save, demotion | Take the name from the save reply, retry or let an old reply reopen an edit |

---
title: Why Start is unavailable
description: The first blocking choice in the single-agent dialog.
status: accepted
last_updated: 2027-01-01
related_specs: [starting-agents, continuing-sessions]
---

# Why Start is unavailable

**Purpose.** Show the first thing that prevents an operator from starting
an agent in **Start an agent**.
[Issue 75](https://github.com/sakuraiyuta/kaoiro-client.web/issues/75)
shows the case with two engines and neither chosen.

Check the connection first. If it is not live, show the existing
`not_connected` message. Then check readiness in form order: host, persona,
directory, engine, saved session when continuing, model, effort,
permission and desk. Within permission, follow the order of the
displayed controls. At each field consider whether its value is
available, its available choices and its current value before looking at
the next field. A missing prerequisite takes precedence over fields
which depend on it.

Use the existing host-list, disconnected-host, no-engine and unsupported
session messages (`hostsUnknown`, `noHosts`, `hostUnsure`, `noEngine`
and `past.unsupported`). Reuse the existing invalid-choice
and saved-session explanations where they apply. For a missing choice
with options, reuse the team-copy `copy.missing` text with the first
blocking field's visible label. For a field with no choices and no existing
explanation, say “No choices are available for {field}.” /
「{field}」に選べる項目がありません。

Use a single polite status explanation for the first blocking field.
An existing inline explanation can be that status. Refer to its id from
the disabled **Start** button where possible. Keep focus and avoid a
second announcement of the same reason. When sending, keep the existing
progress label. When ready, clear the disabled reason. Keep the native
disabled behavior and the existing readiness guard, defaults and
requests. An engine is still unselected when more than one is offered.
Both builds use this dialog. When no saved session is selected, name that
field; the session list itself explains an empty list, a pending read or a
failed read.

## Checks and documentation

Test a lost connection with missing fields, one and two engines,
a missing choice above an invalid one, a
partially reported host list, an engine list with no choices, a withdrawn
model, and an unsupported or occupied saved session.
Check one accessible announcement, clearing it when ready and no outgoing
start request while disabled. Removing Engine from the candidate reasons
must fail the two-engine test.

At implementation, link this reason from [Features](../features.md) and
update the English and Japanese **Start, restore and end agents** guide in
[PR 47](https://github.com/sakuraiyuta/kaoiro-client.web/pull/47). The
guide gives the reason in words. Its pictures `site-start-en.png` and
`site-start-ja.png` show every field chosen, with the model and permission.

Estimate for code, copy, tests and documentation: +45–70 / −0–8 lines,
excluding screenshots.

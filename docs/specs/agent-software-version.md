---
title: Version of the agent software
description: One line in the settings of an agent with the version of the kaoiro part that runs it.
status: accepted
last_updated: 2027-01-01
related_specs: [agent-settings, connection]
---

# Version of the agent software

Each agent runs through a part of kaoiro on its host, the wrapper. After an update an agent keeps the old one until it is
started again. An operator can see which version an agent has.

The bundled dashboard is the model (kaoiro `11606031`, `AgentDetail.svelte`). The contract is `wrapper_build_info` in the
[channels](https://github.com/sakuraiyuta/kaoiro/blob/11606031a290a47b60bcc7c894b785db3f836b21/docs/reference/protocol/channels.md).

## The line

It stands in [the settings of the agent](agent-settings.md), at every width, as the last line of the window, small and
grey: "Agent software: v2026.12.31.1 / main / 1160603".

- The parts are the version, the branch and the first seven characters of the revision, as in the bundled dashboard. The
  version has a "v" in front unless it is `untagged`. A part that is missing or `unknown` is left out.
- **Without a known part there is no line**, and nothing says that it is missing: not received, the list was cut, the
  agent is not connected, or every part is unknown.
- Only operators get it from the server, and only they have the settings, which close when the role is lost.
- It is not compared with the version of the server. A difference is usual and asks for nothing.

## What is kept

The first list has `builds` by agent. A later event has `agent_id` and the parts, or `cleared: true` when the agent went
away. An entry needs a text `build_version` and a text `build_revision`; a `build_branch` that is not a text is left out. A
broken entry is dropped and counted, as [every malformed row](connection.md#state). A new connection starts empty, and
the deletion of an agent removes its entry.

## Words

| English | Japanese |
|---------|----------|
| Agent software: {version} | エージェントの部品の版: {version} |

## Differences from the bundled dashboard

| | Bundled dashboard | This client | Why |
|---|---|---|---|
| Name | wrapper | Agent software | The person need not know the word |
| A part that is unknown | "unknown" | Left out | It says nothing |

## Checked

| Area | Cases | Negative control |
|------|-------|------------------|
| Line | All parts, no branch, `untagged`, everything unknown, a branch of 256 characters at 360 pixels | Show "unknown" |
| Events | List, change, `cleared`, a broken entry, an agent that is not in a cut list, a new connection, an event that comes after the deletion | Keep the entry after `cleared`; leave the entries out of the deletion |
| Who | Operator, viewer, role lost with the window open | Put the line where a viewer has it |

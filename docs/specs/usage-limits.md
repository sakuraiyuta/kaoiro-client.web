---
title: Usage limits
description: How much of the limits of its account an agent has used, on its page and on its seat.
status: draft
last_updated: 2026-12-28
related_adrs: [5]
related_specs: [desk, phone-layout]
---

# Usage limits

An agent stops when the account it runs on has used up a limit. The person who hands out work wants to see
that coming. The operator decided on 2026-12-28 to show the limits as the bundled dashboard does, **always on
the page of an agent, and on its seat only when one is used up or nearly used up**. The dashboard draws them on
every card; a seat is too small for that.

The server sends what is needed already: `ext.rate_limits` in the state of an agent, a map from a window to
`{ status?, utilization?, resets_at? }`. Nothing is asked for.

**Who sees them.** An operator, for an agent that is connected. A viewer gets no `ext`, and the server drops the
last numbers of an agent when it disconnects. In both cases there is no line, no "nothing reported yet" and no
mark, at any width and in any place.

## Not included

- A mark on the list of desks, a sum for an account, a forecast, and a notification.
- Asking the server or the agent for newer numbers, and keeping the numbers of an agent that went away.

## What is read

Which windows are shown, and how, is taken from the bundled dashboard (kaoiro `c62a6f8d`, `buildRateRows` in
`dashboard/src/lib/AgentDetail.svelte`, the bars of `AgentCard.svelte`, and `scopedWeeklyWindows` in
`dashboard/src/lib/protocol.ts`). In this order:

| Key | Shown as | On the page if it is missing | Can be the mark of a seat |
|-----|----------|------------------------------|---------------------------|
| `five_hour` | 5 hours | Left out | Yes |
| `seven_day` | 7 days | "Nothing reported yet" | Yes |
| `seven_day_<name>`: a small letter, then up to 21 small letters or digits, in ASCII order | 7 days, with the name, the first letter large | Left out | Yes |
| `seven_day_opus`, then `seven_day_sonnet` | The same | Left out | No |
| `overage` | Extra usage | Left out | No |

Every other key is ignored. A value that is not an object, `null` or an array is as if the key was missing, and
`rate_limits` of such a kind is as if it was empty. In a window

- **the share** is `utilization` if that is a finite number: up to 1 it is a fraction, above it is percent
  already. It is rounded and kept between 0 and 100. Else it is not known. Every rule below uses the rounded
  share, so 79.5 counts as 80;
- **the reset** is `resets_at` if that is a finite number: below 10^12 it is seconds, else milliseconds. A time
  that is no date is not known.

A window is in the first of these states that fits:

| State | When |
|-------|------|
| Over | The reset is before now; at that very moment it is not |
| Used up | `status` is `rejected` |
| Nearly used up | The share is 80 or more, or `status` is `allowed_warning` |
| Normal | Else |

**Time.** Whatever shows a limit, a line or a mark, is at most one minute late in seeing that a window is over,
without a new report, and looks at once when the browser shows the page again after hiding it. So one look at the
clock every minute, for the whole client, is enough; no timer is set for a reset.

## Where it is shown

**The page of an agent**, with its model and the use of its context, has a line for each window under the words
"Limits at the last report", because an agent that does nothing reports nothing new. A line has the name of the
window, a bar, and these words in this order:

| State | Words | Bar |
|-------|-------|-----|
| Over | "Has been reset", and nothing of the old window | Empty |
| Used up, nearly used up | The state, the share if it is known, the reset if it is known | The share, empty if it is not known |
| Normal | The share if it is known, the reset if it is known | The same |
| Normal, neither is known | `seven_day`: "Nothing reported yet". Another window: "Not known" | `seven_day`: none. Another window: empty |

The reset is the month, day, hour and minute in the time zone of the browser and the language of the client. An
agent that reported no limits at all has the line of `seven_day` only.

On a phone these lines are inside the settings of the agent, and its head has the mark of the seat, since the log
needs the height ([phone layout](phone-layout.md)).

**A seat**, wherever one is drawn (a desk, the lobby, the agents without a place), has below its state, as for a
context that is nearly full, one line for one window or none. The candidates are the windows of the last column
that are used up or nearly used up. The first of them in this order is taken:

1. used up before nearly used up;
2. among those nearly used up, a known share before one that is not known, and a larger share before a smaller;
3. the order of the table of the keys.

It says the name of the window and "used up", or the share, or "nearly used up" if the share is not known.

## Different from the dashboard

- A seat has a mark and not all bars, and only for a window that is used up or nearly used up (decided by the
  operator).
- "Used up" and "nearly used up" are said in words. The dashboard has only a colour for them, and a bar must not
  be the only sign.
- The names of the windows are written out (the dashboard has `5h` and `7day`), and "Not known" replaces `?`.

## Checked

- Each line of the table of the keys, the order, a name of 1 and 22 characters and of 23, a key that does not
  fit, and values of the wrong kind.
- A share of 0, 0.8, 1, 1.4, 79.4, 79.5, 100, 140, negative and not finite; seconds and milliseconds; a time
  that is no date; a reset one millisecond before now, at now and after it.
- Each line of the table of the words, among them `rejected` with nothing else and a window that is over with
  `rejected` and a share of 95.
- The mark: used up beside a larger share, two used up, a warning without a share beside one of 0, the same share
  twice, `overage` and `seven_day_opus` alone (none), and that the head on a phone has the same one.
- That a line, a mark on a desk with no agent open, and the mark in the head on a phone with closed settings
  change within a minute after a reset without a new report, the mark to the next window if there is one; and at
  once when the page is shown again.
- A viewer, an agent that disconnects after 95 percent, one that was away from the start, and an agent without
  `rate_limits`.
- 360 px, English and Japanese, light and dark, and 40 seats.

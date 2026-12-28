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
the page of an agent, and on its seat only when one is nearly used up**. The dashboard draws them on every card;
a seat is too small for that.

The server sends what is needed already: `ext.rate_limits` in the state of an agent, a map from a window to
`{ status?, utilization?, resets_at? }`. Nothing is asked for, and a viewer gets no `ext` and sees nothing.

## Not included

- A mark on the list of desks, a sum for an account, a forecast, and a notification.
- Asking the server or the agent for newer numbers.

## What is read

Which windows are shown, and how, is taken from the bundled dashboard (kaoiro `c62a6f8d`, `buildRateRows` in
`dashboard/src/lib/AgentDetail.svelte` and `scopedWeeklyWindows` in `dashboard/src/lib/protocol.ts`). In this
order:

| Key | Shown as | If it is missing |
|-----|----------|------------------|
| `five_hour` | 5 hours | Left out |
| `seven_day` | 7 days | Shown as "nothing reported yet" |
| `seven_day_<name>`: a small letter, then up to 21 small letters or digits, in ASCII order | 7 days, with the name, the first letter large | Left out |
| `seven_day_opus`, `seven_day_sonnet`, after the others | The same | Left out |
| `overage` | Extra usage | Left out |

Every other key is ignored, and so is a value that is not an object. In a window

- **the share** is `utilization` if that is a finite number: up to 1 it is a fraction, above it is percent
  already. It is rounded and kept between 0 and 100. Else it is not known;
- **the reset** is `resets_at` if that is a finite number: below 10^12 it is seconds, else milliseconds. A time
  that is no date is not known;
- **the window is over** if the reset is before now, not at that very moment. Then its share and status are
  those of the old window and are not shown. It says "has been reset";
- **it is used up** if the window is not over and its `status` is `rejected`. **It is nearly used up** if it is not
  over, not used up, and its share is 80 or more or its `status` is `allowed_warning`.

The numbers are those of the last report. An agent that does nothing reports nothing new, so the page looks at
the clock again when the next reset among the shown windows has passed. A computer that slept looks when it wakes
up. Only what is on the screen keeps such a timer.

## Where it is shown

- **The page of an agent**, with its model and the use of its context: one line for each window with its name, a
  bar, the share in percent, and the time of the reset with its date. A share or a reset that is not known is left
  out; if neither is known, the line says that. On a phone the lines are with those facts in the settings of the
  agent, and the head has the mark of the seat, since the log needs the height ([phone layout](phone-layout.md)).
- **Its seat**, below its state, as for a context that is nearly full: one line for the window that matters most.
  A used up one comes first, then the largest share, then the order of the table. It says the name of the window
  and "used up", or the share, or, if that is not known, "nearly used up".

The bar is never the only sign: the share, "used up" and "nearly used up" are said in words. An agent that is
not connected shows what it reported last, as its context does.

## Checked

- Each line of the table, the order, a key that does not fit, and values of the wrong kind.
- A share of 0, 0.8, 1, 1.4, 80, 100, 140, negative and not finite; seconds and milliseconds; a reset one
  millisecond before now, at now and after it.
- That the page changes when a reset passes without a new report, also one more than 24.8 days ahead, that an old
  timer does not outlive a new report or the page, and that a page without limits has no timer.
- The mark of the seat: 79 and 80, a warning below 80, `rejected` without a share, two at once, and none after
  the reset.
- A viewer; an agent without `rate_limits`.
- 360 px, English and Japanese, light and dark, and 40 seats.

---
title: Design principles
description: The rules behind the look and the behaviour of the pages - what the screen is, what colours, type and shapes mean, and what every new part has to keep.
status: draft
last_updated: 2027-01-02
---

# Design principles

Read this before you add or change something on a page. It says the principles; the exact tables are in the specs that
each section names, and they win if the two differ. The values of colours and sizes are only in
[`src/ui/base.css`](../../src/ui/base.css).

## What the screen is for

The person at the screen leads several agents and looks at the page often and briefly. Three questions have to be
answered at a glance, in this order:

1. Does somebody wait for me?
2. Where does the work stand?
3. Who does what?

The page is a **room seen from the desk of that person**: a light wall with the agents behind it, a green board in
front, and white papers on the board. The picture has a purpose. Who sits at the desk shows who works on the matter,
and each paper is one subject. Decoration that says nothing stays away from the papers.

- The unit is the work, not the agent: one desk for one team and its matter
  ([ADR-0005](../adr/0005-matter-desk-as-main-screen.md)).
- The overview comes first and the detail on request. What waits for the person is never folded away.
- A function that the bundled dashboard has too behaves as it does there, unless the operator decided otherwise.

## Honest about what is known

- The page says only what the server told it. "Not known", "not confirmed" and "none" are three different words.
- An old time is not shown as if it were of today: a time that is shown with its day when it is not of today also gets
  it on a page that stays open, within about a minute of the change of day while the page is visible.
- What an agent wrote about itself is marked as its own words, with the time, and is never turned into a number or a
  percentage.
- "Passed on" is not "done". An outcome that is not known stays as a note until the person closes it.
- While the connection is lost the page says so and offers nothing that cannot be carried out.
- Put an explanation on request only when it is the same each time and the person can continue without it.
  Keep status, results, reasons an action is unavailable, and what an action removes or permits visible.
  One exception is [Restore](../specs/starting-agents.md#restore) under a
  name plate and in Settings.
  It gives the host reason in its tooltip and accessible description.
  See [standing explanations](../specs/standing-explanations.md) for the current placements.

## Colour

Colour tells **importance** or **surface**, and nothing else. It never stands alone: a word says the same, and mostly a
shape too.

| Colour | Means | Not for |
|--------|-------|---------|
| Red, filled | Somebody is stopped and waits for the person. In a dialog: the band and the button that end something for good. In a bar: a limit that is used up | Other emphasis |
| Red edge and text | An error, a used-up limit, or a button that leads to something that cannot be undone | Hints |
| Amber | Attention, and actions that interrupt work or need care | Errors |
| Green, filled | The way forward on this surface. In a course: the bar of a step that is done, and in a weaker green of one in progress | Marks of a state |
| Green text | At work | Links |
| Green edge and text | Restore under a name plate and in Settings | Other actions |
| Blue | Links and the ring of the focus | Buttons |
| Grey | Quiet: at rest, sources, times, notes | Something the person has to act on |

- One exception: in a table of [assignments](../specs/assignments.md#a-stage) the green, yellow and grey discs and the red
  ring are the marks of the stages. The word is beside each. They stand nowhere else.
- Another: the heading of [running work](../specs/running-work.md#where-and-when) in a conversation has its own light
  yellow ground, which the operator chose so that work that runs is noticed. It is no mark of attention and has no
  shape.
- The surfaces are the board (dark green), the wall and the paper. Each brings its own text, edge and ring, so a part
  uses the names of its surface and not a fixed colour.
- Light and dark follow the system. A new colour gets a name in `base.css` with a value for both, and a place in the
  order of what stands out: what matters more stands out more **in both**.
- Text has a contrast of at least 4.5 to 1; edges of controls, bars and the ring of the focus at least 3 to 1.

The levels and which button or state has which: [look](../specs/look.md).

## Type

The client uses the fonts of the system and loads none. The policy of the page allows no foreign source, and a
Japanese font is large. The order is in `base.css`: a Japanese face with even strokes first (Hiragino
Sans, BIZ UDPGothic, Noto Sans JP), then what the system has. Code names Latin monospaced faces before the one of
the browser, because a Japanese one that is the default draws a backslash as a yen sign: with Consolas, Menlo,
DejaVu Sans Mono or Liberation Mono on the computer, `\` is drawn as `\`.

There are five kinds of text:

| Kind | For |
|------|-----|
| Subject | What this page or dialog is about. One of them |
| Statement | The one thing to read on a paper |
| Text | Everything that is read or pressed |
| Label | The name of a field, a state, a mark |
| Source | Who, when, where, notes. Grey |

- Only three things have a size of their own: the code of the login, letters and signs that stand for a picture, and
  the marks on a seat. A new part uses one of the five kinds.
- Size separates the overview from the detail, and bold marks what is said, not what is decorated.
- Nothing is smaller than 14 pixels, except the marks on a seat of a narrow window (13).
- Japanese and Latin text are checked together. There are no italics, and only the code of the
  login has spaced letters.

## Shapes

- A **button** is high (at least 40 pixels), with an edge of 2 pixels and round corners. A **mark** is low, with a thin
  edge and almost square corners. Nobody should have to try whether something can be pressed.
- A shape has one meaning: ■ stopped or stops, ▲ error, ◆ attention or care, ○ your turn, ▶ at work, × ends for good.
  A short bar – is quiet. In a course: ✓ done, ▶ in progress, □ planned. The one exception is the button of a fold,
  whose triangle points to the right while it is closed and down while it is open.
- Shapes are drawn with CSS, the marks of [assignments](../specs/assignments.md#a-stage) as inline images, and hidden
  from screen readers, because the word next to them says it.
- A button that cannot be pressed keeps its place, with a dashed edge.

## Actions

- One way forward on a surface. If neither choice should be pushed, as at a permission, both buttons look the same.
- What ends work or loses content asks first, names what is lost, and keeps its distance from the other buttons. The
  button that carries it out never has the first focus.
- Keep typed text through a click outside, a lost connection and
  [changes of window size](../specs/look.md#while-a-window-is-open).
- The client never repeats a change by itself. After an unknown outcome the person decides.

## Layout

- One subject on one paper. A paper begins with what matters and ends with its controls.
- The content is at most 1320 pixels wide. Up to 900 pixels there is one column, up to 640 the window counts as
  narrow, and it has to work from 360.
- **Nothing is left out on a phone.** It moves or folds: the controls of a desk and the choices of an order fold,
  because they are used rarely; what waits, the people and the matter do not.
- A wide window shows [one row of seats](../specs/places.md#seats-of-a-desk) at first. What only a folded seat would
  tell is marked on the button of the fold.
- The page never scrolls sideways. Wide content, such as code, scrolls in itself.
- A window over the page is wide where something is read, chosen or written, and small where it confirms an act or asks
  for a name ([sizes](../specs/look.md#windows-over-the-page)).
- What arrives while somebody reads or types moves neither the focus nor the place that is being read.

Where things are: [places](../specs/places.md), [phone layout](../specs/phone-layout.md),
[moving around](../specs/moving-around.md).

## Words

- Every text exists in English and Japanese (`src/i18n/`). Both say the same, each in its natural form. The Japanese
  text follows the usual words of user interfaces and is no literal translation.
- Buttons name the action ("Delete the desk"), not "OK" or "Yes". Messages say what happened and what can be done.
- The words of the protocol and of the source do not appear on the page.
- One thing has one word everywhere: desk (机), matter (案件), lead (まとめ役), lobby (ロビー).

## Accessible

- Everything works with the keyboard alone, and the focus can always be seen.
- State is text, not only colour, place or picture. Pictures of agents have the name next to them.
- Targets for a finger are at least 40 pixels high.
- The client styles animate only the [running-work points](../specs/running-work.md#where-and-when).
  They move without changing the layout and stay still with reduced motion.

## Before a change of the page lands

- Look at it in a browser: light and dark, English and Japanese, at 360, 640, 641, 900, 901 and 1440 pixels, with
  long names, with nothing to show and with a lot.
- Measure the contrast of new colours in the browser, and check that nothing overlaps or scrolls sideways.
- `test/look.test.ts` fails if the style of a component has a colour or a size of text of its own, or if a shape gets a
  text through CSS. It does not see values in TypeScript or a missing `aria-hidden`.

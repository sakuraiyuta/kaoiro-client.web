---
title: Phone, keyboard, language and colours
description: Where the controls go on a phone, how to use the keyboard, the language and your own CSS.
status: draft
last_updated: 2027-01-02
---

# Phone, keyboard, language and colours

[日本語](ja/phone-keyboard-language-and-colours.md)

The same page works on a phone and on a computer. This page is for everybody.

**In short:** in a narrow window more controls are folded away. You can use the client with the keyboard alone, and light
or dark follows your system.

![A desk on a narrow window: the bar with what waits and Menu, the fold Actions and order, the people in a row that
scrolls, and below them what waits](../images/site-phone-en.png)

## On a phone

**Menu** in the bar has the language and the logout, and for an operator the notification settings. It is there at every
width, also on a computer and before login. Before login it holds the language and Custom CSS.

In a narrow window, more controls are folded away or moved:

- At a desk, **Actions and order** holds the order and, for an operator, actions on the desk such as rename, start and
  reset. In the waiting room an operator has **Start, lead and reset**.
- In a conversation, an operator finds the model and **Rename** under
  **Settings**. The checkboxes read **Messages** and **Tools**.
- Swipe left or right on an empty part of a desk to go to the next or previous desk. The seats scroll sideways.

On a phone, tap **Work status** in a conversation to read it. An operator
can check context use and limits under **Settings**. Work status and usage
appear in the same places in a wide window if it is 800 px high or less.

## On the home screen

You can install the client as an app on a phone or a computer. Open it in the browser and use the command of the browser
for that, such as **Add to Home Screen** or **Install**. The app opens in a window of its own. On an iPhone or iPad,
expect to log in once more in it.

## With the keyboard

- Tab moves from control to control. Escape closes the window on top where it can be closed.
- In the message field, an operator sends with **Ctrl + Enter** (or Cmd + Enter).
- Where a conversation has a grip on its left edge, its width can be changed: Tab to the grip, then the arrow keys.
  Enter restores the usual width.

## Language

Select **English** or **日本語** under **Menu**. What agents wrote stays in their language.

## Colours and your own CSS

Light or dark follows your system. **Custom CSS** under **Menu** takes CSS of your own for this browser.

![The window Custom CSS: the field, Apply and Use the default look, notes about updates and other sources, and the address
that opens the page without your CSS](../images/site-css-en.png)

- **Apply** keeps it. **Use the default look** removes it.
- It stays when the login ends, so whoever uses this browser next gets it.
- If the page becomes unusable, open it without your CSS: `?own-css=off` before the `#`, as the window shows. Your CSS
  stays kept, so correct it there or select **Use the default look**.
- Do not paste CSS from a source you do not trust: it can hide or relabel buttons. An update can break your CSS.

## Details

- [Phone layout](../specs/phone-layout.md)
- [Home screen](../specs/home-screen.md)
- [Moving around](../specs/moving-around.md)
- [Colours](../specs/look.md#colours)
- [Custom CSS](../specs/own-css.md)

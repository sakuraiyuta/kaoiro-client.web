import { createSubscriber, MediaQuery } from "svelte/reactivity";

/** The small window of a phone. The same width as in the style sheets. */
export const narrow = new MediaQuery("max-width: 640px");
/**
 * Too little room to show a part of the status line in the view of an agent: a narrow window, or
 * a low one of any width. See docs/specs/dashboard-gaps.md.
 */
export const cramped = new MediaQuery("(max-width: 640px), (max-height: 800px)");
/** The system asks for dark colours. */
export const dark = new MediaQuery("prefers-color-scheme: dark");
/** The main pointer is a finger, so there is probably no keyboard. */
export const finger = new MediaQuery("pointer: coarse");

const watchFocus = createSubscriber((update) => {
  window.addEventListener("focus", update);
  return () => window.removeEventListener("focus", update);
});
/** Whether the person is at this page, and not at another window or tab. It tells when they come. */
export const pageFocus = {
  get current(): boolean {
    watchFocus();
    return document.hasFocus();
  },
};

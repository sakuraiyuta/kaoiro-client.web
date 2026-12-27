import { createSubscriber, MediaQuery } from "svelte/reactivity";

/** The small window of a phone. The same width as in the style sheets. */
export const narrow = new MediaQuery("max-width: 640px");
/** The main pointer is a finger, so there is probably no keyboard. */
export const finger = new MediaQuery("pointer: coarse");

const watchFocus = createSubscriber((update) => {
  const abort = new AbortController();
  for (const name of ["focus", "blur"]) {
    window.addEventListener(name, update, { signal: abort.signal });
  }
  return () => abort.abort();
});
/** Whether the person is at this page, and not at another window or tab. */
export const pageFocus = {
  get current(): boolean {
    watchFocus();
    return document.hasFocus();
  },
};

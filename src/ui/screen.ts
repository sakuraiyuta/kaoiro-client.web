import { MediaQuery } from "svelte/reactivity";

/** The small window of a phone. The same width as in the style sheets. */
export const narrow = new MediaQuery("max-width: 640px");
/** The main pointer is a finger, so there is probably no keyboard. */
export const finger = new MediaQuery("pointer: coarse");

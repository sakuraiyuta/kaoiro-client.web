import { createSubscriber } from "svelte/reactivity";

// The one clock of the client. It looks about every minute, and when the page is
// shown again.
const look = createSubscriber((update) => {
  const timer = setInterval(update, 60_000);
  const shown = () => {
    if (document.visibilityState === "visible") update();
  };
  document.addEventListener("visibilitychange", shown);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", shown);
  };
});

/** The time of this moment. An effect that reads it runs again at the next look. */
export function now(): number {
  look();
  return Date.now();
}

/** How long ago a `performance.now()` was, looked at again like `now`. */
export function since(at: number): number {
  look();
  return performance.now() - at;
}

import { untrack } from "svelte";
import { isChanged, learned, type Target } from "./target";

/**
 * A question to the person about an agent as it is now. It is over for good once something is known
 * that is not what was asked about. It cannot be answered while the action is not `offered`.
 */
export function askingAbout(now: () => Target, offered: () => boolean) {
  let asked = $state.raw<Target | null>(null);
  let over = $state(false);
  const ready = $derived(asked !== null && !isChanged(asked, now()) && offered());
  function end(): void {
    if (asked === null) return;
    asked = null;
    over = true;
  }
  $effect(() => {
    const found = now();
    untrack(() => {
      if (asked === null) return;
      if (isChanged(asked, found)) end();
      else asked = learned(asked, found);
    });
  });
  return {
    /** Closes it as something that changed, not as a choice of the person. */
    end,
    get isOpen() {
      return asked !== null;
    },
    /** It closed by itself. */
    get isOver() {
      return over;
    },
    get isReady() {
      return ready;
    },
    ask(): void {
      over = false;
      asked = now();
    },
    close(): void {
      asked = null;
    },
  };
}

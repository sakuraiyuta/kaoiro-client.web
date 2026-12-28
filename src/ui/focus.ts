/** Keeps the focus on something usable. See docs/specs/moving-around.md. */

const dialogs: HTMLDialogElement[] = [];
let held: { element: HTMLElement; log: HTMLElement | null } | null = null;
let opener: HTMLElement | null = null;

const free = () => {
  const now = document.activeElement;
  return now === null || now === document.body || now.tagName === "DIALOG";
};

const usable = (element: HTMLElement | null | undefined): element is HTMLElement =>
  element?.isConnected === true && !element.matches(":disabled");

/** Gives the focus a new place if what had it is gone. */
function settle(): void {
  const lost = opener !== null || (held !== null && !held.element.isConnected);
  if (!lost) return;
  const from = opener;
  const log = held?.element.isConnected === false ? held.log : null;
  opener = null;
  held = null;
  if (!free()) return;
  const top = dialogs.at(-1);
  const heading = top
    ? top.querySelector<HTMLElement>("h2")
    : (document.querySelector<HTMLElement>("main h1") ?? document.querySelector("main h2"));
  const places = [from, log, heading];
  const place = places.find((element) => usable(element) && (!top || top.contains(element)));
  if (place === undefined || place === null) return;
  focusOn(place);
}

/** Moves the focus, also to a heading. */
export function focusOn(element: HTMLElement): void {
  if (element.tabIndex < 0) element.tabIndex = -1;
  element.focus({ preventScroll: true });
}

/** Watches the page until the signal ends. */
export function watchFocus(signal: AbortSignal): void {
  document.addEventListener(
    "focusin",
    ({ target }) => {
      const element = target as HTMLElement;
      held = { element, log: element.closest<HTMLElement>("[role=log]") };
    },
    { signal },
  );
  document.addEventListener(
    "focusout",
    ({ target }) => {
      // Browsers also tell this while the page removes or moves the element, which the
      // observer sees first. Only a person who leaves it lets go of it.
      setTimeout(() => {
        if (!signal.aborted && held?.element === target && free()) held = null;
      });
    },
    { signal },
  );
  const observer = new MutationObserver((records) => {
    const element = held?.element;
    const moved =
      element?.isConnected === true &&
      free() &&
      records.some(({ removedNodes }) => [...removedNodes].some((node) => node.contains(element)));
    if (moved) focusOn(element);
    else settle();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  signal.addEventListener("abort", () => observer.disconnect());
}

/** Whether Escape closes the list of a select there. Not every browser can tell. */
export function isOpenList(target: EventTarget | null): boolean {
  try {
    return (target as Element).matches("select:open");
  } catch {
    return false;
  }
}

const DRAG = 10;

/**
 * Shows a dialog as long as it is on the page, and gives the focus back afterwards.
 * A click beside it closes it if `light` allows that at the moment of the release.
 * Escape does nothing while `held` says so.
 */
export function modal(light: () => boolean, held: () => boolean = () => false) {
  return (dialog: HTMLDialogElement) => {
    const from = document.activeElement as HTMLElement | null;
    let press: { x: number; y: number } | null = null;

    const outside = (event: PointerEvent | MouseEvent) => {
      if (event.target !== dialog || dialogs.at(-1) !== dialog) return false;
      const { left, right, top, bottom } = dialog.getBoundingClientRect();
      const { clientX: x, clientY: y } = event;
      return x < left || x > right || y < top || y > bottom;
    };
    const abort = new AbortController();
    const { signal } = abort;
    dialog.addEventListener(
      "pointerdown",
      (event) => {
        const main = event.isPrimary && event.button === 0;
        press = main && outside(event) ? { x: event.clientX, y: event.clientY } : null;
      },
      { signal },
    );
    dialog.addEventListener(
      "pointermove",
      ({ clientX, clientY }) => {
        if (press !== null && Math.hypot(clientX - press.x, clientY - press.y) > DRAG) press = null;
      },
      { signal },
    );
    dialog.addEventListener("pointercancel", () => (press = null), { signal });
    dialog.addEventListener(
      "click",
      (event) => {
        const complete = press !== null && outside(event);
        press = null;
        if (complete && light()) dialog.close();
      },
      { signal },
    );

    // A browser lets `cancel` be refused only once, and then closes this dialog and the ones
    // below. The key can be refused each time. The focus may be on the page meanwhile.
    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape" || event.isComposing || isOpenList(event.target)) return;
        if (dialogs.at(-1) === dialog && held()) event.preventDefault();
      },
      { signal },
    );

    dialogs.push(dialog);
    dialog.showModal();
    return () => {
      abort.abort();
      dialogs.splice(dialogs.indexOf(dialog), 1);
      opener = from;
      queueMicrotask(settle);
    };
  };
}

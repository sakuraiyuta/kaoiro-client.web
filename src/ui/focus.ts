/** Keeps the focus on something usable. See docs/specs/moving-around.md. */

const dialogs: HTMLDialogElement[] = [];
const help = "[data-explanation]:popover-open";
let tab: KeyboardEvent | undefined;
export const tabbing = () => tab?.defaultPrevented === false;
/** What has the focus. A `control` has the same job in every layout of its page. */
let held: { element: HTMLElement; log: HTMLElement | null; control: string | null } | null = null;
/** What opened the dialog that just closed. */
let opener: { element: HTMLElement | null; control: string | null } | null = null;

const free = () => {
  const now = document.activeElement;
  return now === null || now === document.body || now.tagName === "DIALOG";
};

/** Also not in a closed fold, which is `hidden`. */
const usable = (element: HTMLElement | null | undefined): element is HTMLElement =>
  element?.isConnected === true &&
  !element.matches(":disabled") &&
  element.closest("[hidden]") === null;

const controlOf = (element: HTMLElement | null) => element?.dataset?.control ?? null;

/**
 * What stands for a control that is gone or cannot be seen: the one that does the same in
 * the layout of this moment, then the button of the fold that has it. See
 * docs/specs/places.md.
 */
function standIns(control: string | null): HTMLElement[] {
  if (control === null) return [];
  const same = [...document.querySelectorAll<HTMLElement>("[data-control]")].filter(
    (element) => element.dataset.control === control,
  );
  const folds = same.flatMap((element) => {
    const fold = element.closest("[data-fold]");
    if (fold === null) return [];
    return [...document.querySelectorAll<HTMLElement>(`[aria-controls="${fold.id}"]`)];
  });
  return [...same, ...folds];
}

/** Gives the focus a new place if what had it is gone. */
function settle(): void {
  const disabled = held?.element.matches("[data-waiting-card] :disabled") === true;
  const lost = opener !== null || disabled || held?.element.isConnected === false;
  if (!lost) return;
  const from = opener === null ? null : opener.element;
  const control = opener === null ? held!.control : opener.control;
  const log = held?.element.isConnected === false ? held.log : null;
  const closing = opener;
  opener = null;
  // The browser may have given the focus back by itself; what has it now stays watched.
  if (disabled || held?.element.isConnected === false) held = null;
  if (!disabled && !free()) return;
  const top = dialogs.at(-1);
  const heading = top
    ? top.querySelector<HTMLElement>("h2")
    : document.querySelector<HTMLElement>("main h1, main #login-title");
  const places = [from, ...standIns(control), log, heading];
  const place = places.find((element) => usable(element) && (!top || top.contains(element)));
  if (place) focusOn(place);
  else opener = closing;
}

export function focusDraft(field: HTMLTextAreaElement | null): void {
  field?.focus();
  field?.setSelectionRange(field.value.length, field.value.length);
}

/** Moves the focus, also to a heading. */
export function focusOn(element: HTMLElement): void {
  if (element.tabIndex < 0) element.tabIndex = -1;
  element.focus({ preventScroll: true });
}

/** A long dialog is read from its title, not from the control that a browser goes to. */
export function atStart(dialog: HTMLDialogElement): void {
  focusOn(dialog.querySelector("h2")!);
  dialog.scrollTop = 0;
}

/** Watches the page until the signal ends. */
export function watchFocus(signal: AbortSignal): void {
  let escape = false;
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Tab") {
        tab = event;
        setTimeout(() => (tab = undefined));
      }
      if (event.key !== "Escape" || event.isComposing || isOpenList(event.target)) return;
      const note = document.querySelector<HTMLElement>(help);
      escape = note !== null || (event.repeat && escape);
      if (escape) event.preventDefault();
      note?.hidePopover();
    },
    { signal, capture: true },
  );
  document.addEventListener(
    "focusin",
    ({ target }) => {
      const element = target as HTMLElement;
      const log = element.closest<HTMLElement>("[role=log]");
      held = { element, log, control: controlOf(element) };
    },
    { signal },
  );
  document.addEventListener(
    "focusout",
    ({ target }) => {
      // Browsers also tell this while the page removes or moves the element, which the
      // observer sees first, and when they take the focus from a control that becomes
      // disabled, which can go away later. Only a person who leaves it lets go of it.
      setTimeout(() => {
        const left = free() && !(target as Element).matches(":disabled");
        if (!signal.aborted && held?.element === target && left) held = null;
      });
    },
    { signal },
  );
  // A press elsewhere leaves a control that had lost the focus already, and no event tells it.
  const leave = ({ target }: Event) => {
    if (free() && !held?.element.contains(target as Node)) held = null;
  };
  document.addEventListener("pointerdown", leave, { signal, capture: true });
  const observer = new MutationObserver((records) => {
    const element = held?.element;
    const moved =
      usable(element) &&
      free() &&
      records.some(({ removedNodes }) => [...removedNodes].some((node) => node.contains(element)));
    if (moved) focusOn(element);
    else settle();
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributeFilter: ["disabled"],
  });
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

/** What "back" closes as Escape does: the window on top, unless its address keeps it. */
export function backCloses(): (() => void) | null {
  const dialog = dialogs.at(-1);
  if (!dialog?.open || "address" in dialog.dataset) return null;
  const note = document.querySelector<HTMLElement>(help);
  return () => {
    // Only what was on top when "back" was pressed.
    if (dialogs.at(-1) !== dialog || document.querySelector(help) !== note) return;
    if (note) note.hidePopover();
    else dialog.dispatchEvent(new Event("dismiss"));
  };
}

/**
 * Shows a dialog as long as it is on the page, and gives the focus back afterwards.
 * A click beside it closes it if `light` allows that at the moment of the release.
 * Escape does nothing while `held` says so.
 */
export function modal(light: () => boolean, held: () => boolean = () => false) {
  return (dialog: HTMLDialogElement) => {
    const active = document.activeElement as HTMLElement | null;
    const from = active === document.body ? null : active;
    // Read now: the element may be another control, or none, when the dialog closes.
    const control = controlOf(from);
    let press: { x: number; y: number } | null = null;
    let endStart = -Infinity;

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
        // Settings may shrink under a second press when the agent disconnects.
        if (
          main &&
          dialogs.at(-1) === dialog &&
          event.target instanceof Element &&
          event.target.closest("[data-end-agent]")
        ) {
          endStart = event.timeStamp;
        }
        press =
          main && event.timeStamp - endStart >= 500 && outside(event) && !dialog.querySelector(help)
            ? { x: event.clientX, y: event.clientY }
            : null;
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

    dialog.addEventListener("dismiss", () => held() || dialog.close(), { signal });

    document.querySelector<HTMLElement>(help)?.hidePopover();
    dialogs.push(dialog);
    dialog.showModal();
    return () => {
      abort.abort();
      dialogs.splice(dialogs.indexOf(dialog), 1);
      opener = { element: from, control };
      queueMicrotask(settle);
    };
  };
}

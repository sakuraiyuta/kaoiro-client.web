// A confirmation can open under the finger. Wait for a 500 ms gap in presses
// because a touch click can reach the button under the finger at release.
type Confirmation = { since: number; explain: (button: HTMLButtonElement) => void };
const confirmations = new WeakMap<HTMLDialogElement, Confirmation>();

export function openedConfirmation(
  dialog: HTMLDialogElement,
  explain: Confirmation["explain"],
): void {
  confirmations.set(dialog, { since: performance.now(), explain });
}

const buttonOf = (e: Event) => (e.target instanceof Element ? e.target.closest("button") : null);
const action = "dialog.banded .main";

/** A touch click may report a different pointer type and id from its press. */
export function watchPress(signal: AbortSignal): void {
  // null allows no button. undefined means there is no press to compare.
  let last: HTMLButtonElement | null | undefined;
  let first: { button: HTMLButtonElement; rect: DOMRect; at: number } | undefined;
  // Only this button may receive the click from this press, even after a long hold.
  let only: HTMLButtonElement | undefined;
  const capture = { signal, capture: true };

  function down(event: PointerEvent): void {
    if (!event.isPrimary) return;
    last = event.button === 0 ? buttonOf(event) : null;
    only = undefined;
    if (first) {
      const { rect, at, button } = first;
      const { clientX: x, clientY: y } = event;
      if (
        event.timeStamp - at >= 500 ||
        x < rect.left ||
        x >= rect.right ||
        y < rect.top ||
        y >= rect.bottom
      ) {
        first = undefined;
      } else if (event.button === 0 && last !== button) {
        only = button;
        first.at = event.timeStamp;
      }
    }
    // A blocked repeat renews the interval but keeps the original bounds.
    if (!only && last?.matches(`${action}, .absent .restore, [data-check-repeat]`)) {
      first = { button: last, rect: last.getBoundingClientRect(), at: event.timeStamp };
      only = last;
    }
    if (!last?.matches(".main")) return;
    const dialog = last.closest("dialog");
    const confirmation = dialog && confirmations.get(dialog);
    if (confirmation && event.timeStamp - confirmation.since < 500) {
      confirmation.since = event.timeStamp;
      const button = last;
      last = null;
      if (!button.matches(":disabled")) confirmation.explain(button);
    }
  }

  function click(event: MouseEvent): void {
    if (!event.detail || last === undefined) return;
    const button = buttonOf(event);
    const source = only;
    only = undefined;
    if (first && source) first.at = event.timeStamp;
    const target =
      event.target instanceof Element
        ? event.target.closest("button, a, input, label, select, textarea, summary")
        : null;
    const modifiedLink =
      target?.matches("a") &&
      (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0);
    if (
      (source && target && target !== source && !modifiedLink) ||
      (button !== last && button?.matches(`${action}, [data-check-press]`))
    ) {
      last = undefined;
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }

  function cancel(event: PointerEvent): void {
    if (event.isPrimary) only = undefined;
  }

  window.addEventListener("pointerdown", down, capture);
  window.addEventListener("pointercancel", cancel, capture);
  window.addEventListener("click", click, capture);
}

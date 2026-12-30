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

/** A touch click may report a different pointer type and id from its press. */
export function watchPress(signal: AbortSignal): void {
  // null allows no button. undefined means there is no press to compare.
  let last: HTMLButtonElement | null | undefined;
  const capture = { signal, capture: true };

  function down(event: PointerEvent): void {
    if (!event.isPrimary) return;
    last = event.button === 0 ? buttonOf(event) : null;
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
    if (button !== last && button?.matches("dialog.banded .main, [data-check-press]")) {
      last = undefined;
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }

  window.addEventListener("pointerdown", down, capture);
  window.addEventListener("click", click, capture);
}

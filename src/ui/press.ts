// A confirmation can open under the finger. Wait for a 500 ms gap in presses
// because a touch click can reach the button under the finger at release.
const since = new WeakMap<HTMLDialogElement, number>();

export function openedConfirmation(dialog: HTMLDialogElement): void {
  since.set(dialog, performance.now());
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
    const dialog = last?.matches(".main") && last.closest("dialog");
    if (!dialog) return;
    const start = since.get(dialog);
    if (start !== undefined && event.timeStamp - start < 500) {
      since.set(dialog, event.timeStamp);
      last = null;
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

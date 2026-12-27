/** A swipe from desk to desk. See docs/specs/moving-around.md. */

const FAR = 64;
const EDGE = 24;
const LONGEST_MS = 800;

const OPERATED =
  "a, button, input, textarea, select, option, label, summary, dialog, [contenteditable]," +
  ' [role=button], [tabindex]:not([tabindex="-1"])';

export interface Neighbours {
  before: string | null;
  after: string | null;
}

/** Whether something between the target and the page can be scrolled sideways. */
function scrollsSideways(from: Element): boolean {
  for (let node: Element | null = from; node !== null; node = node.parentElement) {
    if (node.scrollWidth <= node.clientWidth) continue;
    if (["auto", "scroll"].includes(getComputedStyle(node).overflowX)) return true;
  }
  return false;
}

function blocked(): boolean {
  const zoomed = (window.visualViewport?.scale ?? 1) > 1.01;
  const selected = getSelection()?.isCollapsed === false;
  return zoomed || selected || document.querySelector("dialog[open]") !== null;
}

/** Calls `go` with the desk that was the neighbour when the finger came down. */
export function watchSwipes(
  neighbours: () => Neighbours,
  go: (desk: string) => void,
  signal: AbortSignal,
): void {
  let start: { x: number; y: number; at: number; to: Neighbours } | null = null;
  const options = { signal, passive: true };

  addEventListener(
    "touchstart",
    (event) => {
      start = null;
      const touch = event.touches[0];
      const target = event.target;
      if (event.touches.length !== 1 || touch === undefined || !(target instanceof Element)) return;
      const { clientX: x, clientY: y } = touch;
      if (x <= EDGE || x >= innerWidth - EDGE || blocked()) return;
      if (target.closest(OPERATED) !== null || scrollsSideways(target)) return;
      start = { x, y, at: event.timeStamp, to: neighbours() };
    },
    options,
  );
  addEventListener("touchcancel", () => (start = null), options);
  addEventListener(
    "touchend",
    (event) => {
      const from = start;
      start = null;
      const touch = event.changedTouches[0];
      if (from === null || touch === undefined || event.touches.length > 0 || blocked()) return;
      const dx = touch.clientX - from.x;
      const dy = touch.clientY - from.y;
      if (event.timeStamp - from.at > LONGEST_MS) return;
      if (Math.abs(dx) < FAR || Math.abs(dx) < 2 * Math.abs(dy)) return;
      const desk = dx < 0 ? from.to.after : from.to.before;
      if (desk !== null) go(desk);
    },
    options,
  );
}

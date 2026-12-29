<script module lang="ts">
  import type { Messages } from "../i18n/en";
  export const explanationWords = (t: Messages) => ({
    "desk.ownWords": t.desk.ownWords,
    "reports.unchecked": t.reports.unchecked,
    "roomActions.countsNote": t.roomActions.countsNote,
    "launch.permissionNote": t.launch.permissionNote,
    "permission.canBeBehind": t.permission.canBeBehind,
    "permission.canAsk": t.permission.canAsk,
    "permission.modeNotTold": t.permission.modeNotTold,
    "copy.note": t.copy.note,
  });
</script>

<script lang="ts">
  import { onDestroy } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import { tabbing } from "./focus";
  type Props = {
    keys: (keyof ReturnType<typeof explanationWords>)[];
    subject: keyof Omit<Messages["explanation"], "about">;
    control?: boolean;
  };
  let { keys, subject, control = false }: Props = $props();
  const id = $props.id();
  const labels = $derived(i18n.t.explanation);
  let note: HTMLElement;
  let openedBy: "mouse" | "tab" | undefined;
  let timer: ReturnType<typeof setTimeout>;
  function place(mark: HTMLButtonElement) {
    const subject = mark.previousElementSibling as HTMLElement;
    const anchor = `--explanation-${id}`;
    mark.style.setProperty("--explanation-edge", anchor);
    subject.style.setProperty("--explanation-edge", anchor);
    return () => {
      if (subject.style.getPropertyValue("--explanation-edge") === anchor)
        subject.style.removeProperty("--explanation-edge");
    };
  }
  function show(by: typeof openedBy) {
    if (note.matches(":popover-open")) return;
    openedBy = by;
    note.showPopover({ source: note.previousElementSibling as HTMLElement });
  }
  function leave(event: PointerEvent) {
    if (event.pointerType === "mouse" && openedBy === "mouse")
      timer = setTimeout(() => note.hidePopover(), 250);
  }
  onDestroy(() => clearTimeout(timer));
</script>

<button
  type="button"
  class={["explanation-mark", { control }]}
  aria-label={labels.about(labels[subject])}
  aria-describedby={id}
  popovertarget={id}
  {@attach place}
  onfocus={() => tabbing() && show("tab")}
  onblur={() => tabbing() && openedBy === "tab" && note.hidePopover()}
  onpointerenter={(event) => {
    clearTimeout(timer);
    if (event.pointerType === "mouse" && event.buttons === 0) show("mouse");
  }}
  onpointerleave={leave}
  onclick={() => (openedBy = undefined)}
>
  <span aria-hidden="true">?</span>
</button>
<p
  {id}
  popover="auto"
  class="paper"
  data-explanation={keys.join(" ")}
  bind:this={note}
  onpointerenter={() => clearTimeout(timer)}
  onpointerleave={leave}
>
  {keys.map((key) => explanationWords(i18n.t)[key]).join(" ")}
</p>

<style>
  :global(:has(+ .explanation-mark)::after) {
    content: "";
    display: inline-block;
    vertical-align: middle;
    anchor-name: var(--explanation-edge);
  }
  button {
    position: absolute;
    position-anchor: var(--explanation-edge);
    left: anchor(right);
    top: anchor(center);
    translate: -24px -50%;
    inline-size: 40px;
    block-size: 40px;
    padding: 0;
    border: 0;
    display: grid;
    place-items: center end;
    background: transparent;
    color: var(--ink);
  }
  button.control {
    translate: 2px -50%;
    justify-items: start;
  }
  span {
    width: 14px;
    height: 14px;
    border: 1px solid currentColor;
    border-radius: 50%;
    font-size: var(--fs-small);
    line-height: 1;
  }
  p {
    position: fixed;
    position-area: block-end span-inline-start;
    position-try-fallbacks: flip-block, flip-inline, --explanation-center;
    inline-size: min(21rem, 82vw);
    max-block-size: min(65dvh, 100%);
    overflow: auto;
    padding: 8px;
  }
  @position-try --explanation-center {
    position-area: none;
  }
  @supports not (left: anchor(right)) {
    button {
      position: static;
      translate: none;
    }
  }
</style>

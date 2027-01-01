<script module lang="ts">
  import type { Messages } from "../i18n/en";
  export const explanationWords = (t: Messages) => ({
    "sessionEvents.note": t.sessionEvents.note,
    "desk.ownWords": t.desk.ownWords,
    "reports.unchecked": t.reports.unchecked,
    "roomActions.countsNote": t.roomActions.countsNote,
    "launch.permissionNote": t.launch.permissionNote,
    "permission.canBeBehind": t.permission.canBeBehind,
    "permission.canAsk": t.permission.canAsk,
    "permission.modeNotTold": t.permission.modeNotTold,
    "copy.note": t.copy.note,
    "talk.delivery.note": t.talk.delivery.note,
    "deliverySetting.help": t.deliverySetting.help,
    "notices.soundNote": t.notices.soundNote,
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
  let openedBy: "mouse" | "keyboard" | undefined;
  let timer: ReturnType<typeof setTimeout>;
  let lastExit = "";
  const point = ({ clientX, clientY }: PointerEvent) => `${clientX} ${clientY}`;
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
    clearTimeout(timer);
    if (event.pointerType !== "mouse") return;
    if (openedBy === "mouse") timer = setTimeout(() => note.hidePopover(), 250);
  }
  function click(event: MouseEvent) {
    clearTimeout(timer);
    const open = note.matches(":popover-open");
    if (event.detail > 0 && open && openedBy === "mouse") event.preventDefault();
    openedBy = event.detail === 0 && !open ? "keyboard" : undefined;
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
  onfocus={() => tabbing() && show("keyboard")}
  onblur={() => openedBy === "keyboard" && note.hidePopover()}
  onpointerenter={(event) => {
    clearTimeout(timer);
    // Dismissing help can expose the mark under an unmoved pointer.
    if (event.pointerType === "mouse" && event.buttons === 0 && point(event) !== lastExit)
      show("mouse");
  }}
  onpointerleave={leave}
  onclick={click}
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
  onpointerleave={(event) => {
    if (event.pointerType === "mouse") lastExit = point(event);
    leave(event);
  }}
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
    translate: 2px -50%;
    padding: 0;
    border: 0;
    border-radius: 50%;
    display: grid;
    background: transparent;
    color: var(--ink);
  }
  button:focus-visible {
    outline-width: 2px;
    outline-offset: 0;
  }
  button::before {
    content: "";
    position: absolute;
    inset: -13px 0 -13px -26px;
  }
  button.control::before {
    inset-inline: 0 -26px;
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
    position-area: block-end span-all;
    justify-self: anchor-center;
    position-try-fallbacks: flip-block;
    margin-block: 4px;
    margin-inline: 8px;
    inline-size: min(21rem, 82vw);
    max-block-size: min(65dvh, 100%);
    overflow: auto;
    padding: 8px;
  }
  @supports not (left: anchor(right)) {
    button {
      position: static;
      translate: none;
    }
    button::before {
      display: none;
    }
  }
</style>

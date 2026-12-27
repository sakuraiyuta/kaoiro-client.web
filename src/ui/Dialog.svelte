<script lang="ts">
  import type { Snippet } from "svelte";
  import { modal } from "./focus";

  let {
    title,
    busy = false,
    light = false,
    hold,
    onclose,
    children,
  }: {
    title: string;
    /** While a request is under way the dialog cannot be dismissed. */
    busy?: boolean;
    /** A click beside the dialog closes it, because nothing would be lost. */
    light?: boolean;
    /** Asks the person something first if it returns true. The dialog stays then. */
    hold?: () => boolean;
    onclose: () => void;
    children: Snippet;
  } = $props();

  const id = $props.id();

  function closed(event: Event): void {
    // The browser lets a repeated Escape through; a request under way keeps its dialog.
    if (busy || hold?.()) (event.currentTarget as HTMLDialogElement).showModal();
    else onclose();
  }
</script>

<dialog
  class="paper"
  aria-labelledby={id}
  {@attach modal(() => light && !busy)}
  oncancel={(event) => (busy || hold?.()) && event.preventDefault()}
  onclose={closed}
>
  <h2 {id}>{title}</h2>
  {@render children()}
</dialog>

<style>
  dialog {
    display: grid;
    gap: 12px;
    width: min(520px, calc(100vw - 24px));
    max-height: calc(100dvh - 24px);
    padding: 18px 20px 20px;
    overflow-y: auto;
    border: 0;
  }
  dialog:not([open]) {
    display: none;
  }
  dialog::backdrop {
    background: rgb(10 24 18 / 0.55);
  }
  h2 {
    font-size: 17px;
    overflow-wrap: anywhere;
  }
</style>

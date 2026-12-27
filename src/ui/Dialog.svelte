<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    title,
    busy = false,
    onclose,
    children,
  }: {
    title: string;
    /** While a request is under way the dialog cannot be dismissed. */
    busy?: boolean;
    onclose: () => void;
    children: Snippet;
  } = $props();

  const id = $props.id();

  function closed(event: Event): void {
    // The browser lets a repeated Escape through; a request under way keeps its dialog.
    if (busy) (event.currentTarget as HTMLDialogElement).showModal();
    else onclose();
  }

  function open(dialog: HTMLDialogElement) {
    const opener = document.activeElement;
    dialog.showModal();
    // A dialog that is removed from the page does not give the focus back by itself.
    return () =>
      queueMicrotask(() => {
        const now = document.activeElement;
        if (now === null || now === document.body || now.tagName === "DIALOG") {
          (opener as HTMLElement | null)?.focus();
        }
      });
  }
</script>

<dialog
  class="paper"
  aria-labelledby={id}
  {@attach open}
  oncancel={(event) => busy && event.preventDefault()}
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

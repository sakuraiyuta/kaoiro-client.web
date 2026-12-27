<script lang="ts">
  import type { Snippet } from "svelte";

  let { title, onclose, children }: { title: string; onclose: () => void; children: Snippet } =
    $props();

  const id = $props.id();

  function open(dialog: HTMLDialogElement) {
    dialog.showModal();
  }
</script>

<dialog class="paper" aria-labelledby={id} {@attach open} {onclose}>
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

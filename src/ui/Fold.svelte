<script lang="ts">
  import type { Snippet } from "svelte";
  import type { PageState } from "./page.svelte";

  /**
   * The controls that a narrow window folds away, with the line that the button is in. The
   * page keeps whether it is open. Without a button for this person there is only the line.
   * See docs/specs/places.md.
   */
  let {
    page,
    name,
    label,
    offered,
    line,
    children,
  }: {
    page: PageState;
    name: string;
    label: string;
    /** This person has a control in it. */
    offered: boolean;
    line?: Snippet;
    children: Snippet;
  } = $props();

  const id = $props.id();
  const open = $derived(page.isOpen(name));
</script>

<div class="line">
  {@render line?.()}
  {#if offered}
    <button
      class="btn opener"
      aria-expanded={open}
      aria-controls={id}
      onclick={() => page.flip(name)}
    >
      {label}
    </button>
  {/if}
</div>
<!-- Kept while closed: the focus finds its way to the button through it. -->
{#if offered}
  <div {id} class="body" data-fold hidden={!open}>{@render children()}</div>
{/if}

<style>
  .line {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
    align-items: center;
    margin-bottom: 8px;
  }
  .opener {
    display: inline-flex;
    gap: 8px;
    align-items: center;
    margin-left: auto;
  }
  /* A triangle that points to the right while closed and down while open. */
  .opener::before {
    width: 8px;
    height: 10px;
    background: currentColor;
    clip-path: polygon(0 0, 100% 50%, 0 100%);
    content: "";
  }
  .opener[aria-expanded="true"]::before {
    rotate: 90deg;
  }
  .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
    margin-bottom: 12px;
    padding: 10px;
    border: 1.5px dashed var(--edge);
    border-radius: 6px;
  }
  .body[hidden] {
    display: none;
  }
  /* What ends something comes last, apart, under the name of the desk. */
  .body :global(.ends) {
    display: grid;
    gap: 8px;
    margin-top: 2px;
    padding-top: 14px;
    border-top: 1px dashed var(--edge);
  }
  /* 32px apart, with the gap. */
  .body :global(.ends > .btn + .actions) {
    margin-top: 24px;
  }
  .body :global(.ends p) {
    font-size: var(--fs-small);
    font-weight: 700;
    overflow-wrap: anywhere;
  }
  .body :global(.ends .btn),
  .body > :global(.btn),
  .body > :global(.actions > .btn) {
    width: 100%;
  }
</style>

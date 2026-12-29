<script lang="ts">
  import type { PageState } from "./page.svelte";

  type Props = { page: PageState; name: string; label: string; controls?: string };
  let { page, name, label, controls }: Props = $props();
</script>

<button
  class="btn opener"
  aria-expanded={page.isOpen(name)}
  aria-controls={controls}
  onclick={() => page.flip(name)}
>
  {label}
</button>

<style>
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
  :global(h2) .opener {
    margin-left: -12px;
    padding-inline: 6px;
    font-weight: inherit;
  }
</style>

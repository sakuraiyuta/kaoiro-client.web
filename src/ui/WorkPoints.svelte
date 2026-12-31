<script lang="ts">
  import { i18n } from "../i18n/index.svelte";

  let { count, compact = false }: { count: number; compact?: boolean } = $props();
  const cap = 8;
</script>

{#if count > 0}
  <span class={["points", { compact }]} role="img" aria-label={i18n.t.runningWork.points(count)}>
    {#each Array(Math.min(cap, count)) as _}
      <span class="point" aria-hidden="true"></span>
    {/each}
    {#if count > cap}<span class="number" aria-hidden="true">{count}</span>{/if}
  </span>
{/if}

<style>
  .points {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 5px;
    height: var(--seat-points-height, 20px);
    color: var(--wall-ink);
  }
  .point {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: currentColor;
    box-shadow: 0 0 4px var(--wall-edge);
  }
  .number {
    font-size: var(--fs-small);
    font-weight: 700;
  }
  .compact {
    gap: 3px;
    height: 15px;
  }
  .compact .point {
    width: 3px;
    height: 3px;
  }
</style>

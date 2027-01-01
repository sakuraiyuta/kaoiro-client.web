<script lang="ts">
  import { i18n } from "../i18n/index.svelte";

  let { count, compact = false }: { count: number; compact?: boolean } = $props();
  const cap = 8;
</script>

{#if count > 0}
  <span class={["points", { compact }]} role="img" aria-label={i18n.t.runningWork.points(count)}>
    {#each Array(Math.min(cap, count)) as _, index}
      <span
        class="point"
        aria-hidden="true"
        style:--point-index={index}
        onanimationstart={({ currentTarget }) =>
          // Later dots join the same wave as those already on screen.
          currentTarget.getAnimations().forEach((move) => (move.startTime = 0))}
      ></span>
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
    --point-drop: 0.5px;
    --point-rise: -2px;
    gap: 3px;
    height: 15px;
  }
  .compact .point {
    width: 3px;
    height: 3px;
  }
  @media (prefers-reduced-motion: no-preference) {
    .point {
      animation: drift 3.8s ease-in-out infinite;
      animation-delay: calc(-0.31s * var(--point-index));
    }
  }
  @keyframes drift {
    0%,
    100% {
      transform: translateY(var(--point-drop, 2px));
    }
    50% {
      transform: translateY(var(--point-rise, -4px));
    }
  }
</style>

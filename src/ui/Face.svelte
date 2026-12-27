<script lang="ts">
  import type { Persona } from "../protocol/types";
  import { useApp } from "./context";

  /** Decorative: the name is always next to it. */
  let { persona, state, height }: { persona: Persona | null; state: string; height: number } =
    $props();

  const images = $derived(useApp().workspace?.images);
  const set = $derived(persona?.spriteSet ?? "");
  const url = $derived(images?.url(set, state) ?? null);
  $effect(() => images?.load(set, state));
</script>

<span class={["face", state === "disconnected" && "away"]} style:height="{height}px">
  {#if url !== null}
    <img src={url} alt="" onerror={() => images?.broken(url)} />
  {:else}
    <span class="initial" style:width="{Math.min(64, height - 8)}px" aria-hidden="true">
      {[...(persona?.name ?? "?")][0] ?? "?"}
    </span>
  {/if}
</span>

<style>
  .face {
    display: flex;
    align-items: flex-end;
    justify-content: center;
  }
  img {
    height: 100%;
    max-width: 100%;
    object-fit: contain;
    object-position: bottom;
  }
  .away {
    filter: grayscale(1);
    opacity: 0.6;
  }
  .initial {
    display: grid;
    min-width: 0;
    aspect-ratio: 1;
    margin-bottom: 8px;
    border-radius: 50%;
    place-items: center;
    background: var(--paper-2);
    color: var(--sub);
    font-size: 24px;
    font-weight: 700;
  }
</style>

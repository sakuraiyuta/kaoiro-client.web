<script lang="ts">
  import type { Persona } from "../protocol/types";
  import { useApp } from "./context";
  import { pictureState } from "./desks";
  import type { Level } from "./levels";

  /** Decorative: the name is always next to it. */
  let {
    persona,
    state,
    height,
    level = null,
    tired = false,
  }: {
    persona: Persona | null;
    state: string;
    height: number;
    level?: Level | null;
    tired?: boolean;
  } = $props();

  const images = $derived(useApp().workspace?.images);
  const set = $derived(persona?.spriteSet ?? "");
  const picture = $derived(pictureState(state, tired));
  /** What this face showed last. Another persona does not keep it. */
  let last: { id?: string; url: string | null } = { url: null };
  const url = $derived.by(() => {
    const next = images?.url(set, picture, last.id === persona?.id ? last.url : null) ?? null;
    last = { id: persona?.id, url: next };
    return next;
  });
  $effect(() => images?.load(set, picture));
</script>

<span class={["face", state === "disconnected" && "away"]} style:height="{height}px">
  {#if url !== null}
    <img src={url} alt="" onerror={() => images?.broken(url)} />
  {:else}
    <span class="initial" style:width="{Math.min(64, height - 8)}px" aria-hidden="true">
      {[...(persona?.name ?? "?")][0] ?? "?"}
    </span>
  {/if}
  {#if level !== null}<span class="badge mark" data-level={level} aria-hidden="true"></span>{/if}
</span>

<style>
  .face {
    display: flex;
    align-items: flex-end;
    justify-content: center;
    position: relative;
  }
  .badge.mark {
    position: absolute;
    right: -7px;
    bottom: 5px;
    justify-content: center;
    width: 22px;
    height: 22px;
    padding: 0;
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
    font-size: var(--fs-initial);
    font-weight: 700;
  }
</style>

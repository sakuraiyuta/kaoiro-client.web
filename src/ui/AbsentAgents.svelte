<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { nameOf } from "./desks";
  import { placeLink } from "./router.svelte";

  /** Agents known only by name, so that they can still be opened and moved. */
  let { lobby, ids, desk }: { lobby: LobbyState; ids: readonly string[]; desk: string | null } =
    $props();
  const t = $derived(i18n.t.desks);
</script>

{#if ids.length > 0}
  <p>
    {lobby.agentsIncomplete ? t.stateUnknown(ids.length) : t.absent(ids.length)}:
    {#each ids as id (id)}
      <a href={placeLink({ desk, agent: id })}>{nameOf(lobby, id)}</a>
    {/each}
  </p>
{/if}

<style>
  p {
    display: flex;
    flex-wrap: wrap;
    gap: 0 12px;
    margin-top: 6px;
    color: var(--mat-sub);
    font-size: 13.5px;
  }
  a {
    color: var(--mat-ink);
    overflow-wrap: anywhere;
  }
</style>

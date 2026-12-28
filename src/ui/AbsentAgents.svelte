<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import DeleteAgent from "./DeleteAgent.svelte";
  import { nameOf } from "./desks";
  import RestoreAgent from "./RestoreAgent.svelte";
  import { placeLink } from "./router.svelte";

  /** Agents known only by name, so that they can still be opened and moved. */
  let { lobby, ids, desk }: { lobby: LobbyState; ids: readonly string[]; desk: string | null } =
    $props();
  const t = $derived(i18n.t.desks);
</script>

{#if ids.length > 0}
  <div class="absent">
    {lobby.agentsIncomplete ? t.stateUnknown(ids.length) : t.absent(ids.length)}:
    {#each ids as id (id)}
      <span>
        <a href={placeLink({ desk, agent: id })}>{nameOf(lobby, id)}</a>
        <RestoreAgent {lobby} agentId={id} control="restore {id}" />
        <DeleteAgent {lobby} agentId={id} control="delete {id}" />
      </span>
    {/each}
  </div>
{/if}

<style>
  .absent,
  span {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
    align-items: center;
  }
  .absent {
    margin-top: 6px;
    color: var(--mat-sub);
    font-size: var(--fs-small);
  }
  a {
    color: var(--mat-ink);
    overflow-wrap: anywhere;
  }
</style>

<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { membersByRoom } from "./rooms";

  let { lobby }: { lobby: LobbyState } = $props();

  const t = $derived(i18n.t);
  const groups = $derived(membersByRoom(lobby));
</script>

{#snippet agents(ids: readonly string[])}
  <ul>
    {#each ids as id (id)}
      {const agent = $derived(lobby.agents.get(id)!)}
      <li>
        <span title={id}>{agent.displayName}</span>
        <span class="state">{t.states[agent.state] ?? agent.state}</span>
      </li>
    {/each}
  </ul>
{/snippet}

{#if lobby.rooms === null}<p>{t.rooms.unknown}</p>{/if}
{#if lobby.agentsIncomplete || lobby.rooms?.incomplete}<p>{t.rooms.incomplete}</p>{/if}
<div class="rooms">
  {#each groups.rooms as { room, agentIds } (room.id)}
    <section class="paper">
      <h2>{room.name ?? (room.id === "lobby" ? t.rooms.lobby : room.id)}</h2>
      {#if agentIds.length === 0}<p>{t.rooms.empty}</p>{:else}{@render agents(agentIds)}{/if}
    </section>
  {/each}
  {#if groups.unplaced.length > 0}
    <section class="paper">
      <h2>{t.rooms.unknownRoom}</h2>
      {@render agents(groups.unplaced)}
    </section>
  {/if}
</div>

<style>
  .rooms {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
    gap: 20px;
  }
  section {
    padding: 16px 20px;
  }
  h2 {
    font-size: 17px;
    overflow-wrap: anywhere;
  }
  li {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 6px 0;
    border-top: 1px solid var(--line);
  }
  .state {
    color: var(--sub);
  }
</style>

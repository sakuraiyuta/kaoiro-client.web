<script lang="ts">
  import type { Envelope, LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import DeleteAgent from "./DeleteAgent.svelte";
  import { isPresent } from "./desks";
  import RestoreAgent from "./RestoreAgent.svelte";

  /** Those with a seat who are not connected, so that they can be brought back. */
  let { lobby, seats }: { lobby: LobbyState; seats: readonly Envelope[] } = $props();

  const app = useApp();
  const away = $derived(seats.filter((agent) => !isPresent(agent)));
</script>

{#if app.operator && away.length > 0}
  <div class="away">
    {#each away as agent (agent.agentId)}
      <RestoreAgent {lobby} agentId={agent.agentId} named />
      <DeleteAgent {lobby} agentId={agent.agentId} named />
    {/each}
  </div>
{/if}

<style>
  .away {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 12px;
    align-items: center;
    margin-top: 8px;
  }
</style>

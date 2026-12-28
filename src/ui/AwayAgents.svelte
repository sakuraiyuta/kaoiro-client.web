<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Envelope, LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import DeleteAgent from "./DeleteAgent.svelte";
  import { isPresent } from "./desks";
  import Fold from "./Fold.svelte";
  import type { PageState } from "./page.svelte";
  import { narrow } from "./screen";
  import RestoreAgent from "./RestoreAgent.svelte";

  /** Those with a seat who are not connected, so that they can be brought back. */
  let {
    lobby,
    page,
    seats,
    name = "away",
  }: {
    lobby: LobbyState;
    page: PageState;
    seats: readonly Envelope[];
    /** Which fold of the page this is. */
    name?: string;
  } = $props();

  const app = useApp();
  const away = $derived(seats.filter((agent) => !isPresent(agent)));
</script>

{#snippet controls()}
  <div class="away">
    {#each away as agent (agent.agentId)}
      {const id = $derived(agent.agentId)}
      <RestoreAgent {lobby} agentId={id} named control="restore {id}" />
      <DeleteAgent {lobby} agentId={id} named control="delete {id}" />
    {/each}
  </div>
{/snippet}

{#if app.operator && away.length > 0}
  {#if narrow.current}
    <Fold {page} {name} label={i18n.t.desks.absent(away.length)} offered>{@render controls()}</Fold>
  {:else}
    {@render controls()}
  {/if}
{/if}

<style>
  .away {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 12px;
    align-items: center;
    margin-top: 8px;
    overflow-wrap: anywhere;
  }
</style>

<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import type { Workspace } from "../workspace.svelte";
  import { useApp } from "./context";
  import { nameOf } from "./desks";

  /** What happened to marks that were not cleared for sure. A note stays until closed. */
  let { lobby, workspace }: { lobby: LobbyState; workspace: Workspace } = $props();

  const app = useApp();
  const t = $derived(i18n.t.waiting);

  /** What the server lists now, or null while that is not known. It does not say why. */
  function listed(agentId: string, id: string): boolean | null {
    const row = lobby.markers?.get(agentId);
    if (app.link.phase !== "live" || (row === undefined && lobby.markersIncomplete)) return null;
    return row?.markers.some((mark) => mark.id === id) === true;
  }
</script>

{#each workspace.markNotes as [key, { mark, refused }] (key)}
  {const now = $derived(listed(mark.agentId, mark.id))}
  <div class="paper" role="status">
    <p>
      <strong>{refused === null ? t.clearUnconfirmed : t.notCleared(i18n.reason(refused))}</strong>
    </p>
    <p>{nameOf(lobby, mark.agentId)}: {mark.reason}</p>
    {#if now !== null}<p>{now ? t.stillListed : t.notListed}</p>{/if}
    <button class="btn" onclick={() => workspace.markNotes.delete(key)}>{t.dismiss}</button>
  </div>
{/each}

<style>
  div {
    display: grid;
    gap: 6px;
    justify-items: start;
    margin-bottom: 14px;
    padding: 12px 22px 14px;
    font-size: 14px;
    overflow-wrap: anywhere;
  }
</style>

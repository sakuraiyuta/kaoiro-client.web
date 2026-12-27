<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { nameOf } from "./desks";
  import { deletable } from "./target";

  /**
   * The button that asks whether to delete an agent that is not connected. `named` says who it
   * is where the name is not next to it. `told` means that the server named it on this
   * connection, although no list has it yet.
   */
  let {
    lobby,
    agentId,
    named = false,
    told = false,
  }: { lobby: LobbyState; agentId: string; named?: boolean; told?: boolean } = $props();

  const app = useApp();
  const t = $derived(i18n.t.change);
  const name = $derived(nameOf(lobby, agentId));
  const now = $derived(deletable(lobby, agentId, told));
</script>

{#if app.operator && now.exists === true && now.isConnected === false}
  <button
    class="btn"
    disabled={app.changes?.canDelete(agentId) !== true}
    aria-label={named ? undefined : t.removeNamed(name)}
    onclick={() => app.changes?.askToDelete({ agentId, name, told })}
  >
    {named ? t.removeNamed(name) : t.remove}
  </button>
{/if}

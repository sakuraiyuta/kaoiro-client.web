<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { nameOf } from "./desks";
  import { deletable } from "./target";

  /**
   * The button that asks whether to delete an agent that is not connected. `named` says who it
   * is where the name is not next to it. `told` is the name that the person knows an agent by
   * which the server named on this connection, although no list has it yet.
   */
  let {
    lobby,
    agentId,
    named = false,
    told = null,
  }: { lobby: LobbyState; agentId: string; named?: boolean; told?: string | null } = $props();

  const app = useApp();
  const t = $derived(i18n.t.change);
  const listed = $derived(nameOf(lobby, agentId));
  const name = $derived(listed === agentId ? (told ?? agentId) : listed);
  const now = $derived(deletable(lobby, agentId, told !== null));
  const toldOn = $derived(told === null ? null : app.generation);
</script>

{#if app.operator && now.exists === true && now.isConnected === false}
  <button
    class="btn"
    disabled={app.changes?.canDelete(agentId) !== true}
    aria-label={named ? undefined : t.removeNamed(name)}
    onclick={() => app.changes?.askToDelete({ agentId, name, toldOn })}
  >
    {named ? t.removeNamed(name) : t.remove}
  </button>
{/if}

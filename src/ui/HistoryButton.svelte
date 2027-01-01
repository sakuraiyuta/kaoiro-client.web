<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { nameOf } from "./desks";

  /** Opens the history of the status line of an agent that has one, also a cleared one. */
  let {
    lobby,
    agentId,
    seat = false,
  }: { lobby: LobbyState; agentId: string; seat?: boolean } = $props();

  const app = useApp();
  const t = $derived(i18n.t.statusHistory);

  function open(): void {
    if (app.workspace) app.workspace.historyOf = agentId;
  }
</script>

{#if lobby.statusLines?.has(agentId)}
  <button
    class={seat ? "btn" : "link"}
    data-control="history {agentId}"
    aria-label={t.title(nameOf(lobby, agentId))}
    onclick={open}
  >
    {t.open}
  </button>
{/if}

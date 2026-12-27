<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { contextUse, modelOf } from "./desks";

  /** What tells an agent from others of the same name. */
  let { lobby, agentId }: { lobby: LobbyState; agentId: string } = $props();

  const agent = $derived(lobby.agents.get(agentId));
  const context = $derived(agent === undefined ? null : contextUse(agent));
  const facts = $derived(
    agent === undefined
      ? []
      : [modelOf(agent), context === null ? null : i18n.t.agent.context(context)].filter(
          (part) => part !== null,
        ),
  );
</script>

{#if facts.length > 0}<p>{facts.join(" · ")}</p>{/if}
<p class="id">{agentId}</p>

<style>
  .id {
    font-size: 12px;
    overflow-wrap: anywhere;
  }
</style>

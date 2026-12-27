<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { contextUse, isPresent, modelOf } from "./desks";
  import { permissionOf } from "./launch";

  /** What tells an agent from others of the same name. */
  let { lobby, agentId }: { lobby: LobbyState; agentId: string } = $props();

  const agent = $derived(lobby.agents.get(agentId));
  const context = $derived(agent === undefined ? null : contextUse(agent));
  const app = useApp();
  // A viewer is not told, and what an agent said before it went away applies no more.
  const permission = $derived.by(() => {
    if (!app.operator || agent === undefined || !isPresent(agent)) return null;
    const t = i18n.t.launch;
    const words = { ...t.modes, ...t.sandboxes, ...t.approvals };
    const values = permissionOf(agent);
    return values === null
      ? t.reportsNone
      : `${t.permission}: ${values.map((value) => words[value] ?? value).join(" · ")}`;
  });
  const facts = $derived(
    agent === undefined
      ? []
      : [modelOf(agent), context === null ? null : i18n.t.agent.context(context)].filter(
          (part) => part !== null,
        ),
  );
</script>

{#if facts.length > 0}<p>{facts.join(" · ")}</p>{/if}
{#if permission !== null}<p>{permission}</p>{/if}
<p class="id">{agentId}</p>

<style>
  .id {
    font-size: 12px;
    overflow-wrap: anywhere;
  }
</style>

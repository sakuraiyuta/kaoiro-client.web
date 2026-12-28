<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { contextUse, isPresent, modelOf } from "./desks";
  import { permissionOf, type Permission } from "./launch";
  import UsageLines from "./UsageLines.svelte";

  /** What tells an agent from others of the same name. */
  let {
    lobby,
    agentId,
    limits = true,
  }: { lobby: LobbyState; agentId: string; limits?: boolean } = $props();

  const agent = $derived(lobby.agents.get(agentId));
  const context = $derived(agent === undefined ? null : contextUse(agent));
  const app = useApp();
  // A viewer is not told, and what an agent said before it went away applies no more.
  const permission = $derived.by(() => {
    if (!app.operator || agent === undefined || !isPresent(agent)) return null;
    const t = i18n.t.launch;
    const reported = permissionOf(agent);
    return reported === null ? t.reportsNone : `${t.permission}: ${wordsOf(reported).join(" · ")}`;
  });
  function wordsOf(reported: Permission): string[] {
    const t = i18n.t.launch;
    if ("mode" in reported) return [t.modes[reported.mode] ?? reported.mode];
    const { sandbox, approval, network, advisory } = reported;
    return [
      ...(sandbox === null ? [] : [t.sandboxes[sandbox] ?? sandbox]),
      network === null ? t.networkUnknown : network ? t.networkOn : t.networkOff,
      ...(approval === null ? [] : [t.approvals[approval] ?? approval]),
      ...(advisory ? [t.advisory] : []),
    ];
  }
  const facts = $derived(
    agent === undefined
      ? []
      : [modelOf(agent), context === null ? null : i18n.t.agent.context(context)].filter(
          (part) => part !== null,
        ),
  );
</script>

{#if facts.length > 0}<p>{facts.join(" · ")}</p>{/if}
<!-- A viewer is not told, and the numbers of one that went away apply no more. -->
{#if limits && app.operator && agent !== undefined && isPresent(agent)}<UsageLines {agent} />{/if}
{#if permission !== null}<p>{permission}</p>{/if}
<p class="id">{agentId}</p>

<style>
  .id {
    font-size: 12px;
    overflow-wrap: anywhere;
  }
</style>

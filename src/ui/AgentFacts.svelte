<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { isRecord } from "../protocol/parse";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { contextUse, isPresent, modelOf } from "./desks";
  import { permissionOf, type Permission } from "./launch";
  import { reportOf } from "./permission";
  import { CONTEXT_WARNING } from "./levels";
  import UsageLines from "./UsageLines.svelte";

  /** What tells an agent from others of the same name. */
  let {
    lobby,
    agentId,
    limits = true,
    use = true,
    pendingSetting = true,
  }: {
    lobby: LobbyState;
    agentId: string;
    limits?: boolean;
    /** Says the use of the context, unless it stands below the head. */
    use?: boolean;
    pendingSetting?: boolean;
  } = $props();

  const agent = $derived(lobby.agents.get(agentId));
  const context = $derived(agent === undefined ? null : contextUse(agent));
  const app = useApp();
  // A viewer is not told, and what an agent said before it went away applies no more.
  const permission = $derived.by(() => {
    if (!app.operator || agent === undefined || !isPresent(agent)) return null;
    const t = i18n.t.launch;
    const report = reportOf(agent);
    const control = agent.ext.permission_control;
    const effective = isRecord(control) && isRecord(control.effective) ? control.effective : null;
    const mode = isRecord(effective?.permission) && effective.permission.enforcement === "mode";
    const nested = mode ? null : report?.inForce;
    const reported =
      (nested && (nested.sandbox !== null || nested.approval !== null) ? nested : null) ??
      permissionOf(agent);
    if (reported !== null) return `${t.permission}: ${wordsOf(reported).join(" · ")}`;
    if (report?.setting.status === "pending") {
      const words = wordsOf(report.setting.requested, true);
      if (words.length > 0) {
        return pendingSetting
          ? i18n.t.permission.setting(words.join(" · "), i18n.t.permission.states.pending!)
          : null;
      }
    }
    return t.reportsNone;
  });
  function wordsOf(reported: Permission, partial = false): string[] {
    const t = i18n.t.launch;
    if ("mode" in reported) return [t.modes[reported.mode] ?? reported.mode];
    const { sandbox, approval, network, advisory } = reported;
    const words = [
      ...(sandbox === null ? [] : [t.sandboxes[sandbox] ?? sandbox]),
      ...(network === null
        ? partial
          ? []
          : [t.networkUnknown]
        : [network ? t.networkOn : t.networkOff]),
      ...(approval === null ? [] : [t.approvals[approval] ?? approval]),
    ];
    return [...words, ...(advisory && words.length > 0 ? [t.advisory] : [])];
  }
  /** A use of the context that asks for attention has its mark. */
  const facts = $derived(
    (agent === undefined
      ? []
      : [
          { words: modelOf(agent), isWarning: false },
          {
            words: context === null || !use ? null : i18n.t.agent.context(context),
            isWarning: context !== null && context >= CONTEXT_WARNING,
          },
        ]
    ).flatMap(({ words, isWarning }) => (words === null ? [] : [{ words, isWarning }])),
  );
</script>

{#if facts.length > 0}
  <p>
    {#each facts as { words, isWarning }, at (words)}
      {#if at > 0}<span>{" · "}</span>{/if}
      <span class={{ mark: isWarning }} data-level={isWarning ? "attention" : undefined}>
        {words}
      </span>
    {/each}
  </p>
{/if}
<!-- A viewer is not told, and the numbers of one that went away apply no more. -->
{#if limits && app.operator && agent !== undefined && isPresent(agent)}<UsageLines {agent} />{/if}
{#if permission !== null}<p>{permission}</p>{/if}
<p class="id">{agentId}</p>

<style>
  .id {
    font-size: var(--fs-small);
    overflow-wrap: anywhere;
  }
</style>

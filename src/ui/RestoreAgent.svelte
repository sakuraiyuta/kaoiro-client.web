<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { connected } from "../launches.svelte";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { nameOf } from "./desks";
  import { hostOf } from "./launch";

  /**
   * The conversation shows the hint in full. Beside Delete, keep a focusable
   * button with the reason even when the host is not available.
   */
  let {
    lobby,
    agentId,
    full = false,
    paired = false,
    control,
  }: {
    lobby: LobbyState;
    agentId: string;
    full?: boolean;
    paired?: boolean;
    /** The name of this button in both layouts, for the focus; see `focus.ts`. */
    control?: string;
  } = $props();

  const app = useApp();
  const t = $derived(i18n.t.launch);
  const id = $props.id();
  const name = $derived(nameOf(lobby, agentId));
  const host = $derived(hostOf(agentId));
  const reachable = $derived(lobby.hosts?.hosts.has(host) === true);
  const unknown = $derived(lobby.hosts === null || lobby.hosts.incomplete);
  const hint = $derived(reachable ? t.restoreHint : unknown ? t.hostUnknown : t.noHost);
  const ready = $derived(reachable && app.launches?.canAsk(agentId) === true);
</script>

{#if app.operator && connected(lobby, agentId) === false}
  {#if reachable || paired}
    <button
      data-check-press
      class={["btn", { restore: paired }]}
      data-control={control}
      disabled={!paired && !ready}
      aria-disabled={paired ? !ready : undefined}
      aria-label={full ? undefined : t.restoreNamed(name)}
      aria-describedby={full || paired ? id : undefined}
      title={full ? undefined : hint}
      onclick={() => ready && app.launches?.ask("restore", agentId, host)}
    >
      {t.restore}
    </button>
    {#if full || paired}<p class="hint" {id} hidden={paired}>{hint}</p>{/if}
  {:else}
    <small>{hint}</small>
  {/if}
{/if}

<style>
  .restore {
    color: var(--go-text);
    border-color: currentColor;
  }
  .hint {
    font-size: var(--fs-small);
  }
</style>

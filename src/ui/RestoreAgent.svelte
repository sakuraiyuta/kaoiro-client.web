<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { connected } from "../launches.svelte";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { nameOf } from "./desks";
  import { hostOf } from "./launch";

  /**
   * Brings back an agent that is not connected. `full` also says what that does, `named`
   * says who it is where the name is not next to it.
   */
  let {
    lobby,
    agentId,
    full = false,
    named = false,
    control,
  }: {
    lobby: LobbyState;
    agentId: string;
    full?: boolean;
    named?: boolean;
    /** The name of this button in both layouts, for the focus; see `focus.ts`. */
    control?: string;
  } = $props();

  const app = useApp();
  const t = $derived(i18n.t.launch);
  const id = $props.id();
  const name = $derived(nameOf(lobby, agentId));
  const host = $derived(hostOf(agentId));
  const reachable = $derived(lobby.hosts?.hosts.has(host) === true);
  const hostUnknown = $derived(lobby.hosts === null || lobby.hosts.incomplete);
</script>

{#if app.operator && connected(lobby, agentId) === false}
  {#if reachable}
    <button
      class="btn"
      data-control={control}
      disabled={app.launches?.canAsk(agentId) !== true}
      aria-label={full || named ? undefined : t.restoreNamed(name)}
      aria-describedby={full ? id : undefined}
      title={full ? undefined : t.restoreHint}
      onclick={() => app.launches?.ask("restore", agentId, host)}
    >
      {named ? t.restoreNamed(name) : t.restore}
    </button>
    {#if full}<p class="hint" {id}>{t.restoreHint}</p>{/if}
  {:else}
    <small>{named ? `${name}: ` : ""}{hostUnknown ? t.hostUnknown : t.noHost}</small>
  {/if}
{/if}

<style>
  .hint {
    font-size: var(--fs-small);
  }
</style>

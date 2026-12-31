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
  const wait = $derived(app.launches?.waitOf(agentId) ?? null);
  const reply = $derived(
    app.launches?.notes.find(
      (n) => n.agentId === agentId && (n.action === "restore" || n.action === "restart"),
    )?.reply,
  );
  const keep = $derived(wait !== null || reply === "waiting" || reply === "unconfirmed");
  const hint = $derived(
    wait === "restart"
      ? t.restart.wait
      : wait === "restore"
        ? t.restoreWait
        : reachable
          ? t.restoreHint
          : unknown
            ? t.hostUnknown
            : t.noHost,
  );
  const ready = $derived(reachable && wait === null && app.launches?.canAsk(agentId) === true);
</script>

{#if app.operator && connected(lobby, agentId) === false}
  {#if reachable || paired || keep}
    <button
      data-check-press
      class={["btn", "restore", { paired }]}
      data-control={control}
      aria-disabled={!ready}
      aria-label={full ? undefined : t.restoreNamed(name)}
      aria-describedby={id}
      title={full ? undefined : hint}
      onclick={() => ready && app.launches?.ask("restore", agentId, host)}
    >
      {t.restore}
    </button>
    <span class="hint" {id} hidden={!full}>{hint}</span>
  {:else}
    <small>{hint}</small>
  {/if}
{/if}

<style>
  .paired {
    color: var(--go-text);
    border-color: currentColor;
  }
  .hint {
    font-size: var(--fs-small);
  }
</style>

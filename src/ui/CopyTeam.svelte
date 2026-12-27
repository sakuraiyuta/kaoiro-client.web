<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { useApp } from "./context";
  import CopyDialog from "./CopyDialog.svelte";

  /** The button that starts a new team like the one at a desk. */
  let { desk, agentIds }: { desk: string; agentIds: readonly string[] } = $props();

  const app = useApp();
  const ready = $derived(app.link.phase === "live" && app.link.lobby?.hosts != null);
  // The team as it was when the dialog was opened.
  let opened = $state.raw<{ desk: string; agentIds: readonly string[] } | null>(null);
  // One that ended with the role does not begin anew when the role is back.
  $effect(() => {
    if (!app.operator) opened = null;
  });
</script>

{#if app.operator && agentIds.length > 0}
  <button class="btn" disabled={!ready} onclick={() => (opened = { desk, agentIds })}>
    {i18n.t.copy.open}
  </button>
{/if}
{#if app.operator && opened !== null}
  <CopyDialog {...opened} onclose={() => (opened = null)} />
{/if}

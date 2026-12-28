<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { useApp } from "./context";
  import type { PageState } from "./page.svelte";

  /** The button that starts a new team like the one at a desk. */
  let {
    page,
    roomId,
    desk,
    agentIds,
  }: { page: PageState; roomId: string; desk: string; agentIds: readonly string[] } = $props();

  const app = useApp();
  const ready = $derived(app.link.phase === "live" && app.link.lobby?.hosts != null);
</script>

{#if app.operator && agentIds.length > 0}
  <!-- The team as it is when the dialog is opened. -->
  <button
    class="btn"
    data-control="copy {roomId}"
    disabled={!ready}
    onclick={() => page.open({ kind: "copy", desk, agentIds })}
  >
    {i18n.t.copy.open}
  </button>
{/if}

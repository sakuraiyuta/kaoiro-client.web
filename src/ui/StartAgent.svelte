<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { useApp } from "./context";
  import StartDialog from "./StartDialog.svelte";

  /** The button that starts an agent at a desk or in the waiting room. */
  let { room }: { room: string } = $props();

  const app = useApp();
  // Where the dialog was opened stays its first choice.
  let opened = $state<string | null>(null);
</script>

{#if app.operator && app.link.lobby?.rooms != null}
  <button class="btn" disabled={app.link.phase !== "live"} onclick={() => (opened = room)}>
    {i18n.t.launch.open}
  </button>
{/if}
{#if opened !== null}<StartDialog room={opened} onclose={() => (opened = null)} />{/if}

<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { useApp } from "./context";

  /** The button that resets a desk. Its dialog belongs to the page, which has one. */
  let { roomId }: { roomId: string } = $props();

  const app = useApp();
  const listed = $derived(app.link.lobby?.rooms?.rooms.some(({ id }) => id === roomId));
</script>

{#if app.operator && listed}
  <button
    class="btn gone"
    data-control="reset {roomId}"
    disabled={app.link.phase !== "live"}
    onclick={() => app.changes?.askToReset(roomId)}
  >
    {i18n.t.deskReset.open}
  </button>
{/if}

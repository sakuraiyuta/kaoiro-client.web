<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { useApp } from "./context";

  /**
   * The button that resets a desk, or with null all of them. Its dialog belongs to the page,
   * which has one.
   */
  let { roomId }: { roomId: string | null } = $props();

  const app = useApp();
  const listed = $derived(
    roomId === null || app.link.lobby?.rooms?.rooms.some(({ id }) => id === roomId),
  );
</script>

{#if app.operator && listed}
  <button
    class="btn gone"
    data-control="reset {roomId ?? 'all'}"
    disabled={app.link.phase !== "live"}
    onclick={() => app.changes?.askToReset(roomId)}
  >
    {roomId === null ? i18n.t.deskReset.openAll : i18n.t.deskReset.open}
  </button>
{/if}

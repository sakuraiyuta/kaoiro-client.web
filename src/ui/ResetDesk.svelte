<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { useApp } from "./context";
  import { LOBBY } from "./desks";

  /**
   * The button that resets a desk, or with null all of them. Its dialog belongs to the page,
   * which has one.
   */
  let { roomId }: { roomId: string | null } = $props();

  const app = useApp();
  const t = $derived(i18n.t.deskReset);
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
    {roomId === null ? t.openAll : roomId === LOBBY ? t.openLobby : t.open}
  </button>
{/if}

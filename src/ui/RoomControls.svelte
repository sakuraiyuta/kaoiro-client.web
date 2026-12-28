<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { useApp } from "./context";
  import { LOBBY } from "./desks";
  import type { PageState } from "./page.svelte";

  /** The button that creates a room, or one of those for the actions on a room. */
  let {
    page,
    roomId = null,
    action,
  }: { page: PageState; roomId?: string | null; action: "create" | "rename" | "remove" } = $props();

  const app = useApp();
  const t = $derived(i18n.t.roomActions);
  const live = $derived(app.link.phase === "live");
  const rooms = $derived(app.link.lobby?.rooms ?? null);
  const room = $derived(rooms?.rooms.find((other) => other.id === roomId) ?? null);
  const offered = $derived(roomId === null ? rooms !== null : room !== null && room.id !== LOBBY);
</script>

{#if app.operator && offered}
  <div class="actions">
    {#if action === "remove"}
      <button
        class="btn gone"
        data-control="remove {roomId}"
        disabled={!live}
        onclick={() => page.open({ kind: "delete", room: room! })}
      >
        {t.remove}
      </button>
    {:else}
      <button
        class="btn"
        data-control={action === "create" ? "create" : `rename ${roomId}`}
        disabled={!live}
        onclick={() =>
          page.open(action === "create" ? { kind: "create" } : { kind: "rename", room: room! })}
      >
        {t[action]}
      </button>
    {/if}
  </div>
{/if}

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin: 6px 0;
  }
</style>

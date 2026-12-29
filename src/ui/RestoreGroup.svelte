<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { connected } from "../launches.svelte";
  import { useApp } from "./context";
  import { nameOf, type Team } from "./desks";
  import type { PageState } from "./page.svelte";

  let { page, teams }: { page: PageState; teams: (Team | null)[] } = $props();
  const app = useApp();
  const lobby = $derived(app.link.lobby!);
  const rows = $derived(
    teams.flatMap((team) => {
      if (!team) return [];
      return [...team.seats.map((a) => a.agentId), ...team.absent]
        .filter((id) => !lobby.deleted.has(id) && connected(lobby, id) === false)
        .map((id) => ({ id, room: team.room, name: nameOf(lobby, id) }));
    }),
  );
</script>

{#if app.operator && rows.length >= 2}
  <button
    class="btn"
    data-control="restore-group"
    disabled={app.link.phase !== "live"}
    onclick={() => page.open({ kind: "restore", rows })}
  >
    {i18n.t.launch.together}
  </button>
{/if}

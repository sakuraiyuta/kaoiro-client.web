<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Room } from "../protocol/types";
  import { useApp } from "./context";
  import { leadOf, nameOf } from "./desks";
  import type { PageState } from "./page.svelte";

  let { room, page }: { room: Room; page?: PageState } = $props();
  const app = useApp();
  const lobby = $derived(app.link.lobby);
  const t = $derived(i18n.t.desk);
</script>

{#if app.operator && lobby}
  {#if page && room.lead !== undefined}
    <button
      class="btn"
      data-control="lead {room.id}"
      disabled={app.link.phase !== "live"}
      onclick={(event) => {
        event.currentTarget.focus();
        page?.open({ kind: "lead", room });
      }}
    >
      {t.changeLead}
    </button>
  {:else if !page}
    <p class="choice">
      {#if room.lead === undefined}{t.unknownLead}
      {:else if room.lead === null}{t.noLead}
      {:else}
        {t.lead} · <bdi>{leadOf(lobby, room) ? nameOf(lobby, room.lead) : t.unverified}</bdi>
        (<bdi>{room.lead}</bdi>)
      {/if}
    </p>
  {/if}
{/if}

<style>
  .choice {
    overflow-wrap: anywhere;
    margin: 6px 0;
  }
</style>

<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import CloseMatter from "./CloseMatter.svelte";
  import ClosedMatters from "./ClosedMatters.svelte";
  import { useApp } from "./context";
  import { LOBBY } from "./desks";
  import Markdown from "./Markdown.svelte";

  /** Open matters without a desk, and the closed ones of all rooms. */
  let { lobby }: { lobby: LobbyState } = $props();

  const app = useApp();
  const t = $derived(i18n.t.matters);
  // Without a list of rooms nothing can be said about where a matter belongs.
  const listed = $derived.by(() => {
    const { matters, rooms } = lobby;
    if (matters.kind !== "known") return [];
    if (rooms === null) return matters.open;
    const ids = new Set(rooms.rooms.map((room) => room.id));
    // The waiting room has no desk, and another client can open a matter there.
    return matters.open.filter((matter) => matter.roomId === LOBBY || !ids.has(matter.roomId));
  });
  let closedShown = $state(false);
</script>

{#if app.link.capabilities.matters === "v1"}
  <section>
    {#if lobby.matters.kind === "unknown"}
      <p>{t.unknown}</p>
    {:else if lobby.matters.kind === "unavailable"}
      <p>{t.unavailable}</p>
    {:else}
      {#if listed.length > 0}
        <h2>{lobby.rooms === null ? t.openOnes : t.noDesk}</h2>
        <ul>
          {#each listed as matter (matter.id)}
            <li class="paper">
              <h3>{matter.title}</h3>
              <p class="sub">{t.roomThen(matter.roomName ?? t.unnamed)}</p>
              {#if matter.goal !== null}<Markdown text={matter.goal} />{/if}
              <CloseMatter {matter} />
            </li>
          {/each}
        </ul>
      {/if}
      <button class="link" aria-expanded={closedShown} onclick={() => (closedShown = !closedShown)}>
        {t.closedAll}
      </button>
      {#if closedShown}<div class="paper closed"><ClosedMatters /></div>{/if}
    {/if}
  </section>
{/if}

<style>
  section {
    margin-top: 32px;
  }
  h2 {
    font-size: var(--fs-statement);
  }
  h3 {
    font-size: var(--fs-statement);
    overflow-wrap: anywhere;
  }
  ul {
    display: grid;
    gap: 14px;
    margin: 8px 0 12px;
  }
  li {
    display: grid;
    gap: 6px;
    justify-items: start;
    padding: 14px 20px 16px;
  }
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
    overflow-wrap: anywhere;
  }
  .link {
    color: var(--mat-ink);
  }
  .closed {
    margin-top: 8px;
    padding: 8px 20px 12px;
  }
</style>

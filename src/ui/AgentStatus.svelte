<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import FoldButton from "./FoldButton.svelte";
  import HistoryButton from "./HistoryButton.svelte";
  import { PageState } from "./page.svelte";
  import { cramped } from "./screen";
  import { leavesOut } from "./status-parts";
  import StatusText from "./StatusText.svelte";

  /** The status line in the view of one agent. See docs/specs/dashboard-gaps.md. */
  let { lobby, agentId }: { lobby: LobbyState; agentId: string } = $props();

  const id = $props.id();
  const t = $derived(i18n.t.agent);
  /** Open or closed lasts as long as the view, and is not stored. */
  const page = new PageState();
  const open = $derived(page.isOpen("status"));
  /** With little room nothing of the line is shown until it is opened. */
  const shown = $derived(!cramped.current || open);
  const line = $derived(lobby.statusLines?.get(agentId));
  /** Only a written line has a time to say; a cleared one has History alone. */
  const written = $derived(line?.head == null ? null : line.updatedAt);
  const more = $derived(line !== undefined && leavesOut(line));
</script>

<section aria-label={t.workStatus}>
  <div class="row">
    {#if cramped.current}
      <FoldButton {page} name="status" label={t.workStatus} controls={shown ? id : undefined} />
    {:else}
      <h3>{t.workStatus}</h3>
    {/if}
    {#if written !== null}
      <time datetime={written}>
        {cramped.current ? i18n.shortMoment(written) : i18n.t.desk.written(i18n.moment(written))}
      </time>
    {/if}
    <HistoryButton {lobby} {agentId} />
  </div>
  {#if shown}
    <div class="text" {id}>
      <StatusText {lobby} {agentId} inParts bare brief={!open} />
    </div>
    {#if !cramped.current && (open || more)}
      <button
        class="link more"
        aria-expanded={open}
        aria-controls={id}
        onclick={() => page.flip("status")}
      >
        {open ? t.showLess : t.showAll}
      </button>
    {/if}
  {/if}
</section>

<style>
  /*
   * The text takes what room there is, down to a line, and scrolls, so that the log keeps its 120
   * pixels and the field stays. Beyond that the section scrolls, then the view.
   */
  section {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 4px;
    padding: 8px 20px 10px;
    border-bottom: 1px solid var(--line);
    line-height: 1.5;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    align-items: center;
  }
  h3,
  time {
    font-size: var(--fs-small);
  }
  time {
    color: var(--sub);
  }
  .row :global(.opener) {
    margin-left: 0;
  }
  /* Only a section with its text gives way; a closed one keeps its line. */
  section:has(> .text) {
    flex: 0 1 auto;
    min-height: 5em;
    overflow-y: auto;
  }
  .text {
    flex: 0 1 auto;
    min-height: 1.5em;
    max-height: 40dvh;
    overflow-y: auto;
  }
  .more {
    align-self: flex-start;
  }
  @media (max-width: 640px) {
    section {
      padding: 6px 14px 8px;
    }
    .text {
      max-height: none;
    }
  }
</style>

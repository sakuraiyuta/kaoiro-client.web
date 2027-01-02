<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { onDestroy } from "svelte";
  import { useApp } from "./context";
  import FoldButton from "./FoldButton.svelte";
  import HistoryButton from "./HistoryButton.svelte";
  import StatusText from "./StatusText.svelte";

  /** The status line in the view of one agent. See docs/specs/dashboard-gaps.md. */
  let { lobby, agentId }: { lobby: LobbyState; agentId: string } = $props();

  const app = useApp();
  const id = $props.id();
  const t = $derived(i18n.t.agent);
  // A fold of the page: closed when the conversation opens, open again after a reload.
  const page = app.router.page;
  const fold = $derived(`status:${agentId}`);
  const open = $derived(page.isOpen(fold));
  onDestroy(() => page.folds.delete(fold));
  const line = $derived(lobby.statusLines?.get(agentId));
  /** Only a written line has a time to say; a cleared one has History alone. */
  const written = $derived(line?.head == null ? null : line.updatedAt);
</script>

<section aria-label={t.workStatus}>
  <div class="row">
    <!-- One line in every window: the text comes only when it is asked for. -->
    <FoldButton {page} name={fold} label={t.workStatus} controls={open ? id : undefined} />
    {#if written !== null}
      <time datetime={written}>{i18n.shortMoment(written)}</time>
    {/if}
    <HistoryButton {lobby} {agentId} />
  </div>
  {#if open}
    <div class="text" {id}>
      <StatusText {lobby} {agentId} inParts bare />
    </div>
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
  @media (max-width: 640px) {
    section {
      padding: 6px 14px 8px;
    }
    .text {
      max-height: none;
    }
  }
</style>

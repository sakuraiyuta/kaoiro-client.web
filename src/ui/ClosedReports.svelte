<script lang="ts">
  import Explanation from "./Explanation.svelte";
  import { onMount } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { Matter } from "../protocol/types";
  import { useApp } from "./context";
  import Panel from "./Panel.svelte";
  import Report from "./Report.svelte";
  import { authors, readingOf, type Reading } from "./reports";

  /**
   * The last reports of a closed matter. It asks once, when it is opened, and what comes is
   * gone with it; see docs/specs/desk-sheet.md.
   */
  let { matter }: { matter: Matter } = $props();

  const app = useApp();
  const t = $derived(i18n.t.reports);
  let reading = $state.raw<Reading | null>(null);

  const rows = $derived(
    reading && app.link.lobby
      ? authors(app.link.lobby, reading.kind === "rows" ? reading.rows : [], reading.panels)
      : [],
  );

  onMount(() => {
    const offered = app.link.capabilities.panels === "v1";
    void app
      .request("read_closed_sheet", { matter_id: matter.id })
      .then((outcome) => (reading = readingOf(outcome, matter, offered)));
  });
</script>

<div role="status">
  {#if reading === null}
    <p>{t.reading}</p>
  {:else if reading.kind === "none"}
    <p>{reading.panels?.size ? i18n.t.panels.none : t.none}</p>
  {:else if reading.kind === "failed"}
    <p>{t.failed}</p>
  {/if}
</div>
{#if reading?.panels === null}<p>{i18n.t.panels.failed}</p>{/if}
{#if rows.length}
  <p class="sub">{i18n.t.explanation.source}</p>
  <Explanation keys={["reports.unchecked"]} subject="words" />
  <ul>
    {#each rows as row (row.agentId)}
      <li>
        <h5><bdi>{row.displayName}</bdi></h5>
        {#if row.report}<Report row={row.report} />{/if}
        {#if row.panel}<Panel panel={row.panel} name={row.displayName} heading="h6" />{/if}
      </li>
    {/each}
  </ul>
{/if}

<style>
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  li {
    padding: 8px 0;
    border-top: 1px solid var(--line);
  }
  h5 {
    margin: 0;
    font-size: var(--fs-text);
    overflow-wrap: anywhere;
  }
</style>

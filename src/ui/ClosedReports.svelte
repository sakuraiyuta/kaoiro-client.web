<script lang="ts">
  import { onMount } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { Matter } from "../protocol/types";
  import { useApp } from "./context";
  import Report from "./Report.svelte";
  import { readingOf, type Reading } from "./reports";

  /**
   * The last reports of a closed matter. It asks once, when it is opened, and what comes is
   * gone with it; see docs/specs/desk-sheet.md.
   */
  let { matter }: { matter: Matter } = $props();

  const app = useApp();
  const t = $derived(i18n.t.reports);
  let reading = $state.raw<Reading | null>(null);

  onMount(() => {
    void app
      .request("read_closed_sheet", { matter_id: matter.id })
      .then((outcome) => (reading = readingOf(outcome, matter)));
  });
</script>

<div role="status">
  {#if reading === null}
    <p>{t.reading}</p>
  {:else if reading.kind === "none"}
    <p>{t.none}</p>
  {:else if reading.kind === "failed"}
    <p>{t.failed}</p>
  {/if}
</div>
{#if reading?.kind === "rows"}
  <p class="sub">{t.unchecked}</p>
  <ul>
    {#each reading.rows as row (row.agentId)}
      <li>
        <h5><bdi>{row.displayName}</bdi></h5>
        <Report {row} />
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

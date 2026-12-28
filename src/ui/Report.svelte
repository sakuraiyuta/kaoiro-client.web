<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { SheetRow } from "../protocol/types";
  import Course from "./Course.svelte";

  /** One report: what was reached, the next step and the course. All of it is plain text. */
  let { row, lead = false }: { row: SheetRow; lead?: boolean } = $props();

  const t = $derived(i18n.t);
</script>

{#if !lead}
  <p><time datetime={row.reportedAt}>{t.reports.reportedAt(i18n.moment(row.reportedAt))}</time></p>
{/if}
<p class={["said", { statement: lead }]}>{row.reached}</p>
{#if row.next !== null}
  <p class="said">{t.desk.next} <bdi>{row.next}</bdi></p>
{/if}
{#if row.course.length > 0}
  {#if lead}<h3>{t.reports.course}</h3>{/if}
  <Course course={row.course} {lead} />
{/if}

<style>
  p {
    margin-top: 4px;
  }
  .said {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .statement {
    font-size: var(--fs-statement);
    font-weight: 700;
    line-height: 1.6;
  }
  h3 {
    margin-top: 12px;
  }
</style>

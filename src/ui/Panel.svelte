<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Panel } from "../protocol/panels";
  import PanelBody from "./PanelBody.svelte";

  type Props = {
    panel: Panel;
    name: string;
    heading?: "h2" | "h3" | "h4" | "h5" | "h6";
    left?: boolean;
  };
  let { panel, name, heading = "h4", left = false }: Props = $props();

  const t = $derived(i18n.t);
  const written = $derived.by(() => {
    const date = new Date(panel.reportedAt);
    return Number.isNaN(date.getTime())
      ? null
      : `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
  });
</script>

<article>
  <p>
    <strong>{t.panels.only}</strong>
    {#if name !== panel.agentId}<bdi>{name}</bdi>{/if}
    <bdi>{panel.agentId}</bdi>
    {#if written === null}
      <span>—</span>
    {:else}
      <time datetime={panel.reportedAt}>
        <span>{i18n.moment(panel.reportedAt)}</span> <span>({written})</span>
      </time>
    {/if}
    {#if left}<b>{t.reports.left}</b>{/if}
  </p>
  {#if panel.body.catalogId !== null}
    <PanelBody body={panel.body} {heading} />
  {:else if panel.body.text === null}
    {t.panels.unsafe}
  {:else}
    {#each panel.body.text.split("\n") as line}<div dir="auto">{line}</div>{/each}
  {/if}
</article>

<style>
  article {
    grid-column: 1 / -1;
    min-width: 0;
    contain: inline-size;
    margin-top: 12px;
    padding: 12px;
    overflow: clip;
    overflow-wrap: anywhere;
    border: 1px solid var(--line);
    font-size: var(--fs-text);
  }
  p {
    display: flex;
    flex-wrap: wrap;
    gap: 0 12px;
    margin-bottom: 6px;
    color: var(--sub);
    font-size: var(--fs-small);
  }
  time span {
    display: inline-block;
    max-width: 100%;
  }
  bdi,
  div {
    white-space: pre-wrap;
    overflow: clip;
  }
  div {
    min-height: 1lh;
  }
</style>

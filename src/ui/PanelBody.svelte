<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Panel } from "../protocol/panels";
  import Assignments from "./Assignments.svelte";

  type Body = Extract<Panel["body"], { catalogId: string }>;
  let { body, heading }: { body: Body; heading: "h2" | "h3" | "h4" | "h5" | "h6" } = $props();
  const table = $derived(body.blocks.find((p) => p.component === "Table"));
  const split = $derived(table ? body.blocks.indexOf(table) : body.blocks.length);
  const t = $derived(i18n.t);
  const symbols = { plus: "+", minus: "−", equal: "=" };
</script>

<svelte:element this={heading} class="title" dir="auto">{body.title}</svelte:element>

<!-- Moving a table node can reset its scroll position. Change the blocks around it. -->
{#each body.blocks.slice(0, split) as part}{@render block(part)}{/each}
{#if table}
  {@render block(table)}
  {#each body.blocks.slice(split + 1) as part}{@render block(part)}{/each}
{/if}

{#snippet block(part: Body["blocks"][number])}
  {#if part.component === "Text"}
    <p dir="auto">{part.text}</p>
  {:else if part.component === "Assignments"}
    <Assignments {part} title={body.title} />
  {:else if part.component === "Steps"}
    <ol>
      {#each part.items as item}
        <li>
          <strong>{t.reports.steps[item.state]}</strong>
          <bdi>{item.text}</bdi>
          {#if item.note !== undefined}<bdi class="note">{item.note}</bdi>{/if}
        </li>
      {/each}
    </ol>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard scrolling) -->
    <div role="region" tabindex="0" aria-label={body.title}>
      <table class={`cols${part.columns.length}`}>
        <thead>
          <tr>
            {#each part.columns as column}<th scope="col"><bdi>{column}</bdi></th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each part.rows as row}
            <tr>
              {#each row as cell}
                <td>
                  {#if typeof cell === "string"}
                    <bdi>{cell}</bdi>
                  {:else}
                    <span class="marked">
                      <span aria-hidden="true">{symbols[cell.mark]}</span>
                      <span class="unseen">{t.panels[cell.mark]}</span>
                      <bdi>{cell.text}</bdi>
                    </span>
                  {/if}
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
{/snippet}

<style>
  .title,
  p,
  bdi {
    display: block;
    overflow: clip;
    white-space: pre-wrap;
  }
  .title {
    font-size: var(--fs-text);
    margin: 0;
    padding-bottom: 6px;
    border-bottom: 1px solid var(--line);
  }
  p,
  li,
  div {
    margin-top: 10px;
  }
  ol {
    margin: 0;
    padding-inline-start: 2em;
  }
  .note {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  div {
    /* Anchor the hidden words for marks inside the scrolling region. */
    position: relative;
    overflow-x: auto;
  }
  table {
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
  }
  .cols2 {
    min-width: 14rem;
  }
  .cols3 {
    min-width: 21rem;
  }
  .cols4 {
    min-width: 28rem;
  }
  .cols5 {
    min-width: 35rem;
  }
  .cols6 {
    min-width: 42rem;
  }
  th,
  td {
    padding: 6px 8px;
    border: 1px solid var(--line);
    vertical-align: top;
    text-align: start;
  }
  .marked {
    display: flex;
    gap: 6px;
  }
</style>

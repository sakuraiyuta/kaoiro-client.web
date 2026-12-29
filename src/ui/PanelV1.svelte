<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Panel } from "../protocol/panels";

  let { body }: { body: Extract<Panel["body"], { catalogId: string }> } = $props();
  const t = $derived(i18n.t);
  const symbols = { plus: "+", minus: "−", equal: "=" };
</script>

<h4 dir="auto">{body.title}</h4>
<!-- Keep the scroll region even when a replacement moves the table. -->
{#each body.blocks as part, i (part.component === "Table" ? "table" : i)}
  {#if part.component === "Text"}
    <p dir="auto">{part.text}</p>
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
{/each}

<style>
  h4,
  p,
  bdi {
    display: block;
    overflow: clip;
    white-space: pre-wrap;
  }
  h4 {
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

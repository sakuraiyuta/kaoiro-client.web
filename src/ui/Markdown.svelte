<script lang="ts">
  import { renderMarkdown } from "./markdown";

  let { text, wrapped = false }: { text: string; wrapped?: boolean } = $props();

  const html = $derived(renderMarkdown(text, wrapped));
</script>

{#if html === null}
  <p class="plain">{text}</p>
{:else}
  <div class="md">
    <!-- eslint-disable-next-line svelte/no-at-html-tags -- sanitised in markdown.ts -->
    {@html html}
  </div>
{/if}

<style>
  .plain {
    white-space: pre-wrap;
  }
  .plain,
  .md {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .md :global(:is(p, ul, ol, pre, blockquote, table, h1, h2, h3, h4, h5, h6) + *) {
    margin-top: 0.6em;
  }
  .md :global(:is(h1, h2, h3, h4, h5, h6)) {
    font-size: var(--fs-text);
  }
  .md :global(:is(ul, ol)) {
    padding-left: 1.5em;
    list-style: revert;
  }
  .md :global(pre) {
    max-width: 100%;
    margin: 0;
    padding: 8px 12px;
    overflow-x: auto;
    border-radius: 4px;
    background: var(--code);
  }
  .md :global(code) {
    font-size: var(--fs-small);
  }
  .md :global(blockquote) {
    margin-left: 0;
    padding-left: 12px;
    border-left: 3px solid var(--line);
  }
  .md :global(table) {
    display: block;
    overflow-x: auto;
    border-collapse: collapse;
  }
  .md :global(:is(td, th)) {
    padding: 3px 10px;
    border: 1px solid var(--line);
    text-align: left;
  }
  /* A character in the text of a link must not reorder what stands after it. */
  .md :global(a) {
    color: var(--link);
    unicode-bidi: isolate;
  }
  .md :global(.where) {
    color: var(--sub);
  }
</style>

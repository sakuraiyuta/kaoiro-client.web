<script lang="ts">
  import { mount, unmount } from "svelte";
  import Diagram from "./Diagram.svelte";
  import type { Diagrams } from "./diagrams";
  import { readMarkdown } from "./markdown";

  type Props = {
    text: string;
    wrapped?: boolean;
    /** What draws the diagrams in the text. Without it they stay code. */
    diagrams?: Diagrams;
  };
  let { text, wrapped = false, diagrams }: Props = $props();

  // The same text can come again with another entry, as after a new connection.
  const written = $derived(text);
  const read = $derived(readMarkdown(written, wrapped));

  function draw(body: HTMLElement) {
    if (diagrams === undefined || read === null) return;
    const blocks = body.querySelectorAll("pre");
    const drawn = read.diagrams.map(({ at, text }) => {
      const code = blocks[at]!;
      const place = { target: code.parentElement!, anchor: code.nextSibling ?? undefined };
      return mount(Diagram, { ...place, props: { code, text, diagrams } });
    });
    return () => drawn.forEach((diagram) => void unmount(diagram));
  }
</script>

{#if read === null}
  <p class="plain">{text}</p>
{:else}
  <div class="md" {@attach draw}>
    <!-- eslint-disable-next-line svelte/no-at-html-tags -- sanitised in markdown.ts -->
    {@html read.html}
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
  /* `:where` keeps the weight of this rule that of a tag, so the rules below still win. */
  .md
    :global(
      :is(p, ul, ol, pre, figure, blockquote, :where(.table-box), h1, h2, h3, h4, h5, h6) + *
    ) {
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
  /* A table keeps its words whole (below), so its smallest width must not reach what stands
     around it: the column of this grid passes none on, and a bubble or a goal that is as wide
     as what it holds still gets the width of the table. */
  .md :global(.table-box) {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
  .md :global(table) {
    display: block;
    overflow-x: auto;
    border-collapse: collapse;
  }
  .md :global(:is(td, th)) {
    padding: 3px 6px;
    border: 1px solid var(--line);
    text-align: left;
    /* A column must not shrink to a letter or two: an English word stays whole, and as
       Japanese breaks between any two characters, a cell keeps room for three of them,
       not counting its padding. The table scrolls when its columns do not fit. */
    box-sizing: content-box;
    min-width: 3em;
    overflow-wrap: normal;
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

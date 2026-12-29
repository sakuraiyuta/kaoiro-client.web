<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { SheetStep } from "../protocol/types";
  import { narrow } from "./screen";

  /** A band or a list for the report of the lead, one step after the other for the others. */
  let { course, lead = false }: { course: readonly SheetStep[]; lead?: boolean } = $props();

  const t = $derived(i18n.t.reports);
  /** The narrowest part of a band, in pixels. A line between two parts takes one of them. */
  const PART = 110;
  /** A `clientWidth` is a whole number, and would make 109.96 pixels 110. */
  let box = $state.raw<DOMRectReadOnly>();
  const look = $derived.by(() => {
    if (!lead) return "line";
    const part = ((box?.width ?? 0) - (course.length - 1)) / course.length;
    return !narrow.current && part >= PART ? "band" : "list";
  });
</script>

<!-- Measured at once too: a list that turns into a band later would move the page. -->
<ol
  class={look}
  aria-label={t.course}
  bind:contentRect={box}
  {@attach (list) => void (box ??= list.getBoundingClientRect())}
>
  {#each course as step, index (index)}
    <li data-state={step.state}>
      <span class="state">
        <span class="shape" aria-hidden="true"></span><span class={{ unseen: !lead }}>
          {t.steps[step.state]}
        </span>
      </span>
      <bdi class="name">{step.name}</bdi>
      {#if step.note !== null}
        <bdi class="note">{lead ? step.note : `(${step.note})`}</bdi>
      {/if}
    </li>
  {/each}
</ol>

<style>
  ol {
    margin: 6px 0 0;
    padding: 0;
    list-style: none;
    overflow-wrap: anywhere;
  }
  .name,
  .note {
    white-space: pre-wrap;
  }
  .state {
    color: var(--dim);
  }
  [data-state="active"] .state {
    color: var(--run);
    font-weight: 700;
  }
  /* The shapes are drawn and have no text, so they are not read out. */
  .shape {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 6px;
    background: currentColor;
  }
  [data-state="done"] .shape {
    clip-path: polygon(0 55%, 15% 40%, 38% 62%, 85% 15%, 100% 30%, 38% 92%);
  }
  [data-state="active"] .shape {
    clip-path: polygon(0 0, 100% 50%, 0 100%);
  }
  [data-state="planned"] .shape {
    border: 2px solid currentColor;
    background: none;
  }
  /* Parts of equal width, each with its bar. */
  .band {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
  }
  .band li {
    display: grid;
    align-content: start;
    padding-inline: 8px;
  }
  .band li:first-child {
    padding-left: 0;
  }
  .band li:last-child {
    padding-right: 0;
  }
  .band li + li {
    border-left: 1px solid var(--line);
  }
  .band li::before {
    content: "";
    height: 8px;
    margin-bottom: 6px;
    border: 1px solid var(--sub);
    border-radius: 4px;
  }
  .band [data-state="done"]::before {
    background: var(--act);
  }
  .band [data-state="active"]::before {
    background: var(--bar-active);
  }
  /* The names begin together: the column of the states is as wide as its widest. */
  .list {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    column-gap: 10px;
    row-gap: 6px;
  }
  .list li {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: subgrid;
    align-items: baseline;
  }
  .list .name,
  .list .note {
    grid-column: 2;
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 18px;
  }
  .line li {
    min-width: 0;
    max-width: 100%;
  }
  .note {
    color: var(--sub);
  }
</style>

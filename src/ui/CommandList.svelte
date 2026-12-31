<script module lang="ts">
  /** How many of the matches are shown. */
  export const SHOWN = 8;
  /** Two rows of 40 pixels with the borders. */
  const LEAST = 90;
</script>

<script lang="ts">
  import { i18n } from "../i18n/index.svelte";

  /** The commands that the text can become, over what is above the field. */
  let {
    id,
    names,
    active,
    onchoose,
  }: {
    id: string;
    names: readonly string[];
    active: number;
    onchoose: (name: string) => void;
  } = $props();
  const t = $derived(i18n.t.commands);

  /** Fits it above the field, or below if two rows do not fit above and there is more room. */
  function fit(element: HTMLElement) {
    const measure = () => {
      const field = element.parentElement!.querySelector("textarea")!.getBoundingClientRect();
      const dialog = element.closest("dialog")?.getBoundingClientRect();
      const bar = document.querySelector("body > div > header")?.getBoundingClientRect().bottom;
      const above = field.top - Math.max(dialog?.top ?? bar ?? 0, 0) - 8;
      const below = Math.min(dialog?.bottom ?? innerHeight, innerHeight) - field.bottom - 8;
      const under = above < LEAST && below > above;
      element.classList.toggle("under", under);
      element.style.maxHeight = `${Math.max(under ? below : above, 0)}px`;
    };
    measure();
    const abort = new AbortController();
    const { signal } = abort;
    window.addEventListener("resize", measure, { signal });
    window.addEventListener("scroll", measure, { signal, capture: true });
    return () => abort.abort();
  }

  /** Moves only the list: `scrollIntoView` can move the page too. */
  const inView = (row: HTMLElement) => {
    $effect(() => {
      if (row.id !== `${id}-${active}`) return;
      const list = row.closest<HTMLElement>(".list")!;
      const [at, frame] = [row.getBoundingClientRect(), list.getBoundingClientRect()];
      list.scrollTop += Math.min(at.top - frame.top, 0) + Math.max(at.bottom - frame.bottom, 0);
    });
  };
</script>

<!-- Pressing it leaves the focus, and the keyboard on the screen, with the field. -->
<div class="list paper" {@attach fit} onmousedown={(event) => event.preventDefault()} role="none">
  <div role="listbox" {id} aria-label={t.name}>
    {#each names.slice(0, SHOWN) as name, at (name)}
      <button
        type="button"
        role="option"
        id="{id}-{at}"
        tabindex="-1"
        data-check-press
        aria-selected={at === active}
        {@attach inView}
        onclick={() => onchoose(name)}
      >
        /{name}
      </button>
    {/each}
  </div>
  {#if names.length > SHOWN}<p>{t.more(names.length - SHOWN)}</p>{/if}
</div>

<style>
  .list {
    position: absolute;
    z-index: 1;
    inset: auto 0 calc(100% + 4px);
    grid-area: field;
    overflow-y: auto;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
  }
  .list:global(.under) {
    inset: calc(100% + 4px) 0 auto;
  }
  button {
    display: block;
    width: 100%;
    min-height: 40px;
    padding: 7px 12px;
    border: 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
    text-align: start;
    overflow-wrap: anywhere;
  }
  button:hover {
    text-decoration: underline;
  }
  [aria-selected="true"] {
    outline: 3px solid var(--link);
    outline-offset: -3px;
    background: var(--code);
    font-weight: 700;
  }
  p {
    padding: 7px 12px;
    border-top: 1px solid var(--line);
    color: var(--sub);
    font-size: var(--fs-small);
  }
</style>

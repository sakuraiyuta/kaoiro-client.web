<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Envelope } from "../protocol/types";
  import { now } from "./clock.svelte";
  import { CONTEXT_WARNING } from "./levels";
  import { barOf, usageOf } from "./usage";
  import { lineWords, windowName } from "./usage-words";

  /**
   * A line for each window of the limits of an agent that is connected, and one for the use
   * of a `context`. `beside` puts two in a row, where there is the width for it.
   */
  let {
    agent,
    limits = true,
    context = null,
    beside = false,
  }: { agent: Envelope; limits?: boolean; context?: number | null; beside?: boolean } = $props();

  const id = $props.id();
  const windows = $derived(usageOf(agent.ext.rate_limits, now()));
</script>

{#if limits}<p {id}>{i18n.t.limits.title}</p>{/if}
<ul class={{ beside }} aria-labelledby={limits ? id : undefined}>
  {#if context !== null}
    {const nearly = $derived(context >= CONTEXT_WARNING)}
    <li>
      <span class={{ mark: nearly }} data-level={nearly ? "attention" : undefined}>
        {i18n.t.agent.context(context)}
      </span>
      <span class="bar" data-state={nearly ? "nearly" : "normal"} aria-hidden="true">
        <span style:width="{context}%"></span>
      </span>
    </li>
  {/if}
  {#each limits ? windows : [] as line (line.key)}
    {const bar = $derived(barOf(line))}
    <li>
      <span>{windowName(line.key)}</span>
      {#if bar !== null}
        <!-- The words say the same. -->
        <span class="bar" data-state={line.state} aria-hidden="true">
          <span style:width="{bar}%"></span>
        </span>
      {/if}
      <span>{lineWords(line)}</span>
    </li>
  {/each}
</ul>

<style>
  ul {
    display: grid;
    gap: 4px;
    list-style: none;
  }
  ul.beside {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 4px 24px;
  }
  /* The lines of a row begin together, whatever the number of their own. */
  ul.beside li {
    align-content: start;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    gap: 0 8px;
    align-items: center;
  }
  .bar {
    width: 64px;
    height: 8px;
    overflow: hidden;
    border: 1px solid var(--sub);
    border-radius: 4px;
    background: var(--paper);
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--sub);
  }
  .bar[data-state="nearly"] span {
    background: var(--warn-edge);
  }
  .bar[data-state="used"] span {
    background: var(--stop-text);
  }
</style>

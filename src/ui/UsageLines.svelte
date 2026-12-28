<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Envelope } from "../protocol/types";
  import { now } from "./clock.svelte";
  import { barOf, usageOf } from "./usage";
  import { lineWords, windowName } from "./usage-words";

  /** A line for each window of the limits of an agent that is connected. */
  let { agent }: { agent: Envelope } = $props();

  const id = $props.id();
  const windows = $derived(usageOf(agent.ext.rate_limits, now()));
</script>

<p {id}>{i18n.t.limits.title}</p>
<ul aria-labelledby={id}>
  {#each windows as line (line.key)}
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

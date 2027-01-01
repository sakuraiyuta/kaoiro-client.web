<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { RunningTask } from "../protocol/types";
  import { now } from "./clock.svelte";

  let {
    tasks,
    heading = $bindable(0),
    rowHeight = $bindable(0),
  }: {
    tasks: ReadonlyMap<string, RunningTask> | undefined;
    heading?: number;
    rowHeight?: number;
  } = $props();
  const t = $derived(i18n.t.runningWork);
  let open = $state(true);
  let wakes = $state(0);
  const at = $derived.by(() => {
    void wakes;
    return now();
  });
  const order = (start: number) => (Number.isNaN(start) ? -Infinity : start);
  const rows = $derived(
    tasks === undefined
      ? []
      : Array.from(tasks)
          .filter(([, task]) => task.showAt <= at)
          .sort(([, a], [, b]) => order(a.start) - order(b.start)),
  );

  $effect(() => {
    if (tasks === undefined) return;
    let next = Infinity;
    for (const { showAt } of tasks.values()) if (showAt > at) next = Math.min(next, showAt);
    if (next === Infinity) return;
    let current = true;
    const timer = setTimeout(
      () => {
        if (current) wakes += 1;
      },
      Math.max(0, next - Date.now()),
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  });

  function watchFirst(row: HTMLElement): () => void {
    const measure = () => (rowHeight = Math.ceil(row.getBoundingClientRect().height));
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    measure();
    return () => observer.disconnect();
  }

  function kind(type: string): string {
    if (type === "local_agent") return t.subagent;
    if (type === "local_workflow") return t.workflow;
    if (type === "local_bash") return t.command;
    return t.other;
  }

  function facts(task: RunningTask): string {
    const seconds = Math.max(0, Math.floor((at - task.start) / 1_000));
    const age = !Number.isFinite(seconds)
      ? ""
      : seconds < 60
        ? t.seconds(seconds)
        : t.minutes(Math.floor(seconds / 60));
    return [task.name, age, task.lastTool].filter(Boolean).join(" · ");
  }
</script>

{#if rows.length !== 0}
  <details class="running-work" bind:open>
    <summary bind:offsetHeight={heading}>{t.list(rows.length)}</summary>
    <ul role="list">
      {#each rows as [id, task], index (id)}
        {const info = $derived(facts(task))}
        <li {@attach index === 0 ? watchFirst : undefined}>
          <span>{kind(task.type)}</span>
          <div>
            <strong>{task.description || t.missing}</strong>
            {#if info}<small>{info}</small>{/if}
          </div>
        </li>
      {/each}
    </ul>
  </details>
{/if}

<style>
  details {
    flex: 0 1 auto;
    min-height: 0;
    max-height: min(calc(27dvh + 40px), calc(16em + 40px));
    padding: 0 16px;
    box-shadow: inset 0 -1px var(--line);
  }
  details:not([open]) {
    flex-shrink: 0;
  }
  details[open] {
    display: flex;
    flex-direction: column;
  }
  details[open]::details-content {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  summary {
    flex: none;
    min-height: 40px;
    padding-block: 9px;
    background: var(--paper);
    font-weight: 700;
    cursor: pointer;
  }
  ul {
    display: grid;
    gap: 8px;
    min-height: 0;
    overflow-y: auto;
    margin: 0;
    padding: 0 0 10px;
    list-style: none;
  }
  li {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 10px;
    overflow-wrap: anywhere;
  }
  li > span,
  small {
    color: var(--dim);
    font-size: var(--fs-small);
  }
  small {
    display: block;
  }
  strong {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
  }
</style>

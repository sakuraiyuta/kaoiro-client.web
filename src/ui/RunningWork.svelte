<script lang="ts">
  import { onDestroy } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { RunningTask } from "../protocol/types";
  import { now } from "./clock.svelte";
  import { useApp } from "./context";

  let { tasks, agentId }: { tasks: ReadonlyMap<string, RunningTask> | undefined; agentId: string } =
    $props();
  const t = $derived(i18n.t.runningWork);
  // A fold of the page: closed when the conversation opens, open again after a reload.
  const page = useApp().router.page;
  const fold = $derived(`running:${agentId}`);
  onDestroy(() => page.folds.delete(fold));
  function keep(open: boolean): void {
    if (open) page.folds.add(fold);
    else page.folds.delete(fold);
  }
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
  <details class="running-work" bind:open={() => page.isOpen(fold), keep}>
    <summary>{t.list(rows.length)}</summary>
    <ul role="list">
      {#each rows as [id, task] (id)}
        {const info = $derived(facts(task))}
        <li>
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
    overflow-y: auto;
    padding: 0 16px;
    box-shadow: inset 0 -1px var(--line);
  }
  details:not([open]) {
    flex-shrink: 0;
  }
  details[open] {
    flex-shrink: 100;
    min-height: 97px;
  }
  /* The heading has its own ground, over the whole width, so that a folded list is noticed. */
  summary {
    position: sticky;
    top: 0;
    min-height: 40px;
    margin-inline: -16px;
    padding: 9px 16px;
    background: var(--running);
    font-weight: 700;
    cursor: pointer;
  }
  ul {
    display: grid;
    gap: 8px;
    margin: 0 0 10px;
    padding: 0;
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

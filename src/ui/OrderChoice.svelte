<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { AGENT_ORDERS, DESK_ORDERS, type AgentOrder, type DeskOrder } from "../orders.svelte";
  import { useApp } from "./context";

  /** Chooses the order of desks or agents, for the whole browser. */
  let { of, answers }: { of: "desks" | "agents"; answers: boolean } = $props();

  const app = useApp();
  const t = $derived(i18n.t.orders);
  const all = $derived(of === "desks" ? DESK_ORDERS : AGENT_ORDERS);
  const offered = $derived(all.filter((order) => answers || order !== "answer"));
  const chosen = $derived(app.orders[of]);

  function choose(value: string): void {
    if (of === "desks") app.orders.choose({ desks: value as DeskOrder });
    else app.orders.choose({ agents: value as AgentOrder });
  }
</script>

<label>
  <span>{t[of]}</span>
  <select
    data-control="order {of}"
    value={(offered as readonly string[]).includes(chosen) ? chosen : all[0]}
    onchange={(event) => choose(event.currentTarget.value)}
  >
    {#each offered as order (order)}<option value={order}>{t[order]}</option>{/each}
  </select>
</label>

<style>
  label {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 8px;
    align-items: center;
    color: var(--mat-sub);
    font-weight: 700;
    font-size: var(--fs-small);
  }
  select {
    min-height: 40px;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
    font-weight: 400;
  }
</style>

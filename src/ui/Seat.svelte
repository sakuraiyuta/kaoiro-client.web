<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Envelope } from "../protocol/types";
  import { useApp } from "./context";
  import { contextUse } from "./desks";
  import Face from "./Face.svelte";
  import { placeLink } from "./router.svelte";
  import { seatMark } from "./usage-words";

  let {
    agent,
    desk,
    lead = false,
  }: { agent: Envelope; desk: string | null; lead?: boolean } = $props();

  const t = $derived(i18n.t);
  const waits = $derived(["waiting_permission", "waiting_question", "error"].includes(agent.state));
  const context = $derived(contextUse(agent));
  const app = useApp();
  const limit = $derived(seatMark(agent, app.operator));
</script>

<a
  class={["seat", { waits }]}
  href={placeLink({ desk, agent: agent.agentId })}
  aria-label={t.agent.openTalk(agent.displayName)}
  title={agent.agentId}
>
  <Face persona={agent.persona} state={agent.state} height={128} />
  <span class="plate">
    {#if lead}<small>{t.desk.lead}</small>{/if}
    <b>{agent.displayName}</b>
    <span class="state">{t.states[agent.state] ?? agent.state}</span>
    {#if context !== null && context >= 80}
      <span class="state">{t.agent.context(context)}</span>
    {/if}
    {#if limit !== null}<span class="state">{limit}</span>{/if}
  </span>
</a>

<style>
  .seat {
    display: flex;
    flex: none;
    flex-direction: column;
    width: 168px;
    color: inherit;
    text-align: center;
    text-decoration: none;
  }
  .waits {
    background: radial-gradient(closest-side, var(--lamp), transparent);
  }
  .plate {
    display: grid;
    padding: 5px 12px 8px;
    background: var(--paper);
    color: var(--ink);
    font-size: 13px;
    line-height: 1.5;
    clip-path: polygon(3% 0, 97% 0, 100% 100%, 0 100%);
  }
  b {
    font-size: 14px;
    overflow-wrap: anywhere;
  }
  small,
  .state {
    color: var(--sub);
  }
  .waits .state {
    color: var(--red);
    font-weight: 700;
  }
  .seat:hover b {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  @media (max-width: 640px) {
    .seat {
      width: 116px;
    }
    .plate {
      padding: 4px 6px 6px;
      font-size: 12px;
    }
  }
</style>

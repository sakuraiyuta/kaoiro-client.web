<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { taskCount, tasksFor } from "../protocol/tasks";
  import type { Envelope, LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { contextUse } from "./desks";
  import Face from "./Face.svelte";
  import HistoryButton from "./HistoryButton.svelte";
  import { CONTEXT_WARNING, stateLevel } from "./levels";
  import OfflineActions from "./OfflineActions.svelte";
  import { placeLink } from "./router.svelte";
  import WorkPoints from "./WorkPoints.svelte";
  import { seatMark } from "./usage-words";

  let {
    agent,
    desk,
    lead = false,
    lobby,
  }: {
    agent: Envelope;
    desk: string | null;
    lead?: boolean;
    /** Unplaced agents have a conversation link only. */
    lobby?: LobbyState;
  } = $props();

  const t = $derived(i18n.t);
  const waits = $derived(stateLevel(agent.state) === "stopped");
  const context = $derived(contextUse(agent));
  const app = useApp();
  const limit = $derived(seatMark(agent, app.operator));

  // A launch notice can move the link under a second press of Restore.
  // A small pointer movement can reset the click count to one.
  let pressedAt: number | undefined;
  function remember(event: MouseEvent): void {
    if (event.detail && event.target instanceof HTMLButtonElement) pressedAt = event.timeStamp;
  }

  function guardLink(event: MouseEvent): void {
    if (!event.detail || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (event.detail > 1 || (pressedAt !== undefined && event.timeStamp - pressedAt < 500)) {
      event.preventDefault();
    }
  }
</script>

<div class="place" data-seat={agent.agentId}>
  <a
    class={["seat", { waits }]}
    href={placeLink({ desk, agent: agent.agentId })}
    onclick={guardLink}
    aria-label={t.agent.openTalk(agent.displayName)}
    title={agent.agentId}
  >
    <Face persona={agent.persona} state={agent.state} {agent} height={128} />
    <span class="plate">
      {#if lead}<small>{t.desk.lead}</small>{/if}
      <b>{agent.displayName}</b>
      <span class="state mark" data-level={stateLevel(agent.state)}>
        {t.states[agent.state] ?? agent.state}
      </span>
      {#if context !== null && context >= CONTEXT_WARNING}
        <span class="state mark" data-level="attention">{t.agent.context(context)}</span>
      {/if}
      {#if limit !== null}
        <span class="state mark" data-level={limit.level}>{limit.words}</span>
      {/if}
    </span>
  </a>
  <WorkPoints count={taskCount(tasksFor(app.link, app.operator, agent.agentId))} />
  {#if lobby && app.operator && agent.state === "disconnected"}
    <div class="pair" onclickcapture={remember}>
      <OfflineActions {lobby} agentId={agent.agentId} />
    </div>
  {/if}
  {#if lobby && desk === null && lobby.statusLines?.has(agent.agentId)}
    <div class="past" onclickcapture={remember}>
      <HistoryButton {lobby} agentId={agent.agentId} seat />
    </div>
  {/if}
</div>

<style>
  .place {
    display: flex;
    flex: none;
    flex-direction: column;
    width: 190px;
    min-width: min-content;
    --seat-points-height: 20px;
  }
  :global(:has(> .place > .points)) > .place:not(:has(> :global(.points))) {
    padding-top: var(--seat-points-height);
  }
  .place > :global(.points) {
    order: -1;
  }
  .past {
    display: flex;
    justify-content: center;
    padding-block: 6px;
  }
  .pair {
    display: flex;
    justify-content: center;
    gap: 8px;
    padding-block: 6px;
    white-space: nowrap;
  }
  .pair :global(.btn) {
    padding-inline: 8px;
  }
  /* Keep the width of the cross and bold label even while disabled. */
  .pair :global(.btn.gone:disabled) {
    font-weight: 700;
  }
  /* Leave the same space below the other plates without extending their links. */
  :global(:has(> .place > .pair)) > .place:not(:has(.pair)) {
    padding-bottom: max(52px, 1.4em + 28px);
  }
  .seat {
    display: flex;
    flex: 1;
    flex-direction: column;
    color: inherit;
    text-align: center;
    text-decoration: none;
  }
  .waits {
    background: radial-gradient(closest-side, var(--lamp), transparent);
  }
  /* The plates of one row end on one line. */
  .plate {
    display: grid;
    flex: 1;
    align-content: start;
    gap: 2px;
    justify-items: center;
    padding: 5px 12px 8px;
    background: var(--paper);
    color: var(--ink);
    font-size: var(--fs-seat);
    line-height: 1.5;
    clip-path: polygon(3% 0, 97% 0, 100% 100%, 0 100%);
  }
  b {
    font-size: var(--fs-text);
    overflow-wrap: anywhere;
  }
  small {
    color: var(--sub);
  }
  .waits .plate {
    padding-top: 11px;
    box-shadow: inset 0 6px 0 var(--stop);
  }
  .seat:hover b {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  @media (max-width: 640px) {
    /* As wide as its longest words, which then stay in one line; the row scrolls. */
    .place {
      width: max-content;
      min-width: 116px;
      max-width: max(200px, 12.5em);
    }
    b,
    .plate .mark {
      font-size: var(--fs-seat);
    }
    .plate {
      padding: 4px 6px 6px;
    }
  }
</style>

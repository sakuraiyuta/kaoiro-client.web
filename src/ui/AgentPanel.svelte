<script lang="ts">
  import { untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { Outcome } from "../protocol/connection";
  import type { LobbyState } from "../protocol/types";
  import AgentFacts from "./AgentFacts.svelte";
  import AgentSettings from "./AgentSettings.svelte";
  import Composer from "./Composer.svelte";
  import { useApp } from "./context";
  import DeleteAgent from "./DeleteAgent.svelte";
  import { contextUse, isPresent, isWorking, mayBeConnected, nameOf, personaOf } from "./desks";
  import Face from "./Face.svelte";
  import { modal } from "./focus";
  import HeldFiles from "./HeldFiles.svelte";
  import { CONTEXT_WARNING, stateLevel } from "./levels";
  import RenameAgent from "./RenameAgent.svelte";
  import RestoreAgent from "./RestoreAgent.svelte";
  import { narrow, pageFocus } from "./screen";
  import Transcript from "./Transcript.svelte";
  import UsageLines from "./UsageLines.svelte";
  import { seatMark } from "./usage-words";
  import { waitingOf } from "./waiting";

  let { lobby, agentId, onclose }: { lobby: LobbyState; agentId: string; onclose: () => void } =
    $props();

  const app = useApp();
  const t = $derived(i18n.t);
  const id = $props.id();
  const agent = $derived(lobby.agents.get(agentId));
  const persona = $derived(personaOf(lobby, agentId));
  const name = $derived(nameOf(lobby, agentId));
  const context = $derived(agent === undefined ? null : contextUse(agent));
  const limit = $derived(seatMark(agent, app.operator));
  /** In a wide window the context and the limits are below the head; a viewer has no limits. */
  const limited = $derived(app.operator && agent !== undefined && isPresent(agent));
  /** A cut list left the agent out, so it may well be connected. */
  const unlisted = $derived(agent === undefined && lobby.agentsIncomplete);
  const present = $derived(mayBeConnected(lobby, agentId));
  let closer = $state<HTMLButtonElement>();
  let stopped = $state<Outcome["kind"] | null>(null);
  let stopping = $state(false);

  async function stop(): Promise<void> {
    if (stopping) return;
    stopping = true;
    app.workspace?.attachments.cancel(agentId, "stopped");
    stopped = (await app.request("interrupt", { agent_id: agentId })).kind;
    stopping = false;
  }

  // There is nothing left to look at. Its name goes with it.
  const isDeleted = $derived(lobby.deleted.has(agentId));
  let lastName = "";
  $effect(() => {
    if (!isDeleted) lastName = name;
    else {
      // Once: neither the notes nor the way back are a reason to do it again.
      untrack(() => {
        app.changes?.deleted(agentId, lastName || agentId);
        onclose();
      });
    }
  });

  // Opening the conversation is how a person looks at an error, unless they are elsewhere.
  $effect(() => {
    if (!pageFocus.current) return;
    for (const item of waitingOf(lobby, app.workspace?.seenErrors ?? new Set())) {
      if (item.kind === "error" && item.agentId === agentId) {
        app.workspace?.seenErrors.add(item.key);
      }
    }
  });
</script>

<!-- Nothing can be done with a deleted one, also not before the page went to its desk. -->
{#if !isDeleted}
  <dialog class="paper" aria-labelledby={id} {@attach modal(() => !stopping)} {onclose}>
    <header class="wall">
      <Face
        {persona}
        state={agent?.state ?? (unlisted ? "unknown" : "disconnected")}
        height={narrow.current ? 48 : 104}
      />
      <div>
        <div class="name">
          <h2 {id}>{name}</h2>
          {#if !narrow.current}<RenameAgent {lobby} {agentId} />{/if}
        </div>
        {#if agent !== undefined}
          <p class="facts">
            <span class="mark" data-level={stateLevel(agent.state)}>
              {t.states[agent.state] ?? agent.state}
            </span>
            {#if narrow.current && context !== null && context >= CONTEXT_WARNING}
              <span class="unseen">{" · "}</span>
              <span class="mark" data-level="attention">{t.agent.context(context)}</span>
            {/if}
            {#if narrow.current && limit !== null}
              <span class="unseen">{" · "}</span>
              <span class="mark" data-level={limit.level}>{limit.words}</span>
            {/if}
          </p>
        {:else if persona === null}
          <p>{t.agent.unknown}</p>
        {:else}
          <p>
            <span class="mark" data-level={unlisted ? "attention" : "away"}>
              {unlisted ? t.agent.stateUnknown : t.states.disconnected}
            </span>
          </p>
        {/if}
        {#if !narrow.current}
          <AgentFacts {lobby} {agentId} limits={false} use={false} />
        {:else if !app.operator}
          <AgentFacts {lobby} {agentId} />
        {/if}
      </div>
      <form method="dialog">
        <button class="btn" bind:this={closer}>{t.agent.close}</button>
      </form>
    </header>
    {#if !narrow.current && agent !== undefined && (context !== null || limited)}
      <div class="use">
        <UsageLines {agent} limits={limited} context={context ?? null} beside />
      </div>
    {/if}
    {#if app.operator}
      <Transcript {lobby} {agentId}>
        {#snippet beside()}<AgentSettings {lobby} {agentId} />{/snippet}
      </Transcript>
      <div class="write">
        {#if isWorking(agent) || stopped !== null}
          <div class="stop">
            {#if isWorking(agent)}
              <button
                class="btn halt"
                disabled={app.link.phase !== "live" || stopping}
                onclick={stop}
              >
                {t.agent.stop}
              </button>
            {/if}
            <!-- The outcome stays when the agent stops working before the answer arrives. -->
            {#if stopped !== null}<span role="status">{t.agent.stopped[stopped]}</span>{/if}
          </div>
        {/if}
        {#if present}
          <Composer {agentId} {name} headed />
        {:else}
          <p>{i18n.reason("agent_unavailable")}</p>
          {#if persona !== null}
            <div class="back">
              <RestoreAgent {lobby} {agentId} full />
              <DeleteAgent {lobby} {agentId} named />
            </div>
          {/if}
          {#if app.workspace?.attachments.holds(agentId)}
            <HeldFiles {agentId} onlast={() => closer?.focus()} />
          {/if}
        {/if}
      </div>
    {/if}
  </dialog>
{/if}

<style>
  dialog {
    width: min(560px, 100vw);
    height: 100dvh;
    max-width: none;
    max-height: none;
    margin: 0 0 0 auto;
    padding: 0;
    border: 0;
    border-radius: 0;
  }
  dialog[open] {
    display: flex;
    flex-direction: column;
  }
  dialog::backdrop {
    background: var(--veil);
  }
  header {
    display: flex;
    gap: 14px;
    align-items: flex-end;
    padding: 12px 20px 0;
    border-bottom: 7px solid var(--mat-edge);
  }
  header > div {
    flex: 1;
    min-width: 0;
    padding-bottom: 10px;
    font-size: var(--fs-small);
    line-height: 1.5;
  }
  h2 {
    font-size: var(--fs-subject);
    overflow-wrap: anywhere;
  }
  /* What is said about the agent is quieter than its name and its state. */
  header > div > :global(:is(p, ul):not(.facts)) {
    color: var(--dim);
  }
  .name {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    align-items: center;
  }
  header form {
    align-self: flex-start;
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 8px;
    align-items: center;
  }
  .use {
    padding: 8px 20px 10px;
    border-bottom: 1px solid var(--line);
    font-size: var(--fs-small);
    line-height: 1.5;
  }
  .write {
    display: grid;
    gap: 10px;
    padding: 12px 20px 16px;
    border-top: 1px solid var(--line);
  }
  .back,
  .stop {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
    align-items: center;
  }
  @media (max-width: 640px) {
    dialog {
      overflow-y: auto;
    }
    header {
      gap: 12px;
      align-items: center;
      padding: 6px 14px 0;
      border-bottom-width: 4px;
    }
    header :global(.face) {
      align-self: flex-end;
    }
    /* The state stands beside the name, and the marks take as few lines as they can. */
    header > div {
      display: flex;
      flex-wrap: wrap;
      gap: 0 8px;
      align-items: center;
      padding-bottom: 6px;
    }
    header > div > :global(:is(p, ul):not(.facts)) {
      flex-basis: 100%;
    }
    .facts {
      display: contents;
    }
    header .mark {
      line-height: 1.25;
    }
    header form {
      align-self: center;
      padding-bottom: 6px;
    }
    h2 {
      line-height: 1.3;
    }
    .write {
      gap: 8px;
      padding: 8px 14px 10px;
    }
  }
</style>

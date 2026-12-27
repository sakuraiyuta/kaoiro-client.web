<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import Composer from "./Composer.svelte";
  import { useApp } from "./context";
  import { contextUse, isPresent, isWorking, modelOf, nameOf, personaOf } from "./desks";
  import Face from "./Face.svelte";
  import Transcript from "./Transcript.svelte";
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
  let stopped = $state<"sent" | "failed" | null>(null);

  async function stop(): Promise<void> {
    const outcome = await app.request("interrupt", { agent_id: agentId });
    stopped = outcome.kind === "done" ? "sent" : "failed";
  }

  // Opening the conversation is how a person looks at an error.
  $effect(() => {
    for (const item of waitingOf(lobby, app.workspace?.seenErrors ?? new Set())) {
      if (item.kind === "error" && item.agentId === agentId) {
        app.workspace?.seenErrors.add(item.key);
      }
    }
  });

  function open(dialog: HTMLDialogElement) {
    dialog.showModal();
  }
</script>

<dialog class="paper" aria-labelledby={id} {@attach open} {onclose}>
  <header>
    <Face {persona} state={agent?.state ?? "disconnected"} height={104} />
    <div>
      <h2 {id}>{name}</h2>
      {#if agent !== undefined}
        <p>{t.states[agent.state] ?? agent.state}</p>
        <p>
          {[modelOf(agent), context === null ? null : t.agent.context(context)]
            .filter((part) => part !== null)
            .join(" · ")}
        </p>
      {:else}
        <p>{persona === null ? t.agent.unknown : t.states.disconnected}</p>
      {/if}
      <p class="id">{agentId}</p>
    </div>
    <form method="dialog"><button class="btn">{t.agent.close}</button></form>
  </header>
  {#if app.operator}
    <Transcript {lobby} {agentId} />
    <div class="write">
      {#if isWorking(agent)}
        <div class="stop">
          <button class="btn" disabled={app.link.phase !== "live"} onclick={stop}>
            {t.agent.stop}
          </button>
          {#if stopped !== null}
            <span role="status">{stopped === "sent" ? t.agent.stopSent : t.agent.stopFailed}</span>
          {/if}
        </div>
      {/if}
      {#if isPresent(agent)}
        <Composer {agentId} {name} />
      {:else}
        <p>{i18n.reason("agent_unavailable")}</p>
      {/if}
    </div>
  {/if}
</dialog>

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
    background: rgb(10 24 18 / 0.55);
  }
  header {
    display: flex;
    gap: 14px;
    align-items: flex-end;
    padding: 12px 20px 0;
    border-bottom: 7px solid var(--mat-edge);
    background: var(--wall);
    color: var(--wall-ink);
  }
  header div {
    flex: 1;
    min-width: 0;
    padding-bottom: 10px;
    font-size: 13.5px;
    line-height: 1.5;
  }
  h2 {
    font-size: 19px;
    overflow-wrap: anywhere;
  }
  .id {
    font-size: 12px;
    overflow-wrap: anywhere;
  }
  header form {
    align-self: flex-start;
  }
  .write {
    display: grid;
    gap: 10px;
    padding: 12px 20px 16px;
    border-top: 1px solid var(--line);
  }
  .stop {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
    align-items: center;
    font-size: 13px;
  }
</style>

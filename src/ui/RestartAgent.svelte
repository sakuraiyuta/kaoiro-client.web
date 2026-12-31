<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { connected } from "../launches.svelte";
  import { isResetting } from "../protocol/lobby";
  import type { LobbyState } from "../protocol/types";
  import { askingAbout } from "./asking.svelte";
  import { useApp } from "./context";
  import { nameOf } from "./desks";
  import Dialog from "./Dialog.svelte";
  import { hostOf } from "./launch";
  import { targetOf } from "./target";

  /** Restarts an agent after asking. The button keeps its place and says why it cannot be used. */
  let { lobby, agentId }: { lobby: LobbyState; agentId: string } = $props();

  const app = useApp();
  const t = $derived(i18n.t.launch);
  const id = $props.id();
  const name = $derived(nameOf(lobby, agentId));
  const now = $derived(targetOf(lobby, agentId));
  const resetting = $derived(isResetting(lobby, agentId));
  const state = $derived(lobby.agents.get(agentId)?.state ?? "");
  const wait = $derived(app.launches?.waitOf(agentId) ?? null);
  const reply = $derived(app.launches?.notes.find((note) => note.agentId === agentId)?.reply);

  /** Empty for what the window says already. */
  const why = $derived.by(() => {
    if (app.link.phase !== "live") return "";
    if (wait !== null) return wait === "restart" ? t.restart.wait : t.restoreWait;
    if (app.launches?.canAsk(agentId) !== true)
      return reply === "unconfirmed" ? t.unconfirmed : t.sending;
    const isConnected = connected(lobby, agentId);
    if (isConnected !== true)
      return isConnected === false ? t.restart.notConnected : i18n.t.agent.stateUnknown;
    if (now.host !== true) return now.host === false ? t.noHost : t.hostUnknown;
    return resetting ? "" : null;
  });

  const question = askingAbout(
    () => now,
    () => why === null,
  );
  $effect(() => {
    if (resetting) question.end();
  });

  function go(): void {
    if (!question.isReady) return;
    question.close();
    void app.launches?.ask("restart", agentId, hostOf(agentId));
  }
</script>

<div>
  <button
    class="btn halt"
    disabled={why !== null}
    aria-describedby={why ? id : undefined}
    onclick={question.ask}
  >
    {t.restart.go}
  </button>
  {#if why}<p {id}>{why}</p>{/if}
  {#if question.isOver}<p role="status">{t.over}</p>{/if}
</div>
{#if question.isOpen}
  <Dialog title={t.restart.heading(name)} band="halt" onclose={question.close}>
    <p><strong>{t.restart.state(i18n.t.states[state] ?? state)}</strong></p>
    <p>{t.restart.loses}</p>
    <p>{t.restart.keeps}</p>
    <p>{t.restart.approvals}</p>
    <p>{t.restart.fallback}</p>
    <div class="actions">
      <button class="btn" onclick={question.close}>{i18n.t.matters.cancel}</button>
      <button class="btn main halt" disabled={!question.isReady} onclick={go}>
        {t.restart.go}
      </button>
    </div>
  </Dialog>
{/if}

<style>
  div {
    display: grid;
    gap: 4px;
    justify-items: start;
  }
  div p {
    font-size: var(--fs-small);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: flex-end;
  }
</style>

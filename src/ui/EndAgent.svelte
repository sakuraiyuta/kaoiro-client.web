<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { askingAbout } from "./asking.svelte";
  import { useApp } from "./context";
  import { nameOf } from "./desks";
  import Dialog from "./Dialog.svelte";
  import { hostOf } from "./launch";
  import { targetOf } from "./target";

  /** Ends an agent that is connected, or the process of one that is not, after asking. */
  let { lobby, agentId, action }: { lobby: LobbyState; agentId: string; action: "stop" | "end" } =
    $props();

  const app = useApp();
  const t = $derived(i18n.t.launch);
  const name = $derived(nameOf(lobby, agentId));
  const host = $derived(hostOf(agentId));
  const now = $derived(targetOf(lobby, agentId));
  // One that was deleted is not connected either, but there is nothing left to end. At which
  // desk it is does not matter for the request, so that need not be known.
  const offered = $derived(
    now.exists === true && now.host === true && now.isConnected === (action === "stop"),
  );

  const question = askingAbout(
    () => now,
    () => offered,
  );

  function go(): void {
    if (!question.isReady) return;
    question.close();
    void app.launches?.ask(action, agentId, host);
  }
</script>

{#if offered}
  <button
    class="btn halt"
    data-end-agent={action === "stop" ? "" : undefined}
    disabled={app.launches?.canAsk(agentId) !== true}
    onclick={question.ask}
  >
    {t[action]}
  </button>
{/if}
{#if question.isOver}<p role="status">{t.over}</p>{/if}
{#if question.isOpen}
  <Dialog
    title={action === "stop" ? t.stopHeading(name) : t.endHeading(name)}
    band="halt"
    onclose={question.close}
  >
    <p>{action === "stop" ? t.stopNote : t.endNote}</p>
    <p>{action === "stop" ? t.stopKeeps : t.endKeeps}</p>
    <div class="actions">
      <button class="btn" onclick={question.close}>{i18n.t.matters.cancel}</button>
      <button
        class="btn main halt"
        disabled={!question.isReady || app.launches?.canAsk(agentId) !== true}
        onclick={go}
      >
        {t[action]}
      </button>
    </div>
  </Dialog>
{/if}

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: flex-end;
  }
</style>

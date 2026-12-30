<script lang="ts">
  import { untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { nameOf } from "./desks";
  import Dialog from "./Dialog.svelte";
  import { hostOf } from "./launch";
  import { isChanged, learned, targetOf, type Target } from "./target";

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

  /** What the person was asked about. */
  let asked = $state.raw<Target | null>(null);
  let over = $state(false);
  const ready = $derived(asked !== null && !isChanged(asked, now) && offered);
  $effect(() => {
    const found = now;
    untrack(() => {
      if (asked === null) return;
      if (isChanged(asked, found)) {
        asked = null;
        over = true;
      } else asked = learned(asked, found);
    });
  });

  function ask(): void {
    over = false;
    asked = now;
  }

  function go(): void {
    if (!ready) return;
    asked = null;
    void app.launches?.ask(action, agentId, host);
  }
</script>

{#if offered}
  <button
    class="btn halt"
    data-end-agent={action === "stop" ? "" : undefined}
    disabled={app.launches?.canAsk(agentId) !== true}
    onclick={ask}
  >
    {t[action]}
  </button>
{/if}
{#if over}<p role="status">{t.over}</p>{/if}
{#if asked !== null}
  <Dialog
    title={action === "stop" ? t.stopHeading(name) : t.endHeading(name)}
    band="halt"
    onclose={() => (asked = null)}
  >
    <p>{action === "stop" ? t.stopNote : t.endNote}</p>
    <p>{action === "stop" ? t.stopKeeps : t.endKeeps}</p>
    <div class="actions">
      <button class="btn" onclick={() => (asked = null)}>{i18n.t.matters.cancel}</button>
      <button
        class="btn main halt"
        disabled={!ready || app.launches?.canAsk(agentId) !== true}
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

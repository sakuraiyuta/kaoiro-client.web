<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { connected } from "../launches.svelte";
  import { useApp } from "./context";
  import { nameOf } from "./desks";
  import Dialog from "./Dialog.svelte";
  import { hostOf } from "./launch";

  /** Ends an agent that is connected, or the process of one that is not, after asking. */
  let { lobby, agentId, action }: { lobby: LobbyState; agentId: string; action: "stop" | "end" } =
    $props();

  const app = useApp();
  const t = $derived(i18n.t.launch);
  const name = $derived(nameOf(lobby, agentId));
  const host = $derived(hostOf(agentId));
  const isConnected = $derived(connected(lobby, agentId));
  // One that was deleted is not connected either, but there is nothing left to end.
  const exists = $derived(lobby.agents.has(agentId) || lobby.directory?.has(agentId) === true);
  const offered = $derived(
    exists && lobby.hosts?.hosts.has(host) === true && isConnected === (action === "stop"),
  );

  /** What the person was asked about. */
  const now = $derived(
    JSON.stringify([isConnected, lobby.rooms?.memberships.get(agentId) ?? null, offered]),
  );
  let asked = $state<string | null>(null);
  let over = $state(false);
  // A list that is not current says nothing about the agent.
  $effect(() => {
    if (asked === null || app.link.phase !== "live" || asked === now) return;
    asked = null;
    over = true;
  });

  function ask(): void {
    over = false;
    asked = now;
  }

  function go(): void {
    if (asked !== now) return;
    asked = null;
    void app.launches?.ask(action, agentId, host);
  }
</script>

{#if offered}
  <button class="btn" disabled={app.launches?.canAsk(agentId) !== true} onclick={ask}>
    {t[action]}
  </button>
{/if}
{#if over}<p role="status">{t.over}</p>{/if}
{#if asked !== null}
  <Dialog
    title={action === "stop" ? t.stopHeading(name) : t.endHeading(name)}
    onclose={() => (asked = null)}
  >
    <p>{action === "stop" ? t.stopNote : t.endNote}</p>
    <p>{action === "stop" ? t.stopKeeps : t.endKeeps}</p>
    <div class="actions">
      <button class="btn" onclick={() => (asked = null)}>{i18n.t.matters.cancel}</button>
      <button
        class="btn main"
        disabled={asked !== now || app.launches?.canAsk(agentId) !== true}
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

<script lang="ts">
  import { untrack } from "svelte";
  import type { Changes, Doomed } from "../changes.svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import Dialog from "./Dialog.svelte";
  import { deletable, isChanged, learned } from "./target";

  /**
   * Asks before an agent is deleted. It belongs to the page and not to a list, which has
   * nobody at the beginning of a new connection.
   */
  let { lobby, changes, doomed }: { lobby: LobbyState; changes: Changes; doomed: Doomed } =
    $props();

  // Its host does not matter for this.
  const FACTS = ["exists", "isConnected", "room", "name"] as const;
  const t = $derived(i18n.t.change);
  const { agentId, name, told } = $derived(doomed);
  const now = $derived(deletable(lobby, agentId, told));
  /** What the person was asked about. */
  let asked = $state.raw(untrack(() => now));
  const isOver = $derived(isChanged(asked, now, FACTS));
  const ready = $derived(
    !isOver && now.exists === true && now.isConnected === false && changes.canDelete(agentId),
  );
  $effect(() => {
    const found = now;
    if (isOver) changes.dropDeletion();
    else untrack(() => (asked = learned(asked, found)));
  });
</script>

<Dialog title={t.removeHeading(name)} onclose={() => changes.askToDelete(null)}>
  <p class="id">{agentId}</p>
  <p><strong>{t.removeGone}</strong></p>
  <p>{t.removeStays}</p>
  <p>{t.removeProcess}</p>
  <div class="actions">
    <button class="btn" onclick={() => changes.askToDelete(null)}>{i18n.t.matters.cancel}</button>
    <button
      class="btn main"
      disabled={!ready}
      onclick={() => {
        if (ready) void changes.delete(agentId, name);
      }}
    >
      {t.remove}
    </button>
  </div>
</Dialog>

<style>
  .id {
    color: var(--sub);
    font-size: 13px;
    overflow-wrap: anywhere;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: flex-end;
  }
</style>

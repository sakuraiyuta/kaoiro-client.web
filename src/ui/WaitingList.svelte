<script lang="ts">
  import { SERVER } from "../config";
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { nameOf } from "./desks";
  import { agentOf, isStopped, waitingKey, type Waiting } from "./waiting";

  /** `room` names the desk of an agent; without it the list belongs to one desk. */
  let {
    lobby,
    items,
    room,
  }: { lobby: LobbyState; items: readonly Waiting[]; room?: (agentId: string) => string | null } =
    $props();

  const app = useApp();
  const t = $derived(i18n.t.waiting);
  const id = $props.id();
  /** Marks whose removal did not go as it should, by key. */
  let failed = $state<Record<string, string>>({});

  function title(item: Waiting): string {
    switch (item.kind) {
      case "card":
        return item.card.kind === "permission"
          ? t.permission(item.card.tool)
          : item.card.questions.map(({ text }) => text).join(" / ");
      case "mark":
        return item.reason;
      case "error":
        return item.text ?? i18n.t.talk.error;
      case "recovery":
        return t.recovery;
      case "unreadable":
        return t.unreadable;
    }
  }

  function since(item: Waiting): string | null {
    if (item.kind === "card") return item.card.since;
    return "since" in item ? item.since : null;
  }

  async function clear(item: Waiting & { kind: "mark" }): Promise<void> {
    const key = waitingKey(item);
    const { agentId, id: mark } = item;
    const outcome = await app.request("clear_action_marker", { agent_id: agentId, id: mark });
    if (outcome.kind === "refused") failed[key] = t.notCleared(i18n.reason(outcome.reason));
    else if (outcome.kind === "unconfirmed") {
      failed[key] = t.clearUnconfirmed;
      app.reconnect();
    } else delete failed[key];
  }

  const canClear = $derived(app.link.capabilities.action_marker_clear === "v1");
</script>

{#if items.length > 0}
  <section class="paper" aria-labelledby={id}>
    <h2 {id}>{t.title(items.length)}</h2>
    <ul>
      {#each items as item (waitingKey(item))}
        {const agentId = $derived(agentOf(item))}
        {const at = $derived(since(item))}
        <li class={{ stopped: isStopped(item) }}>
          <div>
            <p class="kind">
              <strong>{isStopped(item) ? t.stopped : t.kinds[item.kind]}</strong>
              {[nameOf(lobby, agentId), room?.(agentId), at === null ? null : i18n.time(at)]
                .filter((part) => part != null)
                .join(" · ")}
            </p>
            <p class="title">{title(item)}</p>
            {#if failed[waitingKey(item)] !== undefined}
              <p role="status">{failed[waitingKey(item)]}</p>
            {/if}
          </div>
          {#if item.kind === "card"}
            <button class="btn" onclick={() => (app.workspace!.card = item.card)}>
              {item.card.kind === "permission" ? t.look : t.answer}
            </button>
          {:else if item.kind === "recovery" || item.kind === "unreadable"}
            <a class="btn" href={SERVER} target="_blank" rel="noopener noreferrer">{t.dashboard}</a>
          {:else}
            <a class="btn" href={app.router.link({ agent: agentId })}>{t.talk}</a>
            {#if item.kind === "mark" && canClear}
              <button class="btn" disabled={app.link.phase !== "live"} onclick={() => clear(item)}>
                {t.clear}
              </button>
            {/if}
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  section {
    margin: 0 0 22px;
    padding: 14px 22px 8px;
  }
  h2 {
    font-size: 17px;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 12px;
    align-items: center;
    padding: 10px 0 10px 12px;
    border-top: 1px solid var(--line);
    border-left: 4px solid transparent;
  }
  li.stopped {
    border-left-color: var(--red);
  }
  li div {
    flex: 1 1 260px;
    min-width: 0;
  }
  .kind {
    color: var(--sub);
    font-size: 13px;
  }
  .stopped strong {
    color: var(--red);
  }
  .title {
    display: -webkit-box;
    overflow: hidden;
    overflow-wrap: anywhere;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
  }
  a.btn {
    text-decoration: none;
  }
</style>

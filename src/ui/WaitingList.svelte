<script lang="ts">
  import { SERVER } from "../config";
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { nameOf, personaOf } from "./desks";
  import Face from "./Face.svelte";
  import { waitingLevel } from "./levels";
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
          <Face
            persona={personaOf(lobby, agentId)}
            state={lobby.agents.get(agentId)?.state ?? "disconnected"}
            height={48}
          />
          <div>
            <p class="kind">
              <strong class="mark" data-level={waitingLevel(item)}>
                {isStopped(item) ? t.stopped : t.kinds[item.kind]}
              </strong>
              {[nameOf(lobby, agentId), room?.(agentId), at === null ? null : i18n.time(at)]
                .filter((part) => part != null)
                .join(" · ")}
            </p>
            <p class="title">{title(item)}</p>
            <div class="buttons">
              {#if item.kind === "card"}
                <button class="btn main" onclick={() => (app.workspace!.card = item.card)}>
                  {item.card.kind === "permission" ? t.look : t.answer}
                </button>
              {:else if item.kind === "recovery" || item.kind === "unreadable"}
                <a class="btn main" href={SERVER} target="_blank" rel="noopener noreferrer">
                  {t.dashboard}
                </a>
              {:else}
                <a class="btn" href={app.router.link({ agent: agentId })}>{t.talk}</a>
                {#if item.kind === "mark" && canClear}
                  <button
                    class="btn"
                    disabled={!app.workspace?.canClear(item)}
                    onclick={() => app.workspace?.clearMark(item)}
                  >
                    {t.clear}
                  </button>
                {/if}
              {/if}
            </div>
          </div>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  section {
    margin: 0 0 22px;
    padding: 14px 0 8px;
    overflow-wrap: anywhere;
  }
  h2 {
    margin-bottom: 12px;
    padding: 0 22px;
    font-size: var(--fs-text);
  }
  /* The stripe of a stopped row is at the edge of the paper. */
  li {
    display: grid;
    grid-template-columns: 48px minmax(0, 1fr);
    gap: 0 12px;
    align-items: start;
    padding: 10px 22px 10px 16px;
    border-top: 1px solid var(--line);
    border-left: 6px solid transparent;
  }
  li.stopped {
    border-left-color: var(--stop);
  }
  .kind {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  .kind strong {
    margin-right: 6px;
  }
  .title {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    font-weight: 700;
  }
  .stopped .title {
    font-size: var(--fs-statement);
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 12px;
    margin-top: 8px;
  }
  a.btn {
    text-decoration: none;
  }
</style>

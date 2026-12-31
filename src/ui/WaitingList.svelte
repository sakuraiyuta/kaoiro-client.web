<script lang="ts">
  import { LEGACY_DASHBOARD } from "../config";
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState, OperatorQuestion } from "../protocol/types";
  import { useApp } from "./context";
  import { isTired, nameOf, personaOf } from "./desks";
  import Face from "./Face.svelte";
  import { matterLine } from "./later";
  import { waitingLevel } from "./levels";
  import { agentOf, isStopped, waitingCardTitle, waitingKey, type Waiting } from "./waiting";

  /**
   * `room` names the desk of an agent; without it the list belongs to one desk. `asked` waits
   * for the agent and is in no number.
   */
  let {
    lobby,
    items,
    asked = [],
    unreadable = false,
    room,
  }: {
    lobby: LobbyState;
    items: readonly Waiting[];
    asked?: readonly OperatorQuestion[];
    unreadable?: boolean;
    room?: (agentId: string) => string | null;
  } = $props();

  const app = useApp();
  const t = $derived(i18n.t.waiting);
  const id = $props.id();

  function title(item: Waiting): string {
    switch (item.kind) {
      case "card":
      case "question":
        return waitingCardTitle(item, t);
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
    if (item.kind === "question") return item.question.askedAt;
    return "since" in item ? item.since : null;
  }

  function openPermission(event: MouseEvent, agentId: string): void {
    if (!app.operator || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (app.workspace) app.workspace.permissionFocus = agentId;
  }

  const canClear = $derived(app.link.capabilities.action_marker_clear === "v1");
</script>

{#snippet who(agentId: string, at: string | null)}
  {[nameOf(lobby, agentId), room?.(agentId), at === null ? null : i18n.time(at)]
    .filter((part) => part != null)
    .join(" · ")}
{/snippet}

{#snippet face(agentId: string)}
  <Face
    persona={personaOf(lobby, agentId)}
    state={lobby.agents.get(agentId)?.state ?? "disconnected"}
    tired={isTired(lobby.agents.get(agentId))}
    height={48}
  />
{/snippet}

{#if items.length > 0 || asked.length > 0 || unreadable}
  <section class="paper" aria-labelledby={id}>
    <h2 {id}>{t.title(items.length)}</h2>
    <ul hidden={items.length === 0}>
      {#each items as item (waitingKey(item))}
        {const agentId = $derived(agentOf(item))}
        {const at = $derived(since(item))}
        <li class={{ stopped: isStopped(item) }}>
          {@render face(agentId)}
          <div>
            <p class="kind">
              <strong class="mark" data-level={waitingLevel(item)}>
                {isStopped(item) ? t.stopped : t.kinds[item.kind]}
              </strong>
              {@render who(agentId, at)}
            </p>
            <p class="title">{title(item)}</p>
            {#if item.kind === "question" && item.question.matter !== undefined}
              <p class="kind">{matterLine(item.question.matter)}</p>
            {/if}
            {#if item.kind === "question" && !isStopped(item) && item.question.content.neededBy}
              <p class="kind">{t.neededBy} {item.question.content.neededBy}</p>
            {/if}
            <div class="buttons">
              {#if item.kind === "card"}
                <button
                  data-check-repeat
                  class="btn main"
                  onclick={() => (app.workspace!.card = item.card)}
                >
                  {item.card.kind === "permission" ? t.look : t.answer}
                </button>
              {:else if item.kind === "question"}
                <button
                  data-check-repeat
                  class="btn main"
                  onclick={() => app.questions?.show(item.question.id)}
                >
                  {t.answer}
                </button>
              {:else if item.kind === "recovery"}
                <a
                  class="btn main"
                  href={app.router.link({ agent: agentId })}
                  onclick={(event) => openPermission(event, agentId)}
                >
                  {i18n.t.permission.openSettings}
                </a>
              {:else if item.kind === "unreadable"}
                <a
                  class="btn main"
                  href={LEGACY_DASHBOARD}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t.dashboard}
                </a>
              {:else}
                <a class="btn" href={app.router.link({ agent: agentId })}>{t.talk}</a>
                {#if item.kind === "mark" && canClear}
                  <button
                    data-check-press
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
    {#if unreadable}<p class="line">{t.questionsUnreadable}</p>{/if}
    {#if asked.length > 0}
      <h3>{t.askedBack}</h3>
      <ul>
        {#each asked as question (question.id)}
          <li>
            {@render face(question.agentId)}
            <div>
              <p class="kind">{@render who(question.agentId, question.askedAt)}</p>
              <p class="title">{question.content.decision}</p>
              {#if question.matter !== undefined}
                <p class="kind">{matterLine(question.matter)}</p>
              {/if}
              <div class="buttons">
                <button class="btn" onclick={() => app.questions?.show(question.id)}>
                  {t.open}
                </button>
              </div>
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<style>
  section {
    margin: 0 0 22px;
    padding: 14px 0 8px;
    overflow-wrap: anywhere;
  }
  h2,
  h3 {
    margin-bottom: 12px;
    padding: 0 22px;
    font-size: var(--fs-text);
  }
  h3 {
    margin-top: 16px;
  }
  .line {
    padding: 8px 22px;
    border-top: 1px solid var(--line);
    color: var(--sub);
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
    gap: 8px;
    margin-top: 8px;
  }
  a.btn {
    text-decoration: none;
  }
</style>

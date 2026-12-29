<script lang="ts">
  import { onDestroy, tick, type Snippet } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import { useApp } from "./context";
  import Dialog from "./Dialog.svelte";
  import { focusOn } from "./focus";
  import { isStopped, waitingCardTitle, waitingKey, type WaitingCard } from "./waiting";

  type Props = {
    items: readonly WaitingCard[];
    name: string;
    stop?: Snippet;
    outcome?: string;
  };
  let { items, name, stop, outcome }: Props = $props();
  const app = useApp();
  const t = $derived(i18n.t.waiting);
  const stopped = $derived(items.some(isStopped));
  const first = $derived(items[0]);
  const label = $derived(
    items.length > 1
      ? t.inConversation(items.length)
      : first?.kind === "card" && first.card.kind === "permission"
        ? t.answerPermission
        : t.answerQuestion,
  );
  let choosing = $state(false);
  let opener = $state<HTMLButtonElement>();
  let closeCard: (() => void) | undefined;

  onDestroy(() => closeCard?.());
  $effect(() => {
    if (items.length === 0) choosing = false;
  });

  function open(item: WaitingCard): void {
    const { workspace, questions } = app;
    if (item.kind === "card" && workspace) {
      workspace.card = item.card;
      closeCard = () => {
        if (workspace.card === item.card) workspace.card = null;
      };
    } else if (item.kind === "question" && questions) {
      const id = item.question.id;
      questions.show(id);
      closeCard = () => {
        if (questions.shown === id) questions.show(null);
      };
    }
  }

  function press(): void {
    if (opener) focusOn(opener);
    if (items.length > 1) choosing = true;
    else if (first) open(first);
  }

  async function select(item: WaitingCard): Promise<void> {
    choosing = false;
    await tick();
    if (!app.operator || !opener?.isConnected) return;
    focusOn(opener);
    open(item);
  }
</script>

{#if stop || outcome || first}
  <div class="row">
    {#if stop || first}
      <div class="controls">
        {@render stop?.()}
        {#if first}
          <button
            class="btn main"
            type="button"
            bind:this={opener}
            aria-label={stopped ? `${label}, ${t.stopped}` : undefined}
            onclick={press}
          >
            <span class="mark" data-level={stopped ? "stopped" : "attention"} aria-hidden="true"
            ></span>
            {label}
          </button>
        {/if}
      </div>
    {/if}
    {#if outcome}<span role="status">{outcome}</span>{/if}
  </div>
{/if}

{#if choosing && first}
  <Dialog
    title={t.fromAgent(name)}
    light
    focusTitle
    closeAtHeading
    onclose={() => (choosing = false)}
  >
    {#each items as item (waitingKey(item))}
      <div class="entry">
        <p>{waitingCardTitle(item, t)}</p>
        <button class="btn main" onclick={() => select(item)}>
          {item.kind === "card" && item.card.kind === "permission" ? t.look : t.answer}
        </button>
      </div>
    {/each}
  </Dialog>
{/if}

<style>
  .row,
  .controls,
  .entry {
    display: flex;
    align-items: center;
    gap: 6px 12px;
  }
  .row {
    flex-wrap: wrap;
  }
  .controls,
  button {
    min-width: 0;
  }
  .entry {
    justify-content: space-between;
    overflow-wrap: anywhere;
  }
</style>

<script lang="ts">
  import { onDestroy, tick, type Snippet } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import { useApp } from "./context";
  import Dialog from "./Dialog.svelte";
  import { focusOn } from "./focus";
  import { narrow } from "./screen";
  import { isStopped, waitingCardTitle, waitingKey, type WaitingCard } from "./waiting";

  type Props = {
    items: readonly WaitingCard[];
    questionsPending: boolean;
    control: string;
    name: string;
    stop?: Snippet;
    outcome?: string;
  };
  let { items, questionsPending, control, name, stop, outcome }: Props = $props();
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
  const shortAnswer = $derived(narrow.current && i18n.locale === "en" && items.length === 1);
  let choosing = $state(false);
  let lastQuestions = $state.raw<readonly WaitingCard[]>([]);
  const listed = $derived(questionsPending ? [...items, ...lastQuestions] : items);
  let opener = $state<HTMLButtonElement>();
  let closeCard: (() => void) | undefined;

  onDestroy(() => closeCard?.());
  $effect(() => {
    if (questionsPending) return;
    lastQuestions = items.filter((item) => item.kind === "question");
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
    if (questionsPending && item.kind === "question") return;
    choosing = false;
    await tick();
    const current = items.find((entry) => waitingKey(entry) === waitingKey(item));
    if (!app.operator || !opener?.isConnected || !current) return;
    focusOn(opener);
    open(current);
  }
</script>

{#if stop || outcome || first}
  <div class="row">
    {#if stop || first}
      <div class="controls">
        {@render stop?.()}
        {#if first}
          <button
            class={["btn main", { "short-answer": shortAnswer }]}
            type="button"
            data-check-repeat
            bind:this={opener}
            data-control={control}
            aria-label={stopped ? `${label}, ${t.stopped}` : shortAnswer ? label : undefined}
            onclick={press}
          >
            <span class="mark" data-level={stopped ? "stopped" : "attention"} aria-hidden="true"
            ></span>
            {shortAnswer ? t.answer : label}
          </button>
        {/if}
      </div>
    {/if}
    {#if outcome}<span role="status">{outcome}</span>{/if}
  </div>
{/if}

{#if choosing}
  <Dialog
    title={t.fromAgent(name)}
    light
    focusTitle
    closeAtHeading
    onclose={() => (choosing = false)}
  >
    {#each listed as item (waitingKey(item))}
      <div class="entry">
        <p>{waitingCardTitle(item, t)}</p>
        <button
          class="btn main"
          type="button"
          data-check-repeat
          aria-disabled={questionsPending && item.kind === "question" ? true : undefined}
          onclick={() => select(item)}
        >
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
  .controls:has(.main) {
    flex: 1 1 auto;
  }
  .controls > .main {
    margin-inline-start: auto;
  }
  .short-answer {
    flex: none;
    padding-inline: 4px;
  }
  .short-answer .mark {
    padding-inline: 2px;
  }
  .entry {
    justify-content: space-between;
    overflow-wrap: anywhere;
  }
  .entry > button {
    flex-shrink: 0;
    white-space: nowrap;
  }
  /* In the wide window the button follows its title. */
  @media (width > 640px) {
    .entry {
      justify-content: flex-start;
    }
  }
</style>

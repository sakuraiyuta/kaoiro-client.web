<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Workspace } from "../workspace.svelte";
  import { answersOf, cardKey, emptyAnswer, type Card } from "./waiting";

  let {
    card,
    workspace,
    closed,
    disabled,
  }: {
    card: Card & { kind: "question" };
    workspace: Workspace;
    /** The answer went out or nobody waits for it. What was written can still be copied. */
    closed: boolean;
    disabled: boolean;
  } = $props();

  const t = $derived(i18n.t.cards);
  const id = $props.id();
  const key = $derived(cardKey(card));
  const draft = $derived(workspace.answers.get(key) ?? emptyAnswer(card.questions));
  const answers = $derived(answersOf(card.questions, draft));

  function choose(question: number, option: number, on: boolean): void {
    const { multiple } = card.questions[question]!;
    const chosen = draft.chosen.map((options, index) => {
      if (index !== question) return options;
      const others = multiple ? options.filter((each) => each !== option) : [];
      return on ? [...others, option] : others;
    });
    // One choice and own words exclude each other: the agent expects one of them.
    const words = multiple ? draft.words : draft.words.with(question, "");
    workspace.answers.set(key, { chosen, words });
  }

  function write(question: number, text: string): void {
    const { multiple } = card.questions[question]!;
    const chosen = multiple || text === "" ? draft.chosen : draft.chosen.with(question, []);
    workspace.answers.set(key, { chosen, words: draft.words.with(question, text) });
  }

  // The browser would send the answer for Enter on a choice.
  const optionKey = (event: KeyboardEvent) => event.key === "Enter" && event.preventDefault();

  function submit(event: SubmitEvent): void {
    event.preventDefault();
    if (answers !== null) void workspace.answer(card, answers);
  }
</script>

<form onsubmit={submit}>
  {#each card.questions as question, index (index)}
    {const exclusive = $derived(!question.multiple && question.options.length > 0)}
    <fieldset>
      <legend>
        {#if question.header !== ""}<small>{question.header}</small>{/if}
        <span class="text">{question.text}</span>
      </legend>
      {#if question.multiple}<p class="sub">{t.several}</p>{/if}
      {#each question.options as option, position (position)}
        <label class="option">
          <input
            type={question.multiple ? "checkbox" : "radio"}
            name="{id}-{index}"
            onkeydown={optionKey}
            disabled={closed}
            checked={draft.chosen[index]?.includes(position)}
            onchange={(event) => choose(index, position, event.currentTarget.checked)}
          />
          <span>
            <b>{option.label}</b>
            {#if option.description !== ""}<span class="about">{option.description}</span>{/if}
          </span>
        </label>
        {#if option.preview !== null}
          <details>
            <summary>{t.preview(option.label)}</summary>
            <pre>{option.preview}</pre>
          </details>
        {/if}
      {/each}
      <label class="own" for="{id}-{index}-own">
        {exclusive ? t.orOwnWords : question.options.length > 0 ? t.ownWordsToo : t.ownWords}
      </label>
      {#if exclusive}<p class="sub" id="{id}-{index}-hint">{t.onlyOne}</p>{/if}
      <textarea
        id="{id}-{index}-own"
        aria-describedby={exclusive ? `${id}-${index}-hint` : undefined}
        rows="2"
        readonly={closed}
        value={draft.words[index]}
        oninput={(event) => write(index, event.currentTarget.value)}></textarea>
    </fieldset>
  {/each}
  <div class="acts">
    <button data-check-press type="submit" class="btn main" disabled={disabled || answers === null}>
      {t.answer}
    </button>
    <button
      data-check-press
      type="button"
      class="btn"
      {disabled}
      onclick={() => workspace.answer(card, null)}
    >
      {t.decline}
    </button>
    {#if answers === null && !disabled}
      <p class="sub">
        {t.incomplete(card.questions.length, card.questions[0]!.options.length > 0)}
      </p>
    {/if}
  </div>
</form>

<style>
  fieldset {
    min-width: 0;
    margin: 16px 0 0;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0;
    font-size: var(--fs-statement);
    font-weight: 700;
    line-height: 1.6;
  }
  small {
    display: block;
    color: var(--sub);
  }
  .text {
    white-space: pre-wrap;
  }
  .option {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    margin-top: 8px;
    padding: 10px 14px;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
    cursor: pointer;
  }
  .option:has(:checked) {
    border-color: var(--act);
    background: var(--mine);
  }
  .option span {
    min-width: 0;
  }
  input {
    flex: none;
    width: 19px;
    height: 19px;
    margin: 4px 0 0;
    accent-color: var(--act);
  }
  .about {
    display: block;
    color: var(--sub);
    white-space: pre-wrap;
  }
  details {
    margin: 4px 14px 0;
  }
  pre {
    max-height: 320px;
    margin: 4px 0 0;
    padding: 8px 12px;
    overflow: auto;
    border-radius: 4px;
    background: var(--code);
  }
  .own {
    display: block;
    margin-top: 12px;
    font-size: var(--fs-small);
    font-weight: 700;
  }
  textarea {
    width: 100%;
    padding: 8px 12px;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
    font: inherit;
    resize: vertical;
  }
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  /* The ring of the field does not touch the sentence above it. */
  .own + .sub {
    margin-bottom: 8px;
  }
  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    margin-top: 18px;
  }
</style>

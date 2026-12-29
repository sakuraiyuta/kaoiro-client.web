<script lang="ts">
  import { untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import { askedBack, awaitsOperator } from "../protocol/questions";
  import { LOBBY, type LobbyState } from "../protocol/types";
  import { ASK_BACK_LIMIT, type Draft, type LaterQuestions } from "../questions.svelte";
  import { useApp } from "./context";
  import { nameOf, personaOf } from "./desks";
  import Face from "./Face.svelte";
  import { atStart, modal } from "./focus";
  import { matterLine, overWords } from "./later";
  import Markdown from "./Markdown.svelte";
  import { inlineMarkdown } from "./markdown";

  /** One question for later, as the list has it, until the person closes it. */
  let { lobby, questions, shown }: { lobby: LobbyState; questions: LaterQuestions; shown: string } =
    $props();

  const app = useApp();
  const t = $derived(i18n.t.later);
  const id = $props.id();
  const listed = $derived(
    lobby.questions.kind === "known" ? lobby.questions.rows.get(shown) : undefined,
  );
  /** What it last showed stays while the list does not have the question. */
  let last = $state.raw(untrack(() => listed));
  $effect.pre(() => {
    if (listed !== undefined) last = listed;
  });
  const question = $derived(listed ?? last);
  const over = $derived(question !== undefined && question.state !== "open");
  const draft = $derived(question && questions.draft(question));
  const held = $derived(questions.held(shown));
  let asking = $state(false);

  const words = $derived.by(() => {
    const said = questions.wordsOf(shown);
    if (said === null) return held ? i18n.t.composer.sending : null;
    return typeof said === "string"
      ? t.words[said]
      : i18n.t.composer.refused(i18n.reason(said.reason));
  });
  /**
   * Why nothing can be sent, apart from the question being held or over. That it left the
   * list is said also of one that is over.
   */
  const why = $derived.by(() => {
    if (app.link.phase !== "live") return over ? null : i18n.t.composer.offline;
    if (lobby.questions.kind !== "known") {
      return over ? null : i18n.t.waiting.questionsUnreadable;
    }
    return listed === undefined ? t.words.gone : null;
  });
  /** The room where it was asked, if the agent is known to be in another one now. */
  const elsewhere = $derived.by(() => {
    if (question === undefined) return null;
    const now = lobby.rooms?.memberships.get(question.agentId);
    if (now === undefined || now === question.roomId) return null;
    const named = question.roomId === LOBBY ? i18n.t.desks.waitingRoom : question.roomId;
    return question.roomName ?? named;
  });

  function write(change: Partial<Draft>): void {
    questions.write(question!, change);
  }

  const optionKey = (e: KeyboardEvent) => e.key === "Enter" && e.preventDefault();
  function answer(event: SubmitEvent): void {
    event.preventDefault();
    void questions.answer(question!);
  }
</script>

{#snippet inline(text: string)}
  {const html = $derived(inlineMarkdown(text))}
  {#if html === null}{text}{:else}{@html html}{/if}
{/snippet}

{#snippet part(heading: string, text: string | null)}
  {#if text}
    <section>
      <h3>{heading}</h3>
      <Markdown {text} />
    </section>
  {/if}
{/snippet}

{#if question !== undefined && draft !== undefined}
  {const content = $derived(question.content)}
  {#snippet ranked(numbers: number[])}
    <ol>
      {#each numbers as n}
        {const option = $derived(content.options[n - 1])}
        {#if option}
          <li>
            <b>{@render inline(option.label)}</b>
            {#if content.options.some((other) => other !== option && other.label === option.label)}
              <span class="sub">{t.optionNumber(n)}</span>
              <Markdown text={option.description} />
            {/if}
          </li>
        {/if}
      {/each}
    </ol>
  {/snippet}
  <dialog
    class="paper"
    data-waiting-card
    aria-labelledby={id}
    {@attach modal(() => true)}
    {@attach atStart}
    onclose={() => questions.show(null)}
  >
    <header>
      <div>
        {#if awaitsOperator(question)}
          <p>
            <span class="mark" data-level={content.waiting ? "stopped" : "attention"}>
              {content.waiting ? i18n.t.waiting.stopped : i18n.t.waiting.kinds.question}
            </span>
          </p>
        {/if}
        <p class="kind">{t.of(nameOf(lobby, question.agentId))}</p>
        <h2 {id}>{@render inline(content.decision)}</h2>
        {#if question.matter !== undefined}
          <p class="sub">{matterLine(question.matter)}</p>
        {/if}
      </div>
      <Face
        persona={personaOf(lobby, question.agentId)}
        state={lobby.agents.get(question.agentId)?.state ?? "disconnected"}
        height={88}
      />
    </header>

    <div class="status" role="status">
      {#if draft.rewritten}<p><strong>{t.rewritten}</strong></p>{/if}
      {#if words !== null}<p><strong>{words}</strong></p>{/if}
      {#if why !== null && why !== words}<p>{why}</p>{/if}
      {#if askedBack(question)}<p>{t.withoutWaiting}</p>{/if}
    </div>
    {#if over}
      <section>
        <p><strong>{overWords(question)}</strong></p>
        {#if question.answer !== null}
          {const picked = $derived(content.options[(question.answer.option ?? 0) - 1])}
          {#if question.answer.order}{@render ranked(question.answer.order)}{/if}
          {#if picked !== undefined}<p>{@render inline(picked.label)}</p>{/if}
          {#if question.answer.comment !== null}<Markdown text={question.answer.comment} />{/if}
        {/if}
        {#if question.withdrawReason !== null}<Markdown text={question.withdrawReason} />{/if}
        {#if question.state === "answered" && question.delivery === "handed_over"}
          <p>{t.askAgent}</p>
        {/if}
      </section>
    {/if}

    <form onsubmit={answer}>
      {@render part(t.background, content.background)}
      {#if content.options.length > 0}
        <fieldset disabled={held}>
          <legend>{content.order && !over ? t.order : t.options}</legend>
          {#if content.order && !over}
            <p>{t.hint}</p>
          {/if}
          {#each content.options as option, index (index)}
            {const n = index + 1}
            {const rank = $derived(draft.order.indexOf(n) + 1)}
            <label class="option">
              {#if !over && content.order}
                <input
                  type="checkbox"
                  onkeydown={optionKey}
                  checked={rank > 0}
                  onchange={() =>
                    write({
                      order: rank ? draft.order.filter((i) => i !== n) : [...draft.order, n],
                    })}
                />
              {:else if !over}
                <input
                  type="radio"
                  onkeydown={optionKey}
                  name="{id}-option"
                  checked={draft.option === index + 1}
                  onchange={() => write({ option: index + 1 })}
                />
              {/if}
              <span>
                {#if content.order && !over}
                  <span class="position">{t.optionNumber(n)} · <b>{t.rank(rank)}</b></span>
                {/if}
                <b>{@render inline(option.label)}</b>
                <Markdown text={option.description} />
              </span>
            </label>
          {/each}
          {#if !over && content.order}
            <p role="status">
              {t.placed(draft.order.length, content.options.length)}
              <span class="unseen">
                {#each draft.order as number, index}
                  {" · "}{t.rank(index + 1)} · {t.optionNumber(number)}
                {/each}
              </span>
            </p>
            <button
              type="button"
              class="btn"
              disabled={!draft.order.length}
              onclick={(event) => {
                write({ order: [] });
                event.currentTarget.form?.querySelector("input")?.focus();
              }}
            >
              {t.startOver}
            </button>
            {#if app.link.capabilities.operator_question_exchanges !== "v1"}
              <p>{t.unsupportedOrder}</p>
            {/if}
          {:else if !over}
            <label class="option">
              <input
                type="radio"
                onkeydown={optionKey}
                name="{id}-option"
                checked={draft.option === 0}
                onchange={() => write({ option: 0 })}
              />
              <span>{t.noOption}</span>
            </label>
          {/if}
        </fieldset>
      {/if}
      {#each question.exchanges as exchange, index (index)}
        <section class="exchange">
          <h3>{t.youAsked}</h3>
          <Markdown text={exchange.text} />
          {#if exchange.delivery !== "not_needed" || exchange.reply === null}
            <p class="sub">{t.delivery[exchange.delivery]}</p>
          {/if}
          {#if exchange.reply !== null}
            <h3>{t.reply}</h3>
            <Markdown text={exchange.reply} />
          {/if}
        </section>
      {/each}
      {@render part(t.recommendation, content.recommendation)}
      {@render part(content.waiting ? t.stopped : t.meanwhile, content.meanwhile)}
      {@render part(t.neededBy, content.neededBy)}
      {@render part(t.cost, content.costOfChange)}
      {#if elsewhere !== null}<p class="sub">{t.askedAt(elsewhere)}</p>{/if}

      {#if !over}
        <label for="{id}-comment">{t.comment}</label>
        <textarea
          id="{id}-comment"
          rows="3"
          readonly={held}
          value={draft.comment}
          oninput={(event) => write({ comment: event.currentTarget.value })}></textarea>
        <button class="btn main" disabled={!questions.canAnswer(question)}>
          {t.send}
        </button>
      {/if}
      {#if app.link.capabilities.operator_question_exchanges === "v1" && awaitsOperator(question)}
        {#if question.exchanges.length >= ASK_BACK_LIMIT}
          <p>{t.words.limit}</p>
        {:else if asking || draft.askText !== ""}
          <label for="{id}-ask">{t.askBack}</label>
          <textarea
            id="{id}-ask"
            rows="3"
            readonly={held}
            value={draft.askText}
            oninput={(event) => write({ askText: event.currentTarget.value })}></textarea>
          <button
            type="button"
            class="btn"
            disabled={!questions.canAskBack(question) || draft.askText.trim() === ""}
            onclick={() => void questions.askBack(question)}
          >
            {t.sendBack}
          </button>
        {:else}
          <button type="button" class="btn" disabled={held} onclick={() => (asking = true)}>
            {t.askBack}
          </button>
        {/if}
      {/if}
    </form>

    {#if over && draft.revision === question.revision && draft.order.length && draft.order.join() !== question.answer?.order?.join()}
      <section>
        <h3>{t.notRecorded}</h3>
        {@render ranked(draft.order)}
      </section>
    {/if}
    {#if over && (draft.comment !== "" || draft.askText !== "")}
      <section>
        <h3>{t.youWrote}</h3>
        {#if draft.comment !== ""}<p class="plain">{draft.comment}</p>{/if}
        {#if draft.askText !== ""}<p class="plain">{draft.askText}</p>{/if}
      </section>
    {/if}

    <footer>
      {#if app.router.place.agent !== question.agentId}
        <a href={app.router.link({ agent: question.agentId })} onclick={() => questions.show(null)}>
          {over ? i18n.t.waiting.talk : i18n.t.cards.write(nameOf(lobby, question.agentId))}
        </a>
      {/if}
      <button type="button" class="btn" onclick={() => questions.show(null)}>
        {i18n.t.agent.close}
      </button>
    </footer>
  </dialog>
{/if}

<style>
  dialog {
    width: min(820px, calc(100vw - 16px));
    max-height: calc(100dvh - 16px);
    padding: 22px 28px;
    overflow-y: auto;
    border: 0;
    overflow-wrap: anywhere;
  }
  dialog::backdrop {
    background: var(--veil);
  }
  header {
    display: flex;
    gap: 16px;
    align-items: flex-end;
    justify-content: space-between;
    border-bottom: 1px solid var(--line);
  }
  header div {
    flex: 1;
    min-width: 0;
    padding-bottom: 12px;
  }
  .kind {
    font-weight: 700;
  }
  h2 {
    font-size: var(--fs-subject);
    line-height: 1.5;
  }
  h2 + p {
    margin-top: 4px;
  }
  h3,
  legend,
  form > label {
    font-size: var(--fs-text);
    font-weight: 700;
  }
  legend {
    padding: 0;
  }
  form > label {
    display: block;
  }
  .status p,
  form,
  form > :global(*),
  section {
    margin-top: 10px;
  }
  fieldset {
    min-width: 0;
    margin-inline: 0;
    padding: 0;
    border: 0;
  }
  /* As the choices of a request in QuestionCard.svelte. */
  .option {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    margin-top: 8px;
    padding: 10px 14px;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
  }
  .option:has(:checked) {
    border-color: var(--act);
    background: var(--mine);
  }
  ol {
    padding-inline-start: 1.6em;
    list-style: decimal;
  }
  .position b {
    font-size: var(--fs-text);
  }
  .position {
    display: block;
    font-size: var(--fs-small);
  }
  fieldset p[role="status"] {
    margin: 8px 0;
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
  textarea {
    display: block;
    width: 100%;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
  }
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  .plain {
    white-space: pre-wrap;
  }
  .exchange {
    padding-left: 12px;
    border-left: 3px solid var(--line);
  }
  footer > :last-child {
    margin-inline-start: auto;
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 16px;
    align-items: center;
    justify-content: space-between;
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  a {
    color: var(--link);
  }
  @media (max-width: 640px) {
    dialog {
      padding: 14px 16px;
    }
  }
</style>

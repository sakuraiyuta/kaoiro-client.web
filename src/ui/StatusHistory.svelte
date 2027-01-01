<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { i18n } from "../i18n/index.svelte";
  import type { Outcome } from "../protocol/connection";
  import { isNewer } from "../protocol/lobby";
  import { parseStatusEntry } from "../protocol/parse";
  import type { StatusEntry } from "../protocol/types";
  import { useApp } from "./context";
  import { nameOf } from "./desks";
  import Dialog from "./Dialog.svelte";
  import Markdown from "./Markdown.svelte";
  import { inlineMarkdown } from "./markdown";
  import StatusQuestion, { type Question } from "./StatusQuestion.svelte";

  /** The earlier status lines of an agent. See docs/specs/status-line-history.md. */
  let { agentId, onclose }: { agentId: string; onclose: () => void } = $props();

  const LONGEST = 160;
  const app = useApp();
  const t = $derived(i18n.t.statusHistory);
  const lobby = $derived(app.link.lobby);
  const name = $derived.by<string>((last?: string) =>
    lobby === null ? (last ?? agentId) : nameOf(lobby, agentId),
  );
  // The next connection tells nothing of a deletion, so the login remembers it.
  const isGone = $derived(
    lobby?.deleted.has(agentId) === true || app.workspace?.gone.has(agentId) === true,
  );
  /** What is answered after that is dropped. */
  let isClosed = false;
  onDestroy(() => (isClosed = true));

  /** What the page knows. Any change of it makes the rows old. */
  const generation = $derived(app.link.phase === "live" ? app.generation : null);
  const operator = $derived(app.operator);
  const limit = $derived(operator ? (lobby?.statusLimit ?? null) : null);
  const present = $derived(lobby?.statusLines?.get(agentId));
  const stamp = $derived(present && keyOf(present));
  const known = $derived({ generation, operator, limit, stamp });
  interface List {
    rows: StatusEntry[];
    /** The newest row, or null if there is none or it could not be read. */
    top: StatusEntry | null;
    partial: boolean;
    at: typeof known;
  }
  let list = $state.raw<List | null>(null);
  let isFailed = $state(false);
  /** Counts the reads that failed: a question does not outlast one. */
  let failures = $state(0);
  const opened = new SvelteSet<string>();

  function keyOf({ updatedAt, seq }: Pick<StatusEntry, "updatedAt" | "seq">): string {
    return `${updatedAt} ${seq}`;
  }

  let role: boolean | undefined;
  $effect(() => {
    const now = known;
    untrack(() => {
      if (role !== undefined && role !== now.operator) {
        list = null;
        typed = null;
        question = null;
        opened.clear();
      }
      role = now.operator;
      if (now.generation !== null && !isGone) void read();
    });
  });

  async function read(): Promise<void> {
    const channel = app.channel();
    if (channel === null) return;
    const at = known;
    isFailed = false;
    const outcome = await channel.request("status_line_history", { agent_id: agentId });
    // Something newer is read by now, or the connection was lost, which is no failure.
    if (isClosed || at !== known) return;
    const entries = outcome.kind === "done" ? outcome.reply.entries : null;
    if (Array.isArray(entries)) {
      const parsed = entries.map(parseStatusEntry);
      const rows = parsed.filter((row) => row !== null);
      list = { rows, top: parsed[0] ?? null, partial: rows.length < entries.length, at };
    } else {
      list = null;
      isFailed = true;
      failures += 1;
    }
  }

  function flip(key: string): void {
    if (!opened.delete(key)) opened.add(key);
  }

  /** The first line of a text as far as it is shown, and whether that is all of it. */
  function shortOf(text: string) {
    const line = text.split("\n", 1)[0]!;
    const letters = [...line];
    const isCut = letters.length > LONGEST;
    const words = isCut ? `${letters.slice(0, LONGEST).join("")}…` : line || t.emptyLine;
    // A cut text can end inside a link, so it is not read as Markdown.
    return { words, html: isCut ? null : inlineMarkdown(line), isAll: !isCut && line === text };
  }

  // The number
  let typed = $state<string | null>(null);
  const number = $derived(typed ?? String(limit?.number ?? ""));
  const canSave = $derived(
    generation !== null &&
      limit !== null &&
      /^\d{1,9}$/.test(number) &&
      Number(number) >= limit.min &&
      Number(number) <= limit.max &&
      Number(number) !== limit.number,
  );

  // Erasing: only what the newest read shows
  const isFresh = $derived(list !== null && list.at === known);
  /** The newest row, while the page shows it and there is something to erase. */
  const erasable = $derived.by(() => {
    if (!operator || generation === null || isGone || !list?.top) return null;
    if (present && isNewer(present, list.top)) return null;
    return list.rows.length === 1 && list.top.text === null ? null : keyOf(list.top);
  });

  // The two questions
  interface Asked extends Question {
    at: typeof known;
    failures: number;
    /** The row that was `erasable`. */
    top: string | null;
  }
  let question = $state.raw<Asked | null>(null);
  /** Whether nothing was seen since that the person did not agree to. */
  const isValid = $derived.by(() => {
    if (question === null) return false;
    const { at, kind } = question;
    if (at.generation !== generation || at.operator !== operator) return false;
    if (kind === "number") return at.limit === limit;
    return erasable === question.top && question.failures === failures;
  });
  const canSend = $derived(
    isValid &&
      (question?.state === "ready" || question?.state === "refused") &&
      (question.kind === "number" || isFresh),
  );

  $effect(() => {
    if (question?.state === "ready" && !isValid) question = null;
  });
  $effect(() => {
    if (isGone && question === null) onclose();
  });

  const ask = (kind: Question["kind"]) => {
    question = {
      kind,
      number: Number(number),
      name,
      state: "ready",
      at: known,
      failures,
      top: erasable,
    };
  };

  async function send(): Promise<void> {
    if (question === null || !canSend) return;
    const own = { ...question, state: "sending" as const };
    question = own;
    const outcome: Outcome =
      own.kind === "number"
        ? await app.change("set_status_line_retention", { retention: own.number })
        : await app.change("clear_status_line", { agent_id: agentId });
    // It is gone with the role or the login, and no reply brings it back.
    if (isClosed || question !== own) return;
    if (outcome.kind === "done" && own.kind === "number") typed = null;
    question = {
      ...own,
      state: outcome.kind,
      reason: outcome.kind === "refused" ? outcome.reason : undefined,
    };
  }
</script>

{#if !isGone}
  <Dialog title={t.title(name)} light focusTitle {onclose}>
    <div class="said" role="status">
      {#if generation === null}
        <p>{i18n.t.connection.waiting}</p>
      {:else if isFailed}
        <p>{t.failed}</p>
      {:else if list === null}
        <p>{t.loading}</p>
      {/if}
      {#if list?.partial}<p>{t.partial}</p>{/if}
      {#if list?.rows.length === 0 && !list.partial}<p>{t.none}</p>{/if}
    </div>
    {#if isFailed && generation !== null}
      <div><button class="btn" onclick={read}>{t.again}</button></div>
    {/if}
    {#if list !== null && list.rows.length > 0}
      <ul>
        {#each list.rows as row, at (keyOf(row))}
          {const key = $derived(keyOf(row))}
          <li>
            <p class="sub"><time datetime={row.updatedAt}>{i18n.moment(row.updatedAt)}</time></p>
            {#if row.text === null}
              <p class="sub">{t.cleared}</p>
            {:else if at === 0}
              <Markdown text={row.text} />
            {:else}
              {const short = $derived(shortOf(row.text))}
              {#if opened.has(key)}
                <Markdown text={row.text} />
              {:else if short.html !== null}
                <!-- Made safe by the reader of Markdown. -->
                <p>{@html short.html}</p>
              {:else}
                <p>{short.words}</p>
              {/if}
              {#if !short.isAll}
                <button class="link" aria-expanded={opened.has(key)} onclick={() => flip(key)}>
                  {opened.has(key) ? t.less : t.all}
                </button>
              {/if}
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if limit !== null}
      <div class="keep">
        <label for="history-limit">{t.limit(limit.min, limit.max)}</label>
        <div class="row">
          <input
            id="history-limit"
            type="number"
            min={limit.min}
            max={limit.max}
            value={number}
            oninput={(event) => (typed = event.currentTarget.value)}
            aria-describedby="history-limit-note"
          />
          <button class="btn" disabled={!canSave} onclick={() => ask("number")}>
            {i18n.t.matters.save}
          </button>
        </div>
        <p class="sub" id="history-limit-note">{t.limitNote(limit.number)}</p>
      </div>
    {/if}
    <div class="row end">
      {#if operator}
        <button
          class="btn gone"
          disabled={erasable === null || !isFresh}
          onclick={() => ask("line")}
        >
          {t.erase}
        </button>
      {/if}
      <button class="btn close" onclick={onclose}>{i18n.t.agent.close}</button>
    </div>
  </Dialog>
{/if}
{#if question !== null}
  <StatusQuestion
    {question}
    {canSend}
    canRepeat={isValid}
    {send}
    onclose={() => (question = null)}
  />
{/if}

<style>
  ul {
    border-top: 1px solid var(--line);
  }
  li {
    padding: 10px 0;
    border-bottom: 1px solid var(--line);
    overflow-wrap: anywhere;
  }
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  .keep {
    display: grid;
    gap: 6px;
  }
  label {
    font-size: var(--fs-small);
    font-weight: 700;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
  }
  .close {
    margin-left: auto;
  }
  input {
    width: 6em;
  }
</style>

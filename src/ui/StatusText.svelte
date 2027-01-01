<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { isRecord, list } from "../protocol/parse";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import HistoryButton from "./HistoryButton.svelte";
  import Markdown from "./Markdown.svelte";
  import { firstThree, partsOf } from "./status-parts";

  /** The status line of an agent: in its own words, or with its first line in parts. */
  let {
    lobby,
    agentId,
    inParts,
    bare = false,
    brief = false,
  }: {
    lobby: LobbyState;
    agentId: string;
    inParts?: boolean;
    /** Without the time and History, for a place that shows them in its heading. */
    bare?: boolean;
    /** Only the parts, or the first three lines of another line. */
    brief?: boolean;
  } = $props();

  const app = useApp();
  const t = $derived(i18n.t.desk);
  const line = $derived(lobby.statusLines?.get(agentId));
  const parts = $derived(
    inParts && line && line.head !== null ? partsOf(line.head, line.truncated) : null,
  );
  const states = $derived<Record<string, string>>(t.states);
  /** The table says some of what follows a colon; the rest is shown as written. */
  const known = $derived(parts === null ? undefined : states[parts.state]);
  /** Names one version of the line of one agent. */
  const stamp = $derived(JSON.stringify([agentId, line?.updatedAt, line?.seq]));
  /** The whole text of the version it was asked for; null if it could not be read. */
  let whole = $state.raw<{ stamp: string; text: string | null } | null>(null);
  const read = $derived(whole?.stamp === stamp ? whole : null);

  async function readAll(): Promise<void> {
    const asked = { stamp, agentId, line };
    const outcome = await app.request("status_line_history", { agent_id: asked.agentId });
    const entry = (outcome.kind === "done" ? list(outcome.reply.entries) : []).find(
      (row) =>
        isRecord(row) && row.seq === asked.line?.seq && row.updated_at === asked.line?.updatedAt,
    );
    const text = isRecord(entry) && typeof entry.text === "string" ? entry.text : null;
    // An answer for an agent or a version that is no longer shown is of no use.
    if (asked.stamp === stamp) whole = { stamp, text };
  }
</script>

{#if lobby.statusLines === null}
  <p class="note said">{t.linesUnknown}</p>
{:else if line === undefined && lobby.statusLinesIncomplete}
  <p class="note said">{t.lineUnknown}</p>
{:else if line === undefined || line.head === null}
  <p class="note said">
    {t.noLine}
    {#if inParts && !bare}<HistoryButton {lobby} {agentId} />{/if}
  </p>
{:else}
  {#if !bare}
    <p class="note when">
      <time datetime={line.updatedAt}>{t.written(i18n.moment(line.updatedAt))}</time>
      <!-- In parts it stands at a desk; on the list of desks it is a glance. -->
      {#if inParts}<HistoryButton {lobby} {agentId} />{/if}
    </p>
  {/if}
  <div class="said">
    {#if read?.text != null && !brief}
      <Markdown text={read.text} />
    {:else}
      {#if parts !== null}
        <!-- Every HTML here has been made safe by the reader of Markdown. -->
        <p class="part">
          <b class="token">{known ?? states[parts.token]}</b>
          {#if known === undefined && parts.detail !== null}<span>{@html parts.detail}</span>{/if}
        </p>
        <p class="part">{@html parts.target}</p>
        {#if parts.work !== null}<p class="part">{t.forWhom} {@html parts.work}</p>{/if}
        {#if parts.next !== null}<p class="part">{t.next} {@html parts.next}</p>{/if}
        {#if !brief && parts.rest.trim() !== ""}
          {#if line.truncated}
            <!-- Without the empty lines between it and the first line. -->
            <p class="cut">{parts.rest.replace(/^\s*\n/, "")}…</p>
          {:else}
            <Markdown text={parts.rest} />
          {/if}
        {/if}
      {:else if line.truncated}
        <!-- A cut text can end inside a link or a mark, so it is not read as Markdown. -->
        <p class="cut">{brief ? firstThree(line.head) : line.head}…</p>
      {:else}
        <Markdown text={brief ? firstThree(line.head) : line.head} />
      {/if}
      {#if line.truncated && !brief}
        <button class="link" onclick={readAll}>{t.readAll}</button>
        {#if read !== null}<p class="note" role="status">{t.readFailed}</p>{/if}
      {/if}
    {/if}
  </div>
{/if}

<style>
  .note {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  .cut {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .part {
    overflow-wrap: anywhere;
  }
  /* A label of the look, without a colour, an edge or a shape. */
  .token {
    font-size: var(--fs-small);
  }
  /* As in Markdown.svelte; the paper gives a link its colour. */
  .part :global(a) {
    unicode-bidi: isolate;
  }
  .part :global(.where) {
    color: var(--sub);
  }
</style>

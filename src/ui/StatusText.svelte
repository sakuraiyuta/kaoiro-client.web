<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { isRecord, list } from "../protocol/parse";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import Markdown from "./Markdown.svelte";

  /** The status line of an agent, in its own words. */
  let { lobby, agentId }: { lobby: LobbyState; agentId: string } = $props();

  const app = useApp();
  const t = $derived(i18n.t.desk);
  const line = $derived(lobby.statusLines?.get(agentId));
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
  <p class="note">{t.linesUnknown}</p>
{:else if line === undefined && lobby.statusLinesIncomplete}
  <p class="note">{t.lineUnknown}</p>
{:else if line === undefined || line.head === null}
  <p class="note">{t.noLine}</p>
{:else}
  <p class="note">
    <time datetime={line.updatedAt}>{t.written(i18n.moment(line.updatedAt))}</time>
  </p>
  {#if read?.text != null}
    <Markdown text={read.text} />
  {:else if line.truncated}
    <!-- A cut text can end inside a link or a mark, so it is not read as Markdown. -->
    <p class="cut">{line.head}…</p>
    <button class="link" onclick={readAll}>{t.readAll}</button>
    {#if read !== null}<p class="note" role="status">{t.readFailed}</p>{/if}
  {:else}
    <Markdown text={line.head} />
  {/if}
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
</style>

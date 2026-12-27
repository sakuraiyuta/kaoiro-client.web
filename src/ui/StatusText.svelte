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
  /** The whole text, and the line it belongs to. */
  let whole = $state.raw<{ seq: number; text: string } | { failed: true } | null>(null);
  const full = $derived(
    whole !== null && "text" in whole && whole.seq === line?.seq ? whole.text : null,
  );

  async function readAll(): Promise<void> {
    const asked = agentId;
    const outcome = await app.request("status_line_history", { agent_id: asked });
    if (asked !== agentId) return;
    const [newest] = outcome.kind === "done" ? list(outcome.reply.entries) : [];
    whole =
      isRecord(newest) && typeof newest.text === "string" && typeof newest.seq === "number"
        ? { seq: newest.seq, text: newest.text }
        : { failed: true };
  }
</script>

{#if lobby.statusLines === null}
  <p class="note">{t.linesUnknown}</p>
{:else if line === undefined || line.head === null}
  <p class="note">{t.noLine}</p>
{:else if full !== null}
  <Markdown text={full} />
{:else if line.truncated}
  <!-- A cut text can end inside a link or a mark, so it is not read as Markdown. -->
  <p class="cut">{line.head}…</p>
  <button class="link" onclick={readAll}>{t.readAll}</button>
  {#if whole !== null && "failed" in whole}<p class="note" role="status">{t.readFailed}</p>{/if}
{:else}
  <Markdown text={line.head} />
{/if}

<style>
  .note {
    color: var(--sub);
  }
  .cut {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>

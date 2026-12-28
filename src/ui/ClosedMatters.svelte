<script lang="ts">
  import { untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import { list, parseMatter } from "../protocol/parse";
  import { hasSheets } from "../protocol/sheets";
  import type { Matter } from "../protocol/types";
  import { useApp } from "./context";
  import LastReports from "./LastReports.svelte";
  import Markdown from "./Markdown.svelte";

  /** The closed matters of one room, or of all, newest first. */
  let { roomId = null }: { roomId?: string | null } = $props();

  const app = useApp();
  const t = $derived(i18n.t.matters);

  interface Page {
    /** What was asked for. Rows of an earlier question say nothing about now. */
    wanted: string;
    rows: readonly Matter[];
    next: string | null;
  }
  let page = $state.raw<Page | null>(null);
  let loading = $state(false);
  let failed = $state<string | null>(null);

  const live = $derived(app.link.phase === "live" && app.link.capabilities.matters === "v1");
  // Only a matter that was closed starts the list again, not any other change.
  let closed = $state(0);
  let open: readonly string[] = [];
  $effect(() => {
    const matters = app.link.lobby?.matters;
    if (matters?.kind !== "known") return;
    const now = matters.open
      .filter((matter) => roomId === null || matter.roomId === roomId)
      .map((matter) => matter.id);
    if (open.some((id) => !now.includes(id))) untrack(() => (closed += 1));
    open = now;
  });
  // What was asked for. A closed matter, a new connection or another room start again.
  const wanted = $derived(JSON.stringify([app.generation, roomId, closed]));

  const shown = $derived(live && page?.wanted === wanted ? page : null);

  async function load(after: string | null): Promise<void> {
    const asked = wanted;
    const room = roomId;
    loading = true;
    failed = null;
    const outcome = await app.request("list_matters", {
      ...(room === null ? {} : { room_id: room }),
      ...(after === null ? {} : { after }),
    });
    if (asked !== wanted) return;
    loading = false;
    if (outcome.kind !== "done") {
      failed = outcome.kind === "refused" ? i18n.reason(outcome.reason) : "";
      return;
    }
    const rows = list(outcome.reply.matters).flatMap((row) => parseMatter(row) ?? []);
    const next = typeof outcome.reply.next === "string" ? outcome.reply.next : null;
    page = { wanted, rows: after === null ? rows : [...(shown?.rows ?? []), ...rows], next };
  }

  $effect(() => {
    void wanted;
    if (live) untrack(() => void load(null));
  });
</script>

{#if !live}
  <p>{t.listOffline}</p>
{:else if shown === null}
  {#if failed === null}<p>{t.listLoading}</p>{/if}
{:else if shown.rows.length === 0}
  <p>{t.closedNone}</p>
{:else}
  <ul>
    {#each shown.rows as matter (matter.id)}
      <li>
        <h4>{matter.title}</h4>
        <p class="sub">
          {#if roomId === null}{t.roomThen(matter.roomName ?? t.unnamed)} ·
          {/if}
          {#if matter.closedAt !== null}{t.closedOn(i18n.date(matter.closedAt))}{/if}
        </p>
        {#if matter.goal !== null}
          <details>
            <summary>{t.goal}</summary>
            <Markdown text={matter.goal} />
          </details>
        {/if}
        {#if hasSheets(app.link.capabilities)}<LastReports {matter} />{/if}
      </li>
    {/each}
  </ul>
  {#if shown.next !== null}
    <button class="btn" disabled={loading || !live} onclick={() => load(page!.next)}>
      {t.more}
    </button>
  {/if}
{/if}
{#if live && failed !== null}<p role="alert"><strong>{t.closedFailed(failed)}</strong></p>{/if}

<style>
  ul {
    width: 100%;
  }
  li {
    padding: 8px 0;
    border-top: 1px solid var(--line);
  }
  h4 {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
    overflow-wrap: anywhere;
  }
  summary {
    cursor: pointer;
  }
</style>

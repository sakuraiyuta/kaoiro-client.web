<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import { isRecord } from "../protocol/parse";
  import { useApp } from "./context";
  import { nameOf } from "./desks";
  import Dialog from "./Dialog.svelte";

  type Row = {
    id: string;
    participants: string[];
    status: "open" | "closed";
    started: string;
    turns: number;
    peerClosed: boolean;
  };

  type Target = {
    id: string;
    names: string;
    generation: number;
    state: "ready" | "sending" | "refused" | "unconfirmed";
    reason?: string;
  };

  const nonempty = (value: unknown): value is string =>
    typeof value === "string" && value.length > 0;

  function rowOf(value: unknown): Row | null {
    if (!isRecord(value)) return null;
    const { conversation_id: id, participants, status, started_at: started, turns } = value;
    if (
      !nonempty(id) ||
      !Array.isArray(participants) ||
      participants.length === 0 ||
      !participants.every(nonempty) ||
      (status !== "open" && status !== "closed") ||
      typeof started !== "string" ||
      typeof turns !== "number" ||
      !Number.isFinite(turns)
    )
      return null;
    return {
      id,
      participants,
      status,
      started,
      turns,
      peerClosed: value.close_reason === "peer_closed",
    };
  }

  let { onclose }: { onclose: () => void } = $props();

  const app = useApp();
  const t = $derived(i18n.t.agentConversations);
  const generation = $derived(app.link.phase === "live" ? app.generation : null);
  const lobby = $derived(app.link.lobby);
  let list = $state.raw<{ rows: Row[]; partial: boolean } | "error" | null>(null);
  let showClosed = $state(false);
  let target = $state.raw<Target | null>(null);
  let newest = 0;
  let ended = false;

  const names = (row: Row) =>
    row.participants.map((id) => (lobby === null ? id : nameOf(lobby, id))).join(" · ");
  const rows = $derived(list === null || list === "error" ? [] : list.rows);
  const open = $derived(rows.filter(({ status }) => status === "open"));
  const hidden = $derived(showClosed ? 0 : rows.length - open.length);
  const sending = $derived(target?.state === "sending");
  const canSend = $derived(
    target !== null &&
      target.generation === generation &&
      (target.state === "ready" || target.state === "refused"),
  );
  const dismiss = () => {
    target = null;
  };

  $effect(() => {
    const current = generation;
    untrack(() => {
      newest++;
      list = null;
      if (target?.state === "ready" && target.generation !== current) dismiss();
      if (current !== null) void refresh();
    });
  });

  onDestroy(() => {
    ended = true;
  });

  async function refresh(): Promise<void> {
    const channel = app.channel();
    if (!app.operator || channel === null) return;
    const read = ++newest;
    const outcome = await channel.request("list_conversations", {});
    if (ended || !app.operator || read !== newest || !channel.current()) return;
    const values = outcome.kind === "done" ? outcome.reply.conversations : null;
    if (outcome.kind !== "done" || !Array.isArray(values)) {
      list = "error";
      return;
    }
    const byId = new Map<string, Row>();
    for (const value of values) {
      const row = rowOf(value);
      if (row !== null && !byId.has(row.id)) byId.set(row.id, row);
    }
    const rows = [...byId.values()];
    list = {
      rows,
      partial: outcome.reply.conversations_incomplete === true || rows.length < values.length,
    };
  }

  function ask(row: Row): void {
    if (generation === null || !app.operator || target !== null) return;
    target = { id: row.id, names: names(row), generation, state: "ready" };
  }

  async function close(): Promise<void> {
    const channel = app.channel();
    if (!app.operator || channel === null || !canSend || target === null) return;
    const of = target;
    target = { ...of, state: "sending", reason: undefined };
    const outcome = await app.change("close_conversation", { conversation_id: of.id });
    if (ended || !app.operator) return;
    if (outcome.kind === "unconfirmed") {
      target = { ...of, state: "unconfirmed" };
      return;
    }
    if (
      outcome.kind === "refused" &&
      outcome.reason !== "conversation_closed" &&
      outcome.reason !== "unknown_conversation_id"
    ) {
      target = { ...of, state: "refused", reason: outcome.reason };
    } else {
      dismiss();
    }
    if (channel.current()) void refresh();
  }
</script>

<Dialog title={t.title} light {onclose}>
  <label><input type="checkbox" bind:checked={showClosed} />{t.showClosed}</label>
  {#if generation === null}
    <p role="status">{i18n.t.connection.waiting}</p>
  {:else if list === null}
    <p role="status">{t.loading}</p>
  {:else if list === "error"}
    <p role="alert">{t.loadError}</p>
  {:else}
    {#if list.partial}<p role="status">{t.partial}</p>{/if}
    {#if hidden > 0}<p>{t.hidden(hidden)}</p>{/if}
    <ul>
      {#each showClosed ? rows : open as row (row.id)}
        <li>
          <p><strong>{names(row)}</strong></p>
          <p class="sub">
            {row.id.slice(0, 8)} · {t.turns(row.turns)} · {t[row.status]}
            {#if Number.isFinite(Date.parse(row.started))}
              · <span class="started">{t.started(i18n.moment(row.started))}</span>
            {/if}
          </p>
          {#if row.status === "open"}
            <button class="btn careful" onclick={() => ask(row)}>{t.closeConversation}</button>
          {:else if row.peerClosed}
            <p class="sub">{t.peerClosed}</p>
          {/if}
        </li>
      {:else}
        {#if !list.partial}<li>{showClosed ? t.none : t.noOpen}</li>{/if}
      {/each}
    </ul>
  {/if}
  <div class="actions">
    <button class="btn" disabled={generation === null} onclick={refresh}>{t.refresh}</button>
    <button class="btn" onclick={onclose}>{i18n.t.deskReset.close}</button>
  </div>
</Dialog>

{#if target !== null}
  <Dialog title={t.closeConversation} busy={sending} band="careful" onclose={dismiss}>
    <p><strong>{target.names}</strong></p>
    <p>{target.id}</p>
    {#if target.state === "unconfirmed"}
      <p role="alert">{t.unconfirmed}</p>
    {:else}
      <p>{t.notify}</p>
      {#if sending}<p role="status">{t.closing}</p>{/if}
      {#if target.reason !== undefined}
        <p role="alert">{t.refused(i18n.reason(target.reason))}</p>
      {/if}
    {/if}
    {#if target.state === "refused" && !canSend}
      <p role="alert">{t.chooseAgain}</p>
    {/if}
    <div class="actions">
      <button class="btn" disabled={sending} onclick={dismiss}>
        {target.state === "unconfirmed" ? i18n.t.deskReset.close : i18n.t.matters.cancel}
      </button>
      {#if target.state !== "unconfirmed"}
        <button class="btn main careful" disabled={!canSend} onclick={close}>
          {t.closeConversation}
        </button>
      {/if}
    </div>
  </Dialog>
{/if}

<style>
  label,
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  label {
    min-height: 40px;
  }
  input {
    width: 20px;
    height: 20px;
  }
  ul {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: grid;
    justify-items: start;
    gap: 4px;
    min-width: 0;
    padding-top: 8px;
    border-top: 1px solid var(--line);
  }
  li,
  p {
    overflow-wrap: anywhere;
  }
  .started {
    display: inline-block;
  }
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  .actions {
    justify-content: flex-end;
  }
</style>

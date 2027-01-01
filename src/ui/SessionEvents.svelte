<script lang="ts">
  import { untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import { isRecord } from "../protocol/parse";
  import type { ResetRun } from "../protocol/types";
  import { useApp } from "./context";
  import { listedName } from "./desks";
  import Dialog from "./Dialog.svelte";
  import Explanation from "./Explanation.svelte";

  let { agentId, onclose }: { agentId?: string; onclose: () => void } = $props();
  const app = useApp();
  const t = $derived(i18n.t.sessionEvents);
  const live = $derived(app.operator && app.link.phase === "live");
  const lobby = $derived(app.link.lobby);
  const id = $props.id();
  let field = $state("");
  let query = $state.raw({ target: untrack(() => agentId ?? "") });
  let result = $state.raw<{ rows: unknown[]; partial: boolean } | null>();

  // Only a start or completion adds a new, non-failed run to this agent's list.
  let seen: readonly ResetRun[] = [];
  const reset = $derived.by(() => {
    const runs = lobby?.resetRuns.get(query.target);
    if (runs?.some((run) => run.end?.failure == null && !seen.includes(run))) seen = runs;
    return seen;
  });
  $effect(() => {
    const payload = { agent_id: query.target };
    void reset;
    void app.generation;
    result = undefined;
    const channel = untrack(() => app.channel());
    if (!payload.agent_id || !live || !channel) return;
    let current = true;
    void untrack(() => channel.request("list_session_events", payload)).then((outcome) => {
      if (!current || !channel.current() || !live) return;
      const { events, events_incomplete: partial = false } =
        outcome.kind === "done" ? outcome.reply : {};
      result =
        Array.isArray(events) && typeof partial === "boolean" ? { rows: events, partial } : null;
    });
    return () => {
      current = false;
    };
  });

  const text = (value: unknown): value is string => typeof value === "string" && value !== "";
  const named = (key: string, name?: string | null) =>
    name && name !== key ? `${name} (${key})` : key;
  const agent = (key: string) => named(key, lobby && listedName(lobby, key));

  function detail(kind: string, value: unknown): string | null {
    if (value == null || (kind !== "disconnected" && kind !== "session_reset_started")) return "";
    if (!isRecord(value)) return null;
    const { origin, reason, requested_by: by, work_id: work, work_title: title } = value;
    if (kind === "disconnected") {
      const valid =
        ((origin === "operator" || origin === "runner") && reason === "stop") ||
        (origin === "agent_self" &&
          (reason === "stop" || reason === "quota_exhausted" || reason === "crash")) ||
        (origin === "unplanned" && reason === "socket_lost");
      return valid ? `${t.origin[origin]} / ${t.reason[reason]}` : null;
    }
    if (origin === "operator" || origin === "agent_self") return t.origin[origin];
    if (
      origin !== "director" ||
      !isRecord(by) ||
      by.kind !== "agent" ||
      !text(by.id) ||
      !text(work) ||
      (title != null && !text(title))
    )
      return null;
    return `${t.origin.director} / ${t.requested(agent(by.id), named(work, title))}`;
  }

  function describe(row: unknown): string {
    const { kind, at, trigger, details } = isRecord(row) ? row : {};
    const extra = text(kind) ? detail(kind, details) : null;
    if (
      !text(kind) ||
      !Object.hasOwn(t.kinds, kind) ||
      !text(at) ||
      Number.isNaN(Date.parse(at)) ||
      extra === null ||
      (trigger != null && !text(trigger))
    ) {
      return [t.unreadable, kind, at].filter(text).join(" · ");
    }
    const cause =
      kind === "compact_boundary" && trigger
        ? Object.hasOwn(t.triggers, trigger)
          ? t.triggers[trigger]
          : trigger
        : "";
    return [new Date(at).toLocaleString(i18n.locale), t.kinds[kind], cause, extra]
      .filter(Boolean)
      .join(" · ");
  }
</script>

<Dialog title={t.title} wide focusTitle closeAtHeading light {onclose}>
  {#if agentId === undefined}
    <form
      onsubmit={(event) => {
        event.preventDefault();
        if (live && field.trim()) query = { target: field.trim() };
      }}
    >
      <div>
        <label for={id}>{t.id}</label>
        <Explanation keys={["sessionEvents.note"]} subject="events" control />
      </div>
      <input {id} bind:value={field} />
      <button class="btn" disabled={!live || !field.trim()}>{t.show}</button>
    </form>
  {/if}
  {#if query.target}
    <strong>{agent(query.target)}</strong>
    <button class="btn" disabled={!live} onclick={() => (query = { ...query })}>
      {i18n.t.agentConversations.refresh}
    </button>
  {/if}
  <p role="status">
    {#if !live}{i18n.t.connection.waiting}
    {:else if query.target}
      {#if result === undefined}{i18n.t.clients.loading}
      {:else if result === null}{t.failed}
      {:else if result.partial}{t.partial}
      {:else if !result.rows.length}{t.empty}{/if}
    {/if}
  </p>
  {#if live && result?.rows.length}
    <ul>
      {#each result.rows as row}
        <li>{describe(row)}</li>
      {/each}
    </ul>
  {/if}
</Dialog>

<style>
  form {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  form div {
    padding-right: 42px;
  }
  input {
    min-width: 0;
    min-height: 40px;
    padding: 6px;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
    background: var(--paper);
  }
  strong,
  li {
    overflow-wrap: anywhere;
  }
  li {
    padding-block: 10px;
    border-top: 1px solid var(--line);
  }
  @media (max-width: 640px) {
    form {
      display: grid;
    }
  }
</style>

<script lang="ts">
  import { untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { Channel } from "../protocol/connection";
  import {
    chosenSession,
    sameSessionScope,
    sessionOwners,
    validSession,
    type SessionChoice,
    type SessionList,
    type SessionScope,
  } from "../protocol/sessions";
  import { useApp } from "./context";

  let {
    scope,
    agentId,
    selected = $bindable(null),
    disabled = false,
  }: {
    scope: SessionScope;
    agentId?: string;
    selected: SessionChoice | null;
    disabled?: boolean;
  } = $props();

  const app = useApp();
  const t = $derived(i18n.t.past);
  const id = $props.id();
  const live = $derived(app.operator && app.link.phase === "live");
  const host = $derived(scope.host);
  const directory = $derived(scope.directory);
  const engine = $derived(scope.engine);
  const picked = $derived(chosenSession(selected, scope, app.generation));
  const owners = $derived(sessionOwners(app.link.lobby, scope.host));
  let refreshed = $state(0);
  let read = $state.raw<{
    channel: Channel;
    before: SessionList | null;
    generation: number;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  let list = $state.raw<(SessionList & { generation: number }) | null>(null);
  let failed = $state(false);

  $effect(() => {
    if (picked !== null && owners.has(picked)) selected = null;
  });

  $effect(() => {
    const wanted = { host, directory, engine };
    const agent = agentId;
    const generation = app.generation;
    void refreshed;
    selected = null;
    list = null;
    failed = !live;
    if (!live) return;
    const channel = untrack(() => app.channel());
    if (!channel) return;
    function fail(): void {
      if (read !== pending || !channel?.current()) return;
      clearTimeout(pending.timer);
      read = null;
      failed = true;
    }
    const before = untrack(() => app.link.lobby?.sessionList ?? null);
    const pending = { channel, before, generation, timer: setTimeout(fail, 45_000) };
    read = pending;
    void channel
      .request("enumerate_sessions", {
        host_id: wanted.host,
        ...(wanted.engine === undefined ? {} : { engine: wanted.engine }),
        ...(agent === undefined ? { cwd: wanted.directory } : { agent_id: agent }),
      })
      .then((outcome) => {
        if (outcome.kind !== "done") fail();
      });
    return () => {
      clearTimeout(pending.timer);
      if (read === pending) read = null;
    };
  });

  $effect(() => {
    const report = app.link.lobby?.sessionList;
    const pending = read;
    if (
      !app.operator ||
      !pending?.channel.current() ||
      !report ||
      report === pending.before ||
      !sameSessionScope(report, scope)
    )
      return;
    clearTimeout(pending.timer);
    read = null;
    failed = report.rows === null;
    list = failed ? null : { ...report, generation: pending.generation };
  });
</script>

<fieldset>
  <legend>{t.list}</legend>
  <button type="button" class="btn" onclick={() => refreshed++} {disabled}>{t.refresh}</button>
  <p role="status">
    {#if read !== null}{t.reading}
    {:else if failed}{t.failure}
    {:else if list !== null}
      {#if list.truncated}{t.partial}
      {:else if list.rows?.length === 0}{t.empty}
      {:else}{t.received(i18n.time(list.at))}{/if}
    {/if}
  </p>
  {#if list && engine === undefined}<p>{t.engine(list.engine)}</p>{/if}
  {#if list?.rows?.length === 0 && !list.truncated}
    <p>{t.received(i18n.time(list.at))}</p>
  {/if}
  {#if list?.rows?.length}
    {#if list.truncated}<p>{t.received(i18n.time(list.at))}</p>{/if}
    <p>{t.sensitive}</p>
    <ul role="list">
      {#each list.rows as row}
        {const owner = $derived(owners.get(row.id))}
        <li>
          <label>
            <input
              type="radio"
              name={id}
              value={row.id}
              checked={picked === row.id}
              disabled={disabled || owner !== undefined || !validSession(row.id)}
              onchange={() => {
                if (list && sameSessionScope(list, scope))
                  selected = {
                    host,
                    directory,
                    engine: list.engine,
                    generation: list.generation,
                    id: row.id,
                  };
              }}
            />
            <span>
              {#if owner !== undefined}<strong>{t.occupied(owner)}</strong>{/if}
              {row.summary || row.id}
              {#if row.modified !== null}<small>{i18n.dayTime(row.modified)}</small>{/if}
            </span>
          </label>
          {#if row.summary && picked === row.id}
            <details><summary>{t.id}</summary><code>{row.id}</code></details>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</fieldset>

<style>
  fieldset {
    min-width: 0;
    margin: 0;
    padding: 8px;
    border: 1px solid var(--line);
  }
  legend {
    font-weight: 700;
  }
  p,
  small,
  details {
    font-size: var(--fs-small);
  }
  ul {
    max-height: min(45vh, 19em);
    overflow: auto;
    padding: 0;
    margin: 6px 0 0;
    list-style: none;
  }
  li {
    padding: 6px 2px;
    border-bottom: 1px solid var(--line);
    overflow-wrap: anywhere;
  }
  label {
    display: flex;
    align-items: start;
    gap: 8px;
  }
  strong,
  small {
    display: block;
  }
  details {
    margin-inline-start: 24px;
  }
</style>

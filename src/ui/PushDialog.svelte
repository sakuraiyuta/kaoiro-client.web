<script lang="ts">
  import { untrack } from "svelte";
  import type { App } from "../app.svelte";
  import type { CookieApp } from "../cookie-app.svelte";
  import { pushBody, type PushSettings } from "../auth/push";
  import { i18n } from "../i18n/index.svelte";
  import { now } from "./clock.svelte";
  import { byName, listedName } from "./desks";
  import Dialog from "./Dialog.svelte";

  let { app, onclose }: { app: App | CookieApp; onclose: () => void } = $props();
  const push = $derived(app.push);
  const t = $derived(i18n.t.push);
  const n = $derived(i18n.t.notices);
  const lobby = $derived(app.link.lobby);
  const saved = $derived(push.state?.choices);
  const on = $derived(!!saved || push.starting);
  let first = $state.raw<PushSettings>();
  let pending = $state.raw<PushSettings>();
  const selection = $derived((push.busy && pending) || saved || first);
  const turns = $derived(selection?.turn_ends ?? true);
  const excluded = $derived(selection?.excluded ?? []);
  const agents = $derived.by(() => {
    const all = new Set(lobby?.agents.keys());
    for (const id of lobby?.directory?.keys() ?? []) all.add(id);
    for (const id of lobby?.rooms?.memberships.keys() ?? [])
      if (!lobby?.deleted.has(id)) all.add(id);
    for (const id of excluded) all.add(id);
    return [...all]
      .map((agentId) => {
        const name = lobby && listedName(lobby, agentId);
        return { agentId, name, displayName: name ?? agentId };
      })
      .sort(byName);
  });

  const reason = $derived.by(() => {
    if (push.warning) return t.warning;
    if (app.link.phase !== "live") return t.offline;
    if (app.session.kind !== "logged_in" || !app.session.kept) return t.keep;
    if (app.session.expiresAt <= now() || !push.eligible || !("indexedDB" in window))
      return t.storage;
    if (app.notifier.insecure) return n.insecure.push;
    const state = app.notifier.state;
    if (state === "unavailable" || !("PushManager" in window))
      return n.states[app.notifier.unavailable];
    if (state === "blocked") return n.states.blocked;
  });
  let preparing = $state(false);
  let checkFailed = $state(false);
  async function prepare() {
    preparing = true;
    checkFailed = false;
    if ("confirmPush" in app) {
      push.ready = false;
      if (!(await app.confirmPush())) {
        checkFailed = true;
        preparing = false;
        return;
      }
    }
    await push.prepare();
    preparing = false;
  }
  // Also when the connection or the permission comes back while the dialog is open.
  $effect(() => {
    if (!reason) untrack(() => void prepare());
  });
  const ready = $derived(
    !reason && !preparing && push.ready && !!push.state && push.failure !== "unavailable",
  );
  const editable = $derived(ready && (!push.busy || !!pending));
  const expiry = $derived(push.state?.matches && push.state.expiresAt);
  const until = $derived(expiry && expiry > now() ? expiry : null);
  let rejected = $state<"too_large" | "invalid">();
  const error = $derived.by(() => {
    const f = rejected ?? (checkFailed ? "prepare" : push.failure);
    if (!f || (saved && f === "again")) return "";
    if (f === "prepare" || f === "failed") return n.states.failed;
    if (f === "too_large" || f === "again" || f === "limit") return t[f];
    if (f === "unavailable") return until ? t.cannotUpdate : t.unavailable;
    if (f === "uncertain") return t.uncertain;
    return t.refused;
  });

  // Queued edits return immediately. Keep their selection until the queue drains.
  $effect(() => {
    if (!push.busy) pending = undefined;
  });
  function choices(turn_ends = turns, ids = excluded) {
    return { language: i18n.locale, turn_ends, excluded: ids };
  }
  function edit(box: HTMLInputElement, id?: string) {
    const ids = new Set(excluded);
    if (id) {
      if (box.checked) ids.delete(id);
      else ids.add(id);
    }
    const value = choices(id ? turns : box.checked, [...ids]);
    const body = pushBody("", value);
    if (typeof body !== "string") {
      box.checked = !box.checked;
      rejected = body.kind;
      return;
    }
    rejected = undefined;
    if (saved) {
      pending = value;
      void push.update(value);
    } else {
      first = value;
      if (push.failure === "too_large") push.failure = undefined;
    }
  }
  function press() {
    rejected = undefined;
    if (on || push.busy) {
      first = undefined;
      void push.stop("off");
    } else if (ready) void push.on(choices());
  }
</script>

<Dialog title={t.title} light focusTitle {onclose}>
  <p>{t.private}</p>
  <p>{t.expiry}</p>
  <p>{t.twice}</p>
  {#if push.dashboardWarning}<p role="status">{t.dashboardWarning}</p>{/if}
  <button
    class="btn"
    role="switch"
    aria-label={t.title}
    aria-checked={on}
    disabled={!on && (!ready || push.busy)}
    onclick={press}
  >
    {n.label}<span aria-hidden="true">: {on ? n.on : n.off}</span>
  </button>
  <div role="status">
    {#if reason}{reason}
    {:else if preparing || push.starting}{n.states.preparing}
    {:else}
      {#if error}<p>{error}</p>{/if}
      {#if until}{t.until(i18n.dayTime(until))}
      {:else if saved && ready}{t.paused}{/if}
      {#if !push.busy && (!ready || (saved && !until))}
        <button class="btn" onclick={() => (ready ? push.on(choices()) : prepare())}>
          {t.retry}
        </button>
      {/if}
    {/if}
  </div>
  <label>
    <input
      type="checkbox"
      checked={turns}
      disabled={!editable}
      onchange={(e) => edit(e.currentTarget)}
    />
    {t.turns}
  </label>
  <p>{t.always}</p>
  {#if agents.length}<strong>{t.agents}</strong>{/if}
  {#each agents as { agentId: id, name } (id)}
    <label>
      <input
        type="checkbox"
        checked={!excluded.includes(id)}
        disabled={!editable || !turns}
        onchange={(e) => edit(e.currentTarget, id)}
      />
      <span>
        {#if name}{name}<br />{/if}{id}
      </span>
    </label>
  {/each}
  <button class="btn" onclick={onclose}>{i18n.t.agent.close}</button>
</Dialog>

<style>
  input {
    flex: none;
    width: 20px;
    height: 20px;
  }
  label {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    overflow-wrap: anywhere;
  }
</style>

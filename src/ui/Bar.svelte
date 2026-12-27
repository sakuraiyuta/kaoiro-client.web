<script lang="ts">
  import type { App } from "../app.svelte";
  import { EXPIRY_WARNING_MS } from "../auth/session";
  import { i18n, type Locale } from "../i18n/index.svelte";
  import { placeLink } from "./router.svelte";
  import { isStopped, waitingOf } from "./waiting";

  let { app }: { app: App } = $props();

  const t = $derived(i18n.t);
  let now = $state(Date.now());
  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 60_000);
    return () => clearInterval(timer);
  });
  const waiting = $derived(
    app.link.lobby !== null && app.operator
      ? waitingOf(app.link.lobby, app.workspace?.seenErrors ?? new Set())
      : [],
  );
  const stopped = $derived(waiting.filter(isStopped).length);
  const expiring = $derived(
    app.session.kind === "logged_in" && app.session.expiresAt - now < EXPIRY_WARNING_MS,
  );
</script>

<header>
  <h1>{t.appName}</h1>
  <div class="status" role="status">
    {#if app.link.phase === "connecting"}
      <span>{t.connection.connecting}</span>
    {:else if app.link.phase === "waiting"}
      <span>{t.connection.waiting}</span>
    {/if}
    {#if app.link.staleSince !== null}
      <span>{t.connection.stale(i18n.time(app.link.staleSince))}</span>
    {/if}
    {#if expiring}<span>{t.connection.expiring}</span>{/if}
  </div>
  {#if waiting.length > 0}
    <a class={["btn", { stopped: stopped > 0 }]} href={placeLink({})}>
      {t.waiting.count(stopped, waiting.length)}
    </a>
  {/if}
  {#if app.link.phase === "waiting"}
    <button class="btn" onclick={() => app.retry()}>{t.connection.retry}</button>
  {/if}
  <label>
    <span class="hidden">{t.language}</span>
    <select
      value={i18n.locale}
      onchange={(event) => (i18n.locale = event.currentTarget.value as Locale)}
    >
      <option value="en">English</option>
      <option value="ja">日本語</option>
    </select>
  </label>
  {#if app.session.kind === "logged_in"}
    <span class="user">{app.session.user}</span>
    <button class="btn" onclick={() => app.logOut()}>
      {app.session.kept ? t.account.logOutBrowser : t.account.logOut}
    </button>
  {/if}
</header>

<style>
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 16px;
    padding: 8px 24px;
    background: var(--mat-edge);
  }
  h1 {
    font-size: 18px;
  }
  .status {
    display: flex;
    flex: 1 1 200px;
    flex-wrap: wrap;
    gap: 0 14px;
  }
  a.btn {
    text-decoration: none;
  }
  a.stopped {
    border-color: var(--red);
    color: var(--red);
    font-weight: 700;
  }
  select {
    min-height: 40px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
  }
  .user {
    color: var(--mat-sub);
    overflow-wrap: anywhere;
  }
  .hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>

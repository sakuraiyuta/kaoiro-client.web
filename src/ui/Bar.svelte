<script lang="ts">
  import type { App } from "../app.svelte";
  import { EXPIRY_WARNING_MS } from "../auth/session";
  import { i18n, type Locale } from "../i18n/index.svelte";
  import { placeLink } from "./router.svelte";
  import { narrow } from "./screen";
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
  const notices = $derived(app.notifier.state);
  const expiring = $derived(
    app.session.kind === "logged_in" && app.session.expiresAt - now < EXPIRY_WARNING_MS,
  );

  let open = $state(false);
  let toggle = $state<HTMLButtonElement>();
  const id = $props.id();

  /** Closes the menu when the person turns to something else. */
  function leaving(event: Event): void {
    const inside = (event.target as Element).closest?.(`#${CSS.escape(id)}`) != null;
    if (!inside && event.target !== toggle) open = false;
  }

  function onkeydown(event: KeyboardEvent): void {
    if (event.key !== "Escape" || !open || isOpenList(event.target)) return;
    open = false;
    toggle?.focus();
  }

  /** Whether this key closes the list of a select. Not every browser can tell. */
  function isOpenList(target: EventTarget | null): boolean {
    try {
      return (target as Element).matches("select:open");
    } catch {
      return false;
    }
  }
</script>

<svelte:document
  onpointerdown={open ? leaving : undefined}
  onfocusin={open ? leaving : undefined}
/>

<svelte:head>
  <title>{waiting.length > 0 ? `(${waiting.length}) ${t.appName}` : t.appName}</title>
</svelte:head>

{#snippet account()}
  {#if app.session.kind === "logged_in" && app.operator}
    <div class="notices">
      <button
        class="btn"
        role="switch"
        aria-checked={notices === "on"}
        aria-describedby="{id}-notices"
        disabled={notices === "unavailable"}
        onclick={() => app.notifier.press()}
      >
        {t.notices.label}<span aria-hidden="true">
          : {notices === "on" ? t.notices.on : t.notices.off}
        </span>
      </button>
      <span id="{id}-notices" role="status">
        {notices === "on" || notices === "off" ? "" : t.notices.states[notices]}
      </span>
    </div>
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
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions (Escape closes the menu inside) -->
<header {onkeydown}>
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
  {#if app.link.phase === "waiting"}
    <button class="btn retry" onclick={() => app.retry()}>{t.connection.retry}</button>
  {/if}
  {#if waiting.length > 0}
    <a class={["btn", "waits", { stopped: stopped > 0 }]} href={placeLink({})}>
      {narrow.current
        ? t.waiting.short(stopped, waiting.length)
        : t.waiting.count(stopped, waiting.length)}
    </a>
  {/if}
  {#if narrow.current}
    <button
      class="btn toggle"
      aria-expanded={open}
      aria-controls={id}
      bind:this={toggle}
      onclick={() => (open = !open)}
    >
      {t.menu}
    </button>
    <div class="menu" {id} hidden={!open}>{@render account()}</div>
  {:else}
    {@render account()}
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
  .notices {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 8px;
    align-items: center;
    font-size: 13px;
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
  @media (max-width: 640px) {
    header {
      gap: 0 10px;
      padding: 8px 14px;
    }
    h1 {
      margin-right: auto;
    }
    /* A second row, only while it has something to say. */
    .status {
      flex: 1 1 60%;
      order: 1;
      font-size: 13px;
    }
    .status:empty {
      display: none;
    }
    .retry {
      order: 1;
    }
    .toggle {
      flex: none;
    }
    .menu {
      display: flex;
      flex: 1 0 100%;
      flex-wrap: wrap;
      gap: 8px 14px;
      align-items: center;
      padding-top: 8px;
    }
    .menu[hidden] {
      display: none;
    }
  }
</style>

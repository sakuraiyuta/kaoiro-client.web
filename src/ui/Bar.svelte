<script lang="ts">
  import type { App } from "../app.svelte";
  import { EXPIRY_WARNING_MS } from "../auth/session";
  import { i18n, type Locale } from "../i18n/index.svelte";
  import { now } from "./clock.svelte";
  import { isOpenList } from "./focus";
  import PushDialog from "./PushDialog.svelte";
  import { placeLink } from "./router.svelte";
  import { narrow } from "./screen";
  import { isStopped, waitingOf } from "./waiting";

  let { app }: { app: App } = $props();

  const t = $derived(i18n.t);
  const waiting = $derived(
    app.link.lobby !== null && app.operator
      ? waitingOf(app.link.lobby, app.workspace?.seenErrors ?? new Set())
      : [],
  );
  const stopped = $derived(waiting.filter(isStopped).length);
  const notices = $derived(app.notifier.state);
  const expiring = $derived(
    app.session.kind === "logged_in" && app.session.expiresAt - now() < EXPIRY_WARNING_MS,
  );

  let settings = $state(false);
  $effect(() => {
    if (!app.operator || app.session.kind !== "logged_in") settings = false;
  });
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
      <button class="btn" data-control="push" onclick={() => (settings = true)}>
        {t.push.title}
      </button>
    </div>
  {/if}
  <label>
    <span class="hidden">{t.language}</span>
    <select
      value={i18n.locale}
      onchange={(event) => {
        i18n.locale = event.currentTarget.value as Locale;
        void app.push.update();
      }}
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
      <span class="mark" data-level="work">{t.connection.connecting}</span>
    {:else if app.link.phase === "waiting"}
      <span class="mark" data-level="fault">{t.connection.waiting}</span>
    {/if}
    {#if app.link.staleSince !== null}
      <span>{t.connection.stale(i18n.time(app.link.staleSince))}</span>
    {/if}
    {#if expiring}<span class="mark" data-level="attention">{t.connection.expiring}</span>{/if}
  </div>
  {#if app.link.phase === "waiting"}
    <button class="btn retry" onclick={() => app.retry()}>{t.connection.retry}</button>
  {/if}
  {#if waiting.length > 0}
    <a class="btn waits" href={placeLink({})}>
      {#if stopped > 0}
        <span class="mark" data-level="stopped">
          {narrow.current ? t.waiting.stoppedShort(stopped) : t.waiting.stoppedCount(stopped)}
        </span>
      {/if}
      <strong>
        {narrow.current ? t.waiting.short(waiting.length) : t.waiting.count(waiting.length)}
      </strong>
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
    <div class="menu" data-fold {id} hidden={!open}>{@render account()}</div>
  {:else}
    {@render account()}
  {/if}
  {#if app.push.warning}
    <span class="mark" role="alert" data-level="fault">{t.push.warning}</span>
  {:else if app.push.failure && app.push.state?.choices && app.operator}
    <button class="btn" data-control="push" onclick={() => (settings = true)}>
      {t.push.check}
    </button>
  {/if}
</header>

{#if settings && app.operator && app.session.kind === "logged_in"}
  <PushDialog onclose={() => (settings = false)} />
{/if}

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
    font-size: var(--fs-text);
  }
  .status {
    display: flex;
    flex: 1 1 200px;
    flex-wrap: wrap;
    gap: 0 14px;
  }
  .status:not(:has(> span)) {
    flex-basis: 0;
  }
  a.btn {
    text-decoration: none;
  }
  a.waits {
    display: inline-flex;
    gap: 8px;
    align-items: center;
  }
  select {
    min-height: 40px;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
  }
  .notices {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 8px;
    align-items: center;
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
    /* One row: what waits needs less room around its words. */
    a.waits {
      gap: 5px;
      padding-inline: 6px;
    }
    a.waits .mark {
      padding-inline: 4px;
    }
    /* A second row, only while it has something to say. */
    .status {
      flex: 1 1 60%;
      order: 1;
    }
    /* Keep the live region available for the next connection message. */
    .status:not(:has(> span)) {
      position: absolute;
    }
    .retry {
      order: 1;
    }
    .toggle {
      margin-left: auto;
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

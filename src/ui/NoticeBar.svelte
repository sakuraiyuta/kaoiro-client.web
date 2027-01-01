<script lang="ts">
  import type { Snippet } from "svelte";
  import type { App } from "../app.svelte";
  import type { CookieApp } from "../cookie-app.svelte";
  import { i18n, type Locale } from "../i18n/index.svelte";
  import Bar from "./Bar.svelte";
  import PushDialog from "./PushDialog.svelte";
  import NoticeItems from "./NoticeItems.svelte";

  // Both client variants keep their notification wiring here.
  let {
    app,
    signedIn,
    showConnection = true,
    initialOutage = false,
    extraStatus,
    accountContent,
    menuActions,
  }: {
    app: App | CookieApp;
    signedIn: boolean;
    showConnection?: boolean;
    initialOutage?: boolean;
    extraStatus?: Snippet;
    accountContent: Snippet;
    menuActions: Snippet;
  } = $props();
  const t = $derived(i18n.t);
  const notices = $derived(app.notifier.state);
  let settings = $state(false);
  let items = $state(false);
  $effect(() => {
    if (
      signedIn &&
      app.operator &&
      (app.notifier.insecure || notices === "on") &&
      app.notifier.sound.on
    )
      return app.notifier.sound.prepare();
  });
  $effect(() => {
    if (!app.operator || !signedIn) settings = items = false;
  });
</script>

<Bar {app} {signedIn} {showConnection} {initialOutage} {extraStatus}>
  {#snippet account(id)}
    {#if signedIn && app.operator}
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
          {#if app.notifier.insecure}{t.notices.insecure.menu}
          {:else if notices === "unavailable"}{t.notices.states[app.notifier.unavailable]}
          {:else if notices !== "on" && notices !== "off"}{t.notices.states[notices]}{/if}
        </span>
        <button class="btn" data-control="notice-items" onclick={() => (items = true)}>
          {t.notices.items}
        </button>
        <button class="btn" data-control="push" onclick={() => (settings = true)}>
          {t.push.title}
        </button>
      </div>
    {/if}
    {@render menuActions()}
    <label>
      <span class="unseen">{t.language}</span>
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
    {@render accountContent()}
  {/snippet}
  {#snippet alerts()}
    {#if app.push.warning}
      <span class="mark" role="alert" data-level="fault">{t.push.warning}</span>
    {:else if app.push.failure && app.push.state?.choices && app.operator}
      <button class="btn" data-control="push" onclick={() => (settings = true)}>
        {t.push.check}
      </button>
    {/if}
  {/snippet}
</Bar>

{#if items && app.operator && signedIn}
  <NoticeItems notifier={app.notifier} onclose={() => (items = false)} />
{/if}
{#if settings && app.operator && signedIn}
  <PushDialog {app} onclose={() => (settings = false)} />
{/if}

<style>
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
</style>

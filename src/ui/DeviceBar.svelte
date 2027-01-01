<script lang="ts">
  import type { App } from "../app.svelte";
  import { EXPIRY_WARNING_MS } from "../auth/session";
  import { i18n, type Locale } from "../i18n/index.svelte";
  import Bar from "./Bar.svelte";
  import { now } from "./clock.svelte";
  import PushDialog from "./PushDialog.svelte";
  import SoundSwitch from "./SoundSwitch.svelte";

  let { app }: { app: App } = $props();
  const t = $derived(i18n.t);
  const notices = $derived(app.notifier.state);
  const expiring = $derived(
    app.session.kind === "logged_in" && app.session.expiresAt - now() < EXPIRY_WARNING_MS,
  );
  let settings = $state(false);
  $effect(() => {
    if (!app.operator || app.session.kind !== "logged_in") settings = false;
  });
</script>

<Bar {app} foldAccount>
  {#snippet account(id)}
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
        {#if notices === "on"}<SoundSwitch sound={app.notifier.sound} />{/if}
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

  {#snippet extraStatus()}
    {#if expiring}<span class="mark" data-level="attention">{t.connection.expiring}</span>{/if}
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

{#if settings && app.operator && app.session.kind === "logged_in"}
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

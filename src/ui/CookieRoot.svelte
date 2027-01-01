<script lang="ts">
  import type { CookieApp } from "../cookie-app.svelte";
  import { VERSION } from "../config";
  import { i18n, type Locale } from "../i18n/index.svelte";
  import Bar from "./Bar.svelte";
  import CookieAccount from "./CookieAccount.svelte";
  import CookieLogin from "./CookieLogin.svelte";
  import Dialog from "./Dialog.svelte";
  import PushDialog from "./PushDialog.svelte";
  import WorkspaceRoot from "./WorkspaceRoot.svelte";

  let { app }: { app: CookieApp } = $props();
  let confirmLogout = $state(false);
  let pushSettings = $state(false);
  const t = $derived(i18n.t);
  const notices = $derived(app.notifier.state);

  $effect(() => {
    if (!app.signedIn) confirmLogout = false;
    if (!app.signedIn || !app.operator) pushSettings = false;
  });
</script>

<WorkspaceRoot {app} signedIn={app.signedIn}>
  {#snippet header()}
    <Bar
      {app}
      foldAccount
      alwaysFold={app.signedIn}
      showConnection={app.signedIn}
      initialOutage={app.initialOutage}
    >
      {#snippet account(id)}
        {#if app.signedIn && app.operator}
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
          <button class="btn" onclick={() => (pushSettings = true)}>{t.push.title}</button>
        {/if}
        <label>
          <span class="unseen">{i18n.t.language}</span>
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
        {#if app.signedIn}
          <CookieAccount
            clientVersion={VERSION}
            serverVersion={app.serverVersion}
            onLogout={() => (confirmLogout = true)}
          />
        {/if}
      {/snippet}
      {#snippet alerts()}
        {#if !app.push.warning && app.push.failure && app.push.state?.choices && app.operator}
          <button class="btn" data-control="push" onclick={() => (pushSettings = true)}>
            {t.push.check}
          </button>
        {/if}
      {/snippet}
    </Bar>
  {/snippet}
  {#snippet login()}
    <CookieLogin
      view={app.login}
      onToken={(token) => void app.logIn(token)}
      onProvider={(provider) => app.provider(provider)}
      onRetry={() => app.retry()}
      onRetryLogout={() => void app.logOut()}
    />
  {/snippet}
</WorkspaceRoot>

{#if app.push.warning}
  <p role="alert">{t.push.warning}</p>
{/if}

{#if pushSettings}
  <PushDialog {app} onclose={() => (pushSettings = false)} />
{/if}

{#if confirmLogout && app.signedIn}
  <Dialog title={t.account.logOut} compact onclose={() => (confirmLogout = false)}>
    <p>{t.cookieLogin.logoutConfirmation}</p>
    <div class="actions">
      <button class="btn" type="button" onclick={() => (confirmLogout = false)}>
        {t.login.cancel}
      </button>
      <button class="btn" type="button" onclick={() => void app.logOut()}>
        {t.account.logOut}
      </button>
    </div>
  </Dialog>
{/if}

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 10px;
  }
  select {
    min-height: 40px;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
  }
</style>

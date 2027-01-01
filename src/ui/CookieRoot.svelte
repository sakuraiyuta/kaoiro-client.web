<script lang="ts">
  import type { CookieApp } from "../cookie-app.svelte";
  import { VERSION } from "../config";
  import { i18n } from "../i18n/index.svelte";
  import SetupHint from "./SetupHint.svelte";
  import NoticeBar from "./NoticeBar.svelte";
  import CookieAccount from "./CookieAccount.svelte";
  import CookieLogin from "./CookieLogin.svelte";
  import Dialog from "./Dialog.svelte";
  import WorkspaceRoot from "./WorkspaceRoot.svelte";

  let { app }: { app: CookieApp } = $props();
  let confirmLogout = $state(false);
  const t = $derived(i18n.t);

  $effect(() => {
    if (!app.signedIn) confirmLogout = false;
  });
</script>

<WorkspaceRoot {app} signedIn={app.signedIn}>
  {#snippet hint()}
    <SetupHint {app} />
  {/snippet}
  {#snippet header(menuActions)}
    <NoticeBar
      {app}
      {menuActions}
      signedIn={app.signedIn}
      showConnection={app.signedIn}
      initialOutage={app.initialOutage}
    >
      {#snippet accountContent()}
        {#if app.signedIn}
          <CookieAccount
            clientVersion={VERSION}
            serverVersion={app.serverVersion}
            onLogout={() => (confirmLogout = true)}
          />
        {/if}
      {/snippet}
    </NoticeBar>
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
</style>

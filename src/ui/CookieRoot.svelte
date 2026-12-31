<script lang="ts">
  import type { CookieApp } from "../cookie-app.svelte";
  import { VERSION } from "../config";
  import { i18n, type Locale } from "../i18n/index.svelte";
  import Bar from "./Bar.svelte";
  import CookieAccount from "./CookieAccount.svelte";
  import CookieLogin from "./CookieLogin.svelte";
  import WorkspaceRoot from "./WorkspaceRoot.svelte";

  let { app }: { app: CookieApp } = $props();
</script>

<WorkspaceRoot {app} signedIn={app.signedIn}>
  {#snippet header()}
    <Bar {app} showConnection={app.signedIn} initialOutage={app.initialOutage}>
      {#snippet account()}
        <label>
          <span class="unseen">{i18n.t.language}</span>
          <select
            value={i18n.locale}
            onchange={(event) => (i18n.locale = event.currentTarget.value as Locale)}
          >
            <option value="en">English</option>
            <option value="ja">日本語</option>
          </select>
        </label>
        {#if app.signedIn}
          <CookieAccount
            clientVersion={VERSION}
            serverVersion={app.serverVersion}
            onLogout={() => void app.logOut()}
          />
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

<style>
  select {
    min-height: 40px;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
  }
</style>

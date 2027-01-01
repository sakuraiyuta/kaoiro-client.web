<script lang="ts">
  import type { Snippet } from "svelte";
  import type { App } from "../app.svelte";
  import { EXPIRY_WARNING_MS } from "../auth/session";
  import { i18n } from "../i18n/index.svelte";
  import { now } from "./clock.svelte";
  import NoticeBar from "./NoticeBar.svelte";

  let { app, menuActions }: { app: App; menuActions: Snippet } = $props();
  const t = $derived(i18n.t);
  const expiring = $derived(
    app.session.kind === "logged_in" && app.session.expiresAt - now() < EXPIRY_WARNING_MS,
  );
</script>

<NoticeBar {app} {menuActions} signedIn={app.session.kind === "logged_in"}>
  {#snippet accountContent()}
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
</NoticeBar>

<style>
  .user {
    color: var(--mat-sub);
    overflow-wrap: anywhere;
  }
</style>

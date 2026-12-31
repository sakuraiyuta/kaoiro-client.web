<script lang="ts">
  import { i18n } from "../i18n/index.svelte";

  let {
    clientVersion,
    serverVersion,
    onLogout,
  }: {
    clientVersion: string;
    serverVersion?: string;
    onLogout: () => void;
  } = $props();

  const t = $derived(i18n.t);
</script>

<div class="account">
  <strong>{t.cookieLogin.loggedIn}</strong>
  <a class="link" href="/index.html">{t.cookieLogin.dashboard}</a>
  <dl>
    <dt>{t.cookieLogin.clientVersion}</dt>
    <dd>{clientVersion}</dd>
    <dt>{t.cookieLogin.serverVersion}</dt>
    <dd>{serverVersion ?? t.cookieLogin.unknownVersion}</dd>
  </dl>
  <button class="btn" type="button" data-control="cookie-logout" onclick={onLogout}>
    {t.account.logOut}
  </button>
</div>

<style>
  .account {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 14px;
    align-items: center;
  }
  a {
    display: inline-flex;
    align-items: center;
    min-height: 40px;
    color: var(--mat-ink);
  }
  dl {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 2px 10px;
    margin: 0;
    font-size: var(--fs-small);
    overflow-wrap: anywhere;
  }
  dt {
    color: var(--mat-sub);
  }
  dd {
    margin: 0;
  }
</style>

<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import Dialog from "./Dialog.svelte";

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
  let open = $state(false);
  let confirmLogout = $state(false);
  let toggle: HTMLElement;

  function closeMenu(event: KeyboardEvent): void {
    if (event.key !== "Escape" || !open || confirmLogout) return;
    event.preventDefault();
    open = false;
    toggle.focus();
  }

  function logout(): void {
    confirmLogout = false;
    open = false;
    onLogout();
  }
</script>

<svelte:window onkeydown={closeMenu} />

<details bind:open>
  <summary class="btn" bind:this={toggle}>{t.menu}</summary>
  <div class="paper account">
    <p class="state">{t.cookieLogin.loggedIn}</p>
    <a class="link" href="/index.html">{t.cookieLogin.dashboard}</a>
    <dl>
      <dt>{t.cookieLogin.clientVersion}</dt>
      <dd>{clientVersion}</dd>
      <dt>{t.cookieLogin.serverVersion}</dt>
      <dd>{serverVersion ?? t.cookieLogin.unknownVersion}</dd>
    </dl>
    <button class="btn" type="button" onclick={() => (confirmLogout = true)}>
      {t.account.logOut}
    </button>
  </div>
</details>

{#if confirmLogout}
  <Dialog title={t.account.logOut} compact onclose={() => (confirmLogout = false)}>
    <p>{t.cookieLogin.logoutConfirmation}</p>
    <div class="actions">
      <button class="btn" type="button" onclick={() => (confirmLogout = false)}>
        {t.login.cancel}
      </button>
      <button class="btn" type="button" onclick={logout}>{t.account.logOut}</button>
    </div>
  </Dialog>
{/if}

<style>
  details {
    position: relative;
  }
  summary {
    display: inline-flex;
    align-items: center;
    cursor: pointer;
    list-style: none;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  .account {
    position: absolute;
    z-index: 3;
    inset-block-start: calc(100% + 8px);
    inset-inline-end: 0;
    display: grid;
    justify-items: start;
    gap: 10px;
    width: min(320px, calc(100vw - 28px));
    padding: 16px;
  }
  .account a {
    display: inline-flex;
    align-items: center;
    min-height: 40px;
  }
  .state {
    font-weight: 700;
  }
  dl {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 2px 10px;
    width: 100%;
    margin: 0;
    padding: 10px 0;
    border-block: 1px solid var(--line);
    font-size: var(--fs-small);
    overflow-wrap: anywhere;
  }
  dt {
    color: var(--sub);
  }
  dd {
    margin: 0;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 10px;
  }
</style>

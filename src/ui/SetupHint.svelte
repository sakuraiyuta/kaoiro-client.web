<script lang="ts">
  import type { CookieApp } from "../cookie-app.svelte";
  import { i18n } from "../i18n/index.svelte";

  let { app }: { app: CookieApp } = $props();
  let eligible = $state(false);
  const noticeState = $derived(app.notifier.state);
  const t = $derived(i18n.t.setupHint);
  const visible = $derived(
    eligible && app.setupHint.done === false && noticeState !== "on" && noticeState !== "preparing",
  );
  const insecure = $derived(!window.isSecureContext);
  const message = $derived(
    !visible
      ? ""
      : insecure
        ? t.insecure
        : noticeState === "blocked"
          ? t.blocked
          : noticeState === "unavailable"
            ? t.unavailable
            : t.off,
  );

  $effect(() => {
    if (!app.signedIn) eligible = false;
    else if (app.link.phase === "live") eligible = app.operator;
  });
  $effect(() => {
    if (noticeState === "on" && app.setupHint.done === false) app.setupHint.dismiss();
  });
</script>

<div class={{ visible }}>
  <p role="status">{message}</p>
  {#if visible}
    {#if insecure}<a href="/index.html" target="_blank" rel="noopener noreferrer">
        {t.legacy}
      </a>{/if}
    <button class="btn" type="button" onclick={() => app.setupHint.dismiss()}>{t.dismiss}</button>
  {/if}
</div>

<style>
  .visible {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 12px 0;
  }
  a {
    color: inherit;
  }
</style>

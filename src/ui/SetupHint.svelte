<script lang="ts">
  import type { CookieApp } from "../cookie-app.svelte";
  import { i18n } from "../i18n/index.svelte";

  let { app }: { app: CookieApp } = $props();
  let eligible = $state(false);
  const noticeState = $derived(app.notifier.state);
  const t = $derived(i18n.t.setupHint);
  const insecure = $derived(app.notifier.insecure);
  const enabled = $derived(insecure ? app.notifier.sound.on : noticeState === "on");
  const visible = $derived(
    eligible && app.setupHint.done === false && !enabled && noticeState !== "preparing",
  );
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
    if (enabled && app.setupHint.done === false) app.setupHint.dismiss();
  });
</script>

<div class={{ visible }}>
  <p role="status">{message}</p>
  {#if visible}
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
</style>

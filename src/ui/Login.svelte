<script lang="ts">
  import type { App } from "../app.svelte";
  import type { SessionView } from "../auth/session";
  import { i18n } from "../i18n/index.svelte";

  let { app, view }: { app: App; view: SessionView } = $props();

  const t = $derived(i18n.t.login);
  let keep = $state(false);
  let now = $state(Date.now());
  $effect.pre(() => {
    if (view.kind !== "waiting") return;
    now = Date.now();
    const timer = setInterval(() => (now = Date.now()), 5_000);
    return () => clearInterval(timer);
  });
  const minutes = $derived(
    view.kind === "waiting" ? Math.max(1, Math.ceil((view.expiresAt - now) / 60_000)) : 0,
  );
</script>

<section class="paper" aria-labelledby="login-title">
  <h2 id="login-title">{t.title}</h2>
  {#if view.kind === "waiting"}
    <p class="code">{view.userCode}</p>
    <p><strong>{t.compare}</strong></p>
    <p>
      <a class="btn main" href={view.link} target="_blank" rel="noopener noreferrer">{t.open}</a>
    </p>
    <p class="note">{t.left(minutes)}</p>
    <button class="btn" onclick={() => app.cancelLogin()}>{t.cancel}</button>
  {:else if view.kind === "requesting"}
    <p role="status">{t.requesting}</p>
    <button class="btn" onclick={() => app.cancelLogin()}>{t.cancel}</button>
  {:else if view.kind === "logged_out"}
    {#if view.ended}<p role="alert">{t.ended}</p>{/if}
    {#if view.onlyHere}<p role="alert">{t.onlyHere}</p>{/if}
    {#if view.failure !== null}<p role="alert">{t.failures[view.failure]}</p>{/if}
    <p>{t.intro}</p>
    <label>
      <input type="checkbox" bind:checked={keep} />
      <span>{t.keep}<small>{t.keepNote}</small></span>
    </label>
    <button class="btn main" onclick={() => app.logIn(keep)}>{t.start}</button>
  {/if}
</section>

<style>
  section {
    display: grid;
    justify-items: start;
    gap: 14px;
    max-width: 480px;
    margin: 8vh auto 0;
    padding: 28px 32px;
  }
  .code {
    font:
      700 32px/1.4 ui-monospace,
      monospace;
    letter-spacing: 0.06em;
  }
  a.btn {
    display: inline-block;
    text-decoration: none;
  }
  label {
    display: flex;
    gap: 10px;
    align-items: flex-start;
  }
  input {
    width: 19px;
    height: 19px;
    margin-top: 4px;
    accent-color: var(--act);
  }
  small {
    display: block;
    color: var(--sub);
  }
  .note {
    color: var(--sub);
  }
  [role="alert"] {
    color: var(--red);
    font-weight: 700;
  }
</style>

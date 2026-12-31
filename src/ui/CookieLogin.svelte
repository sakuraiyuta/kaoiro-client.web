<script module lang="ts">
  export type CookieProvider = "google" | "github" | "nextcloud";
  export type CookieLoginFailure =
    | "tokenRejected"
    | "tokenFailed"
    | "providerError"
    | "notAllowed"
    | "invalidState"
    | "oauthFailed"
    | "ended";

  export type CookieLoginView =
    | { kind: "checking" }
    | { kind: "unavailable" }
    | { kind: "unconfirmedLogout" }
    | { kind: "trial" }
    | {
        kind: "methods";
        token: boolean;
        providers: readonly CookieProvider[];
        failure?: CookieLoginFailure;
        pending?: boolean;
      };
</script>

<script lang="ts">
  import { i18n } from "../i18n/index.svelte";

  let {
    view,
    onToken,
    onProvider,
    onRetry,
    onRetryLogout,
  }: {
    view: CookieLoginView;
    onToken: (token: string) => void;
    onProvider: (provider: CookieProvider) => void;
    onRetry: () => void;
    onRetryLogout: () => void;
  } = $props();

  const id = $props.id();
  const t = $derived(i18n.t);
  const providers: Record<CookieProvider, string> = {
    google: "Google",
    github: "GitHub",
    nextcloud: "Nextcloud",
  };
  let token = $state("");

  function submit(event: SubmitEvent): void {
    event.preventDefault();
    const value = token.trim();
    if (view.kind !== "methods" || !view.token || view.pending || !value) return;
    token = "";
    onToken(value);
  }
</script>

<section class="paper" aria-labelledby={id}>
  <h2 {id}>{t.login.title}</h2>
  {#if view.kind === "checking"}
    <p role="status">{t.cookieLogin.checking}</p>
  {:else if view.kind === "unavailable"}
    <p class="message fault" role="status">{t.connection.waiting}</p>
    <button class="btn main" type="button" onclick={onRetry}>{t.connection.retry}</button>
  {:else if view.kind === "unconfirmedLogout"}
    <p class="message attention" role="alert">{t.cookieLogin.unconfirmedLogout}</p>
    <button class="btn careful" type="button" onclick={onRetryLogout}>
      {t.cookieLogin.retryLogout}
    </button>
  {:else if view.kind === "trial"}
    <p>{t.cookieLogin.trial}</p>
  {:else}
    {#if view.failure !== undefined}
      <p id="{id}-failure" class="message fault" role="alert">
        {view.failure === "ended" ? t.login.ended : t.cookieLogin.failures[view.failure]}
      </p>
    {/if}
    {#if view.token}
      <form onsubmit={submit}>
        <label for="{id}-token">{t.cookieLogin.token}</label>
        <div class="token-controls">
          <input
            id="{id}-token"
            type="password"
            autocomplete="off"
            bind:value={token}
            disabled={view.pending}
            aria-invalid={view.failure === "tokenRejected" || undefined}
            aria-describedby={view.failure === "tokenRejected" ? `${id}-failure` : undefined}
          />
          <button class="btn main" type="submit" disabled={view.pending || !token.trim()}>
            {view.pending ? t.cookieLogin.pending : t.login.title}
          </button>
        </div>
      </form>
    {/if}
    {#if view.providers.length > 0}
      <div class={["providers", view.token && "separate"]}>
        {#each view.providers as provider (provider)}
          <button
            class={["btn", !view.token && view.providers.length === 1 && "main"]}
            type="button"
            disabled={view.pending}
            onclick={() => onProvider(provider)}
          >
            {t.cookieLogin.provider(providers[provider])}
          </button>
        {/each}
      </div>
    {:else if !view.token}
      <p>{t.cookieLogin.noMethod}</p>
    {/if}
  {/if}
  <footer>
    <a class="link" href="/index.html">{t.cookieLogin.dashboard}</a>
  </footer>
</section>

<style>
  section {
    display: grid;
    justify-items: start;
    gap: 16px;
    width: min(480px, calc(100% - 28px));
    margin: clamp(24px, 8vh, 68px) auto 24px;
    padding: 26px 28px 20px;
  }
  h2 {
    font-size: var(--fs-subject);
  }
  form {
    display: grid;
    gap: 6px;
    width: 100%;
  }
  .token-controls {
    display: flex;
    gap: 8px;
  }
  input {
    width: 100%;
    min-width: 0;
    min-height: 40px;
    padding: 6px 10px;
    border: 1px solid var(--edge);
    border-radius: 6px;
    background: var(--paper);
  }
  input[aria-invalid="true"] {
    border-color: var(--stop-text);
  }
  .token-controls button {
    flex: none;
  }
  .providers {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    width: 100%;
  }
  .providers button {
    flex: 1 1 164px;
  }
  .separate {
    padding-top: 16px;
    border-top: 1px solid var(--line);
  }
  .message {
    width: 100%;
    padding: 8px 12px;
    border: 1px solid var(--stop-text);
    border-radius: 4px;
    overflow-wrap: anywhere;
  }
  .fault {
    color: var(--stop-text);
  }
  .attention {
    border-color: var(--warn-edge);
    background: var(--warn-soft);
    color: var(--warn-text);
  }
  footer {
    width: 100%;
    padding-top: 10px;
    border-top: 1px solid var(--line);
  }
  footer a {
    display: inline-flex;
    align-items: center;
    min-height: 40px;
  }
  @media (width <= 640px) {
    section {
      padding: 18px 18px 12px;
    }
    .token-controls {
      flex-direction: column;
    }
  }
</style>

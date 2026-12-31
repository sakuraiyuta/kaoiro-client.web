<script module lang="ts">
  import type { CookieProvider, OAuthFailure } from "../auth/cookie-session";
  type TokenFailure = "tokenRejected" | "tokenFailed" | "tokenNotSaved";
  export type CookieLoginFailure = TokenFailure | OAuthFailure | "ended";

  export type CookieLoginView =
    | { kind: "checking" }
    | { kind: "unavailable"; initial?: boolean; retrying?: boolean }
    | { kind: "loggingOut" }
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
  import { focusOn } from "./focus";
  import githubLogo from "./provider-logos/github.svg";
  import googleDark from "./provider-logos/google-dark.png";
  import googleLight from "./provider-logos/google-light.png";
  import nextcloudLogo from "./provider-logos/nextcloud.svg";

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
  let field = $state<HTMLInputElement>();
  let panel = $state<HTMLElement>();
  let heading = $state<HTMLHeadingElement>();
  let previous: CookieLoginView["kind"] | undefined;

  $effect.pre(() => {
    const kind = view.kind;
    const active = document.activeElement;
    // A browser can discard focus while replacing a retry button or the form.
    if (previous !== kind && heading && panel?.contains(active) && !active?.closest("footer")) {
      focusOn(heading);
    }
    previous = kind;
  });
  $effect(() => {
    if (view.kind !== "methods") return;
    if (
      view.failure === "tokenRejected" ||
      view.failure === "tokenFailed" ||
      view.failure === "tokenNotSaved"
    ) {
      field?.focus();
    }
  });

  function submit(event: SubmitEvent): void {
    event.preventDefault();
    const value = token.trim();
    if (view.kind !== "methods" || !view.token || view.pending || !value) return;
    token = "";
    onToken(value);
  }
</script>

<section class="paper" aria-labelledby="login-title" bind:this={panel}>
  <h2 id="login-title" bind:this={heading}>{t.login.title}</h2>
  {#if view.kind === "checking"}
    <p role="status">{t.cookieLogin.checking}</p>
  {:else if view.kind === "loggingOut"}
    <p role="status">{t.cookieLogin.loggingOut}</p>
  {:else if view.kind === "unavailable"}
    <p class={["message", !view.retrying && "fault"]} role="status">
      {#if view.retrying}{t.connection.connecting}
      {:else if view.initial}{t.cookieLogin.initialUnavailable}
      {:else}{t.connection.waiting}
      {/if}
    </p>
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
            bind:this={field}
            readonly={view.pending}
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
            class="provider-button"
            data-provider={provider}
            type="button"
            disabled={view.pending}
            onclick={() => onProvider(provider)}
          >
            {#if provider === "google"}
              <picture class="google-logo">
                <source media="(prefers-color-scheme: dark)" srcset={googleDark} />
                <img src={googleLight} alt="" />
              </picture>
            {:else}
              <img
                class="provider-logo"
                src={provider === "github" ? githubLogo : nextcloudLogo}
                alt=""
              />
            {/if}
            <span>{t.cookieLogin.provider(providers[provider])}</span>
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
    display: grid;
    gap: 8px;
    width: 100%;
  }
  .provider-button {
    display: grid;
    grid-template-columns: 24px 1fr 24px;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    padding: 6px 12px;
    border-radius: 8px;
    font-weight: 700;
    text-align: center;
  }
  .provider-logo {
    width: 24px;
    height: 24px;
    object-fit: contain;
  }
  /* Show the mark at the original size inside the official icon-only button. */
  .google-logo {
    position: relative;
    width: 24px;
    height: 24px;
    overflow: hidden;
  }
  .google-logo img {
    position: absolute;
    inset: -8px;
    width: 40px;
    height: 40px;
  }
  .separate {
    padding-top: 16px;
    border-top: 1px solid var(--line);
  }
  .message {
    width: 100%;
    padding: 8px 12px;
    border: 1px solid var(--edge);
    border-radius: 4px;
    overflow-wrap: anywhere;
  }
  .fault {
    border-color: var(--stop-text);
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

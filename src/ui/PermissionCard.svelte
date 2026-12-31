<script lang="ts">
  import { LEGACY_DASHBOARD } from "../config";
  import { i18n } from "../i18n/index.svelte";
  import type { Workspace } from "../workspace.svelte";
  import { useApp } from "./context";
  import { canAllow, cardKey, takesRemark, type Card } from "./waiting";

  let {
    card,
    workspace,
    closed,
    disabled,
  }: {
    card: Card & { kind: "permission" };
    workspace: Workspace;
    /** The decision went out or nobody waits for it. What was written can still be copied. */
    closed: boolean;
    disabled: boolean;
  } = $props();

  const app = useApp();
  const t = $derived(i18n.t.cards);
  const id = $props.id();
  const descriptionId = `${id}-remember`;
  let remember = $state(false);
  $effect.pre(() => {
    // A reconnect can finish within one update without changing disabled.
    void app.generation;
    if (!disabled) remember = false;
  });
  const key = $derived(cardKey(card));
  const message = $derived(workspace.remarks.get(key) ?? "");
</script>

{#if card.input !== null}
  <h3>{t.input}</h3>
  <pre>{card.input}</pre>
{/if}
{#if card.cut || card.input === null}
  <p class="warn"><strong>{card.cut ? t.inputCut : t.noInput}</strong></p>
  <p>
    {t.cannotAllow}
    <a href={LEGACY_DASHBOARD} target="_blank" rel="noopener noreferrer">
      {i18n.t.waiting.dashboard}
    </a>
  </p>
{/if}
{#if takesRemark(card)}
  <label for={id}>{t.remark}</label>
  <textarea
    {id}
    rows="2"
    readonly={closed}
    value={message}
    oninput={(event) => workspace.remarks.set(key, event.currentTarget.value)}></textarea>
{/if}
{#if card.remember}
  <label class="remember-toggle">
    <input type="checkbox" bind:checked={remember} {disabled} aria-describedby={descriptionId} />
    {t.remember.label}
  </label>
  <div class="remember" id={descriptionId}>
    <p>{t.remember.agents}</p>
    <p>{t.remember.items}</p>
    {#if card.remember.allows.some((rule) => rule.tool === "Bash")}
      <p>{t.remember.monitor}</p>
      <p>{t.remember.input}</p>
    {/if}
    <ul>
      {#each card.remember.allows as rule}
        {#if rule.match === "any"}
          <li>{t.remember.any}</li>
        {:else}
          {const [before, after] = $derived(t.remember[rule.match])}
          <li>{before}<code>{rule.value}</code>{after}</li>
        {/if}
      {/each}
    </ul>
  </div>
{/if}
<div class="acts">
  <button
    data-check-press
    class="btn"
    disabled={disabled || !canAllow(card)}
    onclick={() => workspace.decide(card, true, remember)}
  >
    {remember ? t.remember.allow : t.allow}
  </button>
  <button data-check-press class="btn" {disabled} onclick={() => workspace.decide(card, false)}>
    {t.deny}
  </button>
</div>

<style>
  h3,
  label {
    display: block;
    margin-top: 14px;
    font-size: var(--fs-small);
    font-weight: 700;
  }
  pre {
    max-height: 45vh;
    margin: 4px 0 0;
    padding: 10px 14px;
    overflow: auto;
    border-radius: 4px;
    background: var(--code);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-size: var(--fs-text);
  }
  /* The box gives up the room that the window keeps, so that Allow once and Deny stay in view. */
  @media (width > 640px) {
    pre {
      max-height: clamp(120px, 90vh - 380px, 45vh);
    }
  }
  .warn {
    margin-top: 10px;
  }
  a {
    color: var(--link);
  }
  textarea {
    width: 100%;
    padding: 8px 12px;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
    font: inherit;
    resize: vertical;
  }
  .remember-toggle {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .remember p,
  .remember ul {
    margin-block: 6px;
  }
  .remember ul {
    list-style: disc;
    padding-inline-start: 1.25em;
  }
  .remember code {
    background: var(--code);
    direction: ltr;
    unicode-bidi: bidi-override;
    white-space: break-spaces;
    overflow-wrap: anywhere;
  }
  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 16px;
  }
</style>

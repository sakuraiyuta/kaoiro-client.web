<script lang="ts">
  import { SERVER } from "../config";
  import { i18n } from "../i18n/index.svelte";
  import type { Workspace } from "../workspace.svelte";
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

  const t = $derived(i18n.t.cards);
  const id = $props.id();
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
    <a href={SERVER} target="_blank" rel="noopener noreferrer">{i18n.t.waiting.dashboard}</a>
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
<div class="acts">
  <button
    class="btn"
    disabled={disabled || !canAllow(card)}
    onclick={() => workspace.decide(card, true)}
  >
    {t.allow}
  </button>
  <button class="btn" {disabled} onclick={() => workspace.decide(card, false)}>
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
  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 16px;
  }
</style>

<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Outcome } from "../own-css.svelte";
  import { useApp } from "./context";
  import Dialog from "./Dialog.svelte";

  let { onclose }: { onclose: () => void } = $props();
  const { ownCss } = useApp();
  const t = $derived(i18n.t.ownCss);
  const address = `${location.origin}${location.pathname}?own-css=off`;
  // Read once: another tab does not replace the field while it is open.
  let text = $state(ownCss.draft ?? ownCss.read());
  let said = $state<Outcome>();

  function write(value: string): void {
    text = ownCss.draft = value;
    said = undefined;
  }
</script>

<Dialog title={t.title} light focusTitle {onclose}>
  <label>
    {t.field}
    <textarea
      rows="10"
      spellcheck="false"
      autocapitalize="off"
      autocomplete="off"
      bind:value={() => text, write}></textarea>
  </label>
  <div class="actions">
    <button class="btn main" onclick={() => (said = ownCss.apply(text))}>{t.apply}</button>
    <button class="btn" onclick={() => (said = ownCss.useDefault(text))}>{t.reset}</button>
  </div>
  <p role="status">
    {typeof said === "number" ? t.tooLong(said) : said === undefined ? "" : t[said]}
  </p>
  <p>{t.update}</p>
  <p>{t.trust}</p>
  <p>{t.loads}</p>
  <p>{t.address} <code>{address}</code></p>
  <button class="btn" onclick={onclose}>{i18n.t.agent.close}</button>
</Dialog>

<style>
  label {
    display: grid;
    gap: 4px;
  }
  textarea {
    width: 100%;
    padding: 8px;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
    background: var(--paper);
    font-family: ui-monospace, monospace;
    resize: vertical;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  code {
    overflow-wrap: anywhere;
  }
</style>

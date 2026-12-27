<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { isResetting } from "../protocol/lobby";
  import { useApp } from "./context";

  let { agentId, name }: { agentId: string; name: string } = $props();

  const app = useApp();
  const t = $derived(i18n.t.composer);
  const id = $props.id();
  const workspace = $derived(app.workspace);
  const draft = $derived(workspace?.drafts.get(agentId) ?? "");
  const sent = $derived(workspace?.sends.get(agentId));
  const live = $derived(app.link.phase === "live");
  const resetting = $derived(isResetting(app.link.lobby, agentId));

  function submit(event: SubmitEvent): void {
    event.preventDefault();
    void workspace?.send(agentId);
  }

  function onkeydown(event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }): void {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || event.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }
</script>

<form onsubmit={submit}>
  <label for={id}>{t.label(name)}</label>
  <textarea
    {id}
    rows="3"
    value={draft}
    oninput={(event) => workspace?.write(agentId, event.currentTarget.value)}
    {onkeydown}></textarea>
  <div class="foot">
    <p role="status">
      {#if !live}
        {t.offline}
      {:else if resetting}
        {i18n.t.settings.resetting}
      {:else if sent?.kind === "refused"}
        <strong>{t.refused(i18n.reason(sent.reason))}</strong>
      {:else if sent?.kind === "unconfirmed"}
        <strong>{t.unconfirmed}</strong>
      {:else if sent !== undefined}
        {t[sent.kind]}
      {:else}
        {t.hint}
      {/if}
    </p>
    <button class="btn main" disabled={workspace?.canSend(agentId) !== true}>
      {t.send}
    </button>
  </div>
</form>

<style>
  form {
    display: grid;
    gap: 6px;
  }
  label {
    font-size: 13px;
    font-weight: 700;
  }
  textarea {
    width: 100%;
    min-height: 70px;
    padding: 9px 12px;
    border: 1px solid var(--sub);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
    font: inherit;
    resize: vertical;
  }
  .foot {
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
  }
  .foot p {
    font-size: 13px;
    line-height: 1.5;
  }
</style>

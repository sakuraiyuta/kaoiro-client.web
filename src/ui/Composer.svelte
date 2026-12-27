<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { isResetting } from "../protocol/lobby";
  import { useApp } from "./context";
  import { finger } from "./screen";

  /** `headed` if the name of the agent is above this in any case. */
  let {
    agentId,
    name,
    headed = false,
  }: { agentId: string; name: string; headed?: boolean } = $props();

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
  <label for={id} class={{ hidden: headed }}>{t.label(name)}</label>
  <textarea
    {id}
    rows="3"
    placeholder={finger.current ? t.label(name) : t.inside(name)}
    value={draft}
    oninput={(event) => workspace?.write(agentId, event.currentTarget.value)}
    {onkeydown}></textarea>
  <button
    class="btn main"
    title={t.hint}
    aria-describedby="{id}-keys"
    aria-keyshortcuts="Control+Enter"
    disabled={workspace?.canSend(agentId) !== true}
  >
    {t.send}
  </button>
  <p class="keys" id="{id}-keys">{t.hint}</p>
  <p class="status" role="status">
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
    {/if}
  </p>
</form>

<style>
  form {
    display: grid;
    grid-template: "label label" "field field" "status send" / 1fr auto;
    gap: 6px 12px;
    align-items: center;
  }
  label {
    grid-area: label;
    font-size: 13px;
    font-weight: 700;
  }
  textarea {
    grid-area: field;
    width: 100%;
    min-height: 70px;
    padding: 9px 12px;
    border: 1px solid var(--sub);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
    font: inherit;
    line-height: 1.6;
    resize: vertical;
  }
  textarea::placeholder {
    overflow: hidden;
    color: var(--sub);
    opacity: 1;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  button {
    grid-area: send;
  }
  .status {
    grid-area: status;
    font-size: 13px;
    line-height: 1.5;
  }
  .hidden,
  .keys {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  /* The key is also told to those who come to the button with the keyboard. */
  button:focus-visible + .keys {
    position: static;
    grid-area: status;
    width: auto;
    height: auto;
    font-size: 13px;
    clip-path: none;
  }
  button:focus-visible ~ .status {
    grid-area: auto / 1 / auto / -1;
  }
  @media (max-width: 640px) {
    form {
      grid-template: "label label" "field send" "status status" / 1fr auto;
      gap: 0 8px;
      align-items: end;
    }
    label:not(.hidden) {
      margin-bottom: 4px;
    }
    textarea {
      min-height: 42px;
      max-height: 138px;
      padding: 8px 12px;
      resize: none;
      field-sizing: content;
    }
    @supports not (field-sizing: content) {
      textarea {
        height: 66px;
      }
    }
  }
</style>

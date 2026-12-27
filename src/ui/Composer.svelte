<script lang="ts">
  import { flushSync, untrack } from "svelte";
  import { atStake, type Unfit } from "../attachments.svelte";
  import { i18n } from "../i18n/index.svelte";
  import { accept } from "../protocol/attach";
  import { isResetting } from "../protocol/lobby";
  import AttachedFiles from "./AttachedFiles.svelte";
  import { useApp } from "./context";
  import { finger } from "./screen";
  import { whyWords } from "./why";

  /**
   * `headed` if the name of the agent is above this in any case. `away` while the agent
   * is not connected: then this only shows what became of its files.
   */
  let {
    agentId,
    name,
    headed = false,
    away = false,
  }: { agentId: string; name: string; headed?: boolean; away?: boolean } = $props();

  const app = useApp();
  const t = $derived(i18n.t.composer);
  const files = $derived(i18n.t.attach);
  const id = $props.id();
  const workspace = $derived(app.workspace);
  const attachments = $derived(workspace?.attachments);
  const draft = $derived(workspace?.drafts.get(agentId) ?? "");
  const sent = $derived(workspace?.sends.get(agentId));
  const takes = $derived(attachments?.takes(agentId) ?? null);
  const offered = $derived(takes !== null && takes.size > 0);
  const uploading = $derived(sent?.kind === "uploading");
  const live = $derived(app.link.phase === "live");
  const resetting = $derived(isResetting(app.link.lobby, agentId));
  /** The files that were not added the last time, for the agent they were meant for. */
  let refused = $state.raw<{ to: string; files: { name: string; unfit: Unfit }[] }>({
    to: "",
    files: [],
  });
  const left = $derived(refused.to === agentId ? refused.files : []);
  /** Whom the chooser of the system was opened for; the input can change meanwhile. */
  let choosingFor = "";

  let form: HTMLFormElement;
  let field: HTMLTextAreaElement;
  let attach: HTMLButtonElement;
  let chooser: HTMLInputElement;
  let cancel = $state<HTMLButtonElement>();

  // "Cancel" goes away when the upload ends; the focus must not go with it.
  $effect.pre(() => {
    if (uploading) return;
    if (document.activeElement === untrack(() => cancel)) queueMicrotask(() => field.focus());
  });

  function submit(event: SubmitEvent): void {
    event.preventDefault();
    refused = { to: agentId, files: [] };
    void workspace?.send(agentId);
  }

  function onkeydown(event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }): void {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || event.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  function add(to: string, list: Iterable<File>): void {
    refused = { to, files: attachments?.add(to, [...list]) ?? [] };
  }

  function choose(): void {
    choosingFor = agentId;
    chooser.click();
  }

  function chosen(): void {
    add(choosingFor, chooser.files ?? []);
    // The same file can be chosen again after it was removed.
    chooser.value = "";
  }

  /** Files in the clipboard are attached; nothing is pasted as text then. */
  function onpaste(event: ClipboardEvent): void {
    const data = event.clipboardData;
    if (data === null || away) return;
    const found = data.files.length
      ? [...data.files]
      : [...data.items].flatMap((item) => (item.kind === "file" ? (item.getAsFile() ?? []) : []));
    if (found.length === 0) return;
    event.preventDefault();
    add(agentId, found);
  }

  const carriesFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") === true;

  // A file that is dropped beside the input would replace this page.
  function ondragover(event: DragEvent): void {
    if (carriesFiles(event)) event.preventDefault();
  }

  function ondrop(event: DragEvent): void {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    if (!away && form.contains(event.target as Node)) add(agentId, event.dataTransfer!.files);
  }

  function remove(key: number, at: number): void {
    attachments?.remove(agentId, key);
    flushSync();
    const next = form.querySelectorAll<HTMLButtonElement>("[data-remove]")[at];
    (next ?? (attach.disabled ? field : attach)).focus();
  }

  /** Puts a note back or closes it. */
  function note(act: () => void, button: HTMLElement): void {
    act();
    flushSync();
    if (!button.isConnected) field.focus();
  }
</script>

<svelte:window {ondragover} {ondrop} />

<form onsubmit={submit} bind:this={form}>
  <label for={id} class={{ hidden: headed }}>{t.label(name)}</label>
  <div class="files">
    <AttachedFiles
      {agentId}
      whyId="{id}-why"
      {left}
      {away}
      locked={uploading}
      onremove={remove}
      onnote={note}
    />
  </div>
  <button
    type="button"
    class="btn attach"
    bind:this={attach}
    aria-label={files.button}
    title={files.button}
    aria-describedby={offered || away ? undefined : `${id}-why`}
    disabled={!offered || uploading || away}
    onclick={choose}
  >
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d="M17 7v9a5 5 0 0 1-10 0V6a3 3 0 0 1 6 0v9a1 1 0 0 1-2 0V7" />
    </svg>
  </button>
  <input
    bind:this={chooser}
    type="file"
    multiple
    hidden
    accept={takes === null ? "" : accept(takes)}
    onchange={chosen}
  />
  <textarea
    {id}
    bind:this={field}
    rows="3"
    placeholder={finger.current ? t.label(name) : t.inside(name)}
    aria-describedby={offered || away ? undefined : `${id}-why`}
    value={draft}
    oninput={(event) => workspace?.write(agentId, event.currentTarget.value)}
    {onpaste}
    {onkeydown}></textarea>
  <button
    class="btn main send"
    title={t.hint}
    aria-describedby="{id}-keys"
    aria-keyshortcuts="Control+Enter"
    disabled={workspace?.canSend(agentId) !== true}
  >
    {t.send}
  </button>
  <p class="keys" id="{id}-keys">{t.hint}</p>
  <div class="status">
    <p role="status">
      {#if !live && !atStake(sent)}
        {t.offline}
      {:else if resetting && !atStake(sent)}
        {i18n.t.settings.resetting}
      {:else if sent?.kind === "uploading"}
        {files.sending(sent.file, sent.of)}
      {:else if sent?.kind === "not_sent"}
        <strong>{files.notSent(whyWords(sent.why))}</strong>
      {:else if sent?.kind === "not_taken"}
        <strong>{files.refused(whyWords(sent.why))}</strong>
      {:else if sent?.kind === "refused"}
        <strong>{t.refused(i18n.reason(sent.reason))}</strong>
      {:else if sent?.kind === "unconfirmed"}
        <strong>{t.unconfirmed}</strong>
      {:else if sent?.kind === "passed_on" && sent.files !== undefined}
        {files.passedOn(sent.files)}
      {:else if sent !== undefined}
        {t[sent.kind]}
      {/if}
    </p>
    {#if sent?.kind === "uploading"}
      <!-- Beside the status, so that not every percent is announced. -->
      <span aria-hidden="true">{sent.total && Math.floor((100 * sent.sent) / sent.total)} %</span>
      <button
        type="button"
        class="btn"
        bind:this={cancel}
        onclick={() => attachments?.cancel(agentId, "cancelled")}
      >
        {files.cancel}
      </button>
    {/if}
  </div>
</form>

<style>
  form {
    display: grid;
    grid-template:
      "label label label" "files files files" "attach field field" "status status send"
      / auto minmax(0, 1fr) auto;
    gap: 6px 12px;
    align-items: center;
  }
  label {
    grid-area: label;
    font-size: 13px;
    font-weight: 700;
  }
  .files {
    grid-area: files;
    min-width: 0;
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
  .attach {
    grid-area: attach;
    align-self: end;
    min-width: 40px;
    min-height: 40px;
    padding: 0 9px;
  }
  .attach svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .send {
    grid-area: send;
  }
  .status {
    grid-area: status;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    align-items: center;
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
  .send:focus-visible + .keys {
    position: static;
    grid-area: status;
    width: auto;
    height: auto;
    font-size: 13px;
    clip-path: none;
  }
  .send:focus-visible ~ .status {
    grid-area: auto / 1 / auto / -1;
  }
  @media (max-width: 640px) {
    form {
      grid-template:
        "label label label" "files files files" "attach field send" "status status status"
        / auto minmax(0, 1fr) auto;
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

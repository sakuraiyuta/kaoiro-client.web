<script lang="ts">
  import { flushSync, untrack } from "svelte";
  import { atStake, type Unfit } from "../attachments.svelte";
  import { i18n } from "../i18n/index.svelte";
  import { accept } from "../protocol/attach";
  import type { Outcome } from "../protocol/connection";
  import { isResetting } from "../protocol/lobby";
  import AttachedFiles from "./AttachedFiles.svelte";
  import CommandList, { SHOWN } from "./CommandList.svelte";
  import { commandsOf, matching, resetIn } from "./commands";
  import { useApp } from "./context";
  import { mayBeConnected } from "./desks";
  import { carriesFiles, keepPage } from "./drop";
  import { focusDraft } from "./focus";
  import ResetSession from "./ResetSession.svelte";
  import { finger } from "./screen";
  import SendLine from "./SendLine.svelte";
  import { resetModes, type ResetMode } from "./settings";

  /** `headed` if the name of the agent is above this in any case. */
  let {
    agentId,
    name,
    headed = false,
    paused = false,
  }: { agentId: string; name: string; headed?: boolean; paused?: boolean } = $props();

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

  const agent = $derived(app.link.lobby?.agents.get(agentId));
  const names = $derived(agent === undefined ? [] : commandsOf(agent));
  let focused = $state(false);
  /** The text whose list the person closed, for as long as it does not change. */
  let dismissed = $state<string | null>(null);
  const found = $derived(
    focused && !paused && dismissed !== `${agentId} ${draft}` ? matching(draft, names) : [],
  );
  const listed = $derived(found.length > 0);
  /** Counts only for the matches it was chosen among. */
  let highlight = $state.raw({ among: "", at: 0 });
  const active = $derived(highlight.among === found.join("\n") ? highlight.at : 0);
  /** Escape closed the list and is still held down. */
  let escaping = false;
  /** The reset that a command asks for, with the text it came from. */
  let asking = $state.raw<{ agentId: string; mode: ResetMode; draft: string } | null>(null);

  let form: HTMLFormElement;
  let reportNotice = $state<HTMLParagraphElement>();
  let field: HTMLTextAreaElement;
  let attach: HTMLButtonElement;
  let chooser: HTMLInputElement;
  let cancel = $state<HTMLButtonElement>();

  // "Cancel" goes away when the upload ends; the focus must not go with it.
  $effect.pre(() => {
    if (uploading) return;
    if (document.activeElement === untrack(() => cancel)) queueMicrotask(() => field.focus());
  });

  function noReset(agentId: string, draft: string, files: boolean): void {
    workspace?.sends.set(agentId, { kind: "no_reset", command: resetIn(draft)!.command, files });
  }

  function submit(event: SubmitEvent): void {
    event.preventDefault();
    if (paused || !form?.isConnected || !workspace?.canSend(agentId)) return;
    refused = { to: agentId, files: [] };
    const reset = resetIn(draft);
    if (reset !== null) {
      const files = workspace.attachments.trays.has(agentId);
      if (files || agent === undefined || !resetModes(agent).includes(reset.mode))
        noReset(agentId, draft, files);
      else {
        // What is still said about an earlier attempt is over; one without an answer is not.
        if (sent?.kind !== "unconfirmed") workspace.sends.delete(agentId);
        asking = { agentId, mode: reset.mode, draft };
      }
      return;
    }
    void workspace.send(agentId);
    flushSync();
    reportNotice?.scrollIntoView?.({ block: "nearest" });
  }

  function complete(command: string): void {
    workspace?.write(agentId, `/${command} `);
    flushSync();
    focusDraft(field);
  }

  /** The keys of the open list. True if one was for it. */
  function forList(event: KeyboardEvent): boolean {
    const { key } = event;
    if (key === "Escape") {
      // Held down, it would go on to close the conversation.
      escaping = listed || (event.repeat && escaping);
      if (listed) dismissed = `${agentId} ${draft}`;
      return escaping;
    }
    if (!listed || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return false;
    const rows = Math.min(found.length, SHOWN);
    const step = { ArrowDown: 1, ArrowUp: rows - 1 }[key];
    if (step !== undefined) highlight = { among: found.join("\n"), at: (active + step) % rows };
    else if (key === "Tab" || key === "Enter") complete(found[active]!);
    else return false;
    return true;
  }

  function didReset(outcome: Outcome | null): void {
    if (asking === null) return;
    const { agentId, draft } = asking;
    if (outcome !== null) workspace?.didReset(agentId, draft, outcome);
    else noReset(agentId, draft, false);
    // It is said here, and the settings must not say it once more.
    if (outcome?.kind === "refused") app.changes?.forgetReset(agentId);
  }

  function onkeydown(event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }): void {
    if (event.isComposing || event.defaultPrevented) return;
    if (forList(event)) return event.preventDefault();
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    if (!event.repeat) event.currentTarget.form?.requestSubmit();
  }

  function add(to: string, list: Iterable<File>): void {
    refused = { to, files: attachments?.add(to, [...list]) ?? [] };
  }

  function choose(): void {
    choosingFor = agentId;
    chooser.click();
  }

  function chosen(): void {
    const lobby = app.link.lobby;
    // The choice is lost for an agent that is not connected by now.
    if (lobby !== null && mayBeConnected(lobby, choosingFor)) add(choosingFor, chooser.files ?? []);
    // The same file can be chosen again after it was removed.
    chooser.value = "";
  }

  /** Files in the clipboard are attached; nothing is pasted as text then. */
  function onpaste(event: ClipboardEvent): void {
    const data = event.clipboardData;
    if (data === null) return;
    const found = data.files.length
      ? [...data.files]
      : [...data.items].flatMap((item) => (item.kind === "file" ? (item.getAsFile() ?? []) : []));
    if (found.length === 0) return;
    event.preventDefault();
    add(agentId, found);
  }

  function ondrop(event: DragEvent): void {
    keepPage(event);
    if (carriesFiles(event) && form.contains(event.target as Node))
      add(agentId, event.dataTransfer!.files);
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

<svelte:window ondragover={keepPage} {ondrop} />

<form hidden={paused} inert={paused} onsubmit={submit} bind:this={form}>
  <label for={id} class={{ hidden: headed }}>{t.label(name)}</label>
  <div class="files">
    <AttachedFiles
      {agentId}
      onnote={note}
      input={{ whyId: `${id}-why`, left, locked: uploading, onremove: remove }}
    />
  </div>
  <button
    type="button"
    class="btn attach"
    bind:this={attach}
    aria-label={files.button}
    title={files.button}
    aria-describedby={offered ? undefined : `${id}-why`}
    disabled={!offered || uploading}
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
    aria-describedby={offered ? undefined : `${id}-why`}
    aria-autocomplete={listed ? "list" : undefined}
    aria-controls={listed ? `${id}-list` : undefined}
    aria-activedescendant={listed ? `${id}-list-${active}` : undefined}
    value={draft}
    onfocus={() => (focused = true)}
    onblur={() => (focused = false)}
    oninput={(event) => {
      dismissed = null;
      if (paused) event.currentTarget.value = draft;
      else workspace?.write(agentId, event.currentTarget.value);
    }}
    {onpaste}
    {onkeydown}></textarea>
  {#if listed}
    <CommandList id="{id}-list" names={found} {active} onchoose={complete} />
  {/if}
  <p class="hidden" role="status">{listed ? i18n.t.commands.count(found.length) : ""}</p>
  <button
    class="btn main send"
    data-check-press
    title={t.hint}
    aria-describedby="{id}-keys"
    aria-keyshortcuts="Control+Enter"
    disabled={workspace?.canSend(agentId) !== true}
  >
    {t.send}
  </button>
  <p class="keys" id="{id}-keys">{t.hint}</p>
  <div class="status">
    {#if workspace?.reportWarning(agentId)}
      <p role="status" bind:this={reportNotice}>{i18n.t.reports.outdated}</p>
    {/if}
    <p role="status">
      {#if !live && !atStake(sent)}
        {t.offline}
      {:else if resetting && !atStake(sent)}
        {i18n.t.settings.resetting}
      {:else if sent !== undefined}
        <SendLine {sent} />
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
{#if asking !== null && app.link.lobby !== null}
  <ResetSession
    lobby={app.link.lobby}
    agentId={asking.agentId}
    mode={asking.mode}
    onsent={didReset}
    onclose={() => (asking = null)}
  />
{/if}

<style>
  form[hidden] {
    display: none;
  }
  form {
    position: relative;
    display: grid;
    grid-template:
      "label label label" "files files files" "attach field field" "status status send"
      / auto minmax(0, 1fr) auto;
    gap: 6px 12px;
    align-items: center;
  }
  label {
    grid-area: label;
    font-size: var(--fs-small);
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
    border: 1.5px solid var(--edge);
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
    font-size: var(--fs-small);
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

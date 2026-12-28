<script lang="ts">
  import type { Unfit } from "../attachments.svelte";
  import { i18n } from "../i18n/index.svelte";
  import { kindOf } from "../protocol/attach";
  import { useApp } from "./context";
  import { whyWords } from "./why";

  /** What is chosen for the next message, and what was not taken. */
  let {
    agentId,
    onnote,
    input,
  }: {
    agentId: string;
    /** Puts a note back or closes it; `at` is its place among the notes. */
    onnote: (act: () => void, button: HTMLElement, at: number) => void;
    /** Given by an input. Without it the list and the notes can only be read. */
    input?: {
      /** The id of the line that says why nothing can be attached. */
      whyId: string;
      /** The files that were not added, the last time. */
      left: readonly { name: string; unfit: Unfit }[];
      locked: boolean;
      onremove: (key: number, at: number) => void;
    };
  } = $props();

  const app = useApp();
  const t = $derived(i18n.t.attach);
  const attachments = $derived(app.workspace?.attachments);
  const files = $derived(attachments?.trays.get(agentId) ?? []);
  const takes = $derived(attachments?.takes(agentId) ?? null);
  const notes = $derived(
    [...(attachments?.notes ?? [])].filter(([, note]) => note.agentId === agentId),
  );
  function thumbnail(file: File) {
    return (image: HTMLImageElement) => {
      const url = URL.createObjectURL(file);
      image.src = url;
      return () => URL.revokeObjectURL(url);
    };
  }
</script>

{#if input !== undefined}
  {#if takes === null || takes.size === 0}
    <p class="why" id={input.whyId}>{takes === null ? t.notSaid : t.notTaken}</p>
  {/if}
  <div class="left" role="status">
    {#each input.left as { name, unfit }, index (index)}
      <p>{t.unfit[unfit](name)}</p>
    {/each}
  </div>
{/if}
{#if files.length > 0}
  <ul class="tray">
    {#each files as picked, index (picked.key)}
      <li>
        {#if kindOf(picked.type) === "image"}<img alt="" {@attach thumbnail(picked.file)} />{/if}
        <span class="name">{picked.file.name}</span>
        <span class="size">{t.size(picked.file.size)}</span>
        {#if input !== undefined}
          <button
            type="button"
            class="btn"
            data-remove
            disabled={input.locked}
            aria-label={t.remove(picked.file.name)}
            onclick={() => input.onremove(picked.key, index)}
          >
            ×
          </button>
        {/if}
      </li>
    {/each}
  </ul>
{/if}
{#each notes as [key, note], index (key)}
  <section class="note" aria-label={t.note}>
    <p>
      <strong class="mark" data-level="fault">{t.note}.</strong>
      {whyWords(note.why)}
    </p>
    {#if note.text !== ""}<p class="said">{note.text}</p>{/if}
    {#if note.files.length > 0}
      <p class="names">{note.files.map(({ file }) => file.name).join(", ")}</p>
    {/if}
    <div>
      {#if input !== undefined}
        <button
          type="button"
          class="btn"
          disabled={input.locked}
          onclick={({ currentTarget }) =>
            onnote(() => attachments?.putBack(key), currentTarget, index)}
        >
          {t.putBack}
        </button>
      {/if}
      <button
        type="button"
        class="btn"
        data-close
        onclick={({ currentTarget }) => onnote(() => attachments?.close(key), currentTarget, index)}
      >
        {t.close}
      </button>
    </div>
  </section>
{/each}

<style>
  .why,
  .left p,
  .size {
    color: var(--sub);
    font-size: 13px;
    line-height: 1.5;
  }
  ul {
    max-height: 30dvh;
    margin: 0 0 6px;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }
  li {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 2px 0;
  }
  img {
    width: 40px;
    height: 40px;
    border-radius: 4px;
    object-fit: cover;
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  li .btn {
    min-width: 40px;
  }
  .note {
    display: grid;
    gap: 4px;
    max-height: 30dvh;
    margin-bottom: 6px;
    padding: 8px 12px;
    overflow-y: auto;
    border-left: 4px solid var(--stop-text);
    background: var(--paper-2);
    font-size: 13px;
  }
  .said,
  .names {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .note div {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>

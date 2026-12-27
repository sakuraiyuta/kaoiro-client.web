<script lang="ts">
  import type { Unfit } from "../attachments.svelte";
  import { i18n } from "../i18n/index.svelte";
  import { kindOf } from "../protocol/attach";
  import { useApp } from "./context";
  import { whyWords } from "./why";

  /** What is chosen for the next message, and what was not taken. */
  let {
    agentId,
    whyId,
    left,
    away,
    locked,
    onremove,
    onnote,
  }: {
    agentId: string;
    /** The id of the line that says why nothing can be attached. */
    whyId: string;
    /** The files that were not added, the last time. */
    left: readonly { name: string; unfit: Unfit }[];
    /** While the agent is away, what it takes does not matter. */
    away: boolean;
    locked: boolean;
    onremove: (key: number, at: number) => void;
    onnote: (act: () => void, button: HTMLElement) => void;
  } = $props();

  const app = useApp();
  const t = $derived(i18n.t.attach);
  const attachments = $derived(app.workspace?.attachments);
  const files = $derived(attachments?.trays.get(agentId) ?? []);
  const takes = $derived(attachments?.takes(agentId) ?? null);
  /** Nothing is offered for an agent that was deleted. */
  const deleted = $derived(app.link.lobby?.deleted.has(agentId) === true);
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

{#if !away && (takes === null || takes.size === 0)}
  <p class="why" id={whyId}>{takes === null ? t.notSaid : t.notTaken}</p>
{/if}
<div class="left" role="status">
  {#each left as { name, unfit }, index (index)}
    <p>{t.unfit[unfit](name)}</p>
  {/each}
</div>
{#if files.length > 0}
  <ul class="tray">
    {#each files as picked, index (picked.key)}
      <li>
        {#if kindOf(picked.type) === "image"}<img alt="" {@attach thumbnail(picked.file)} />{/if}
        <span class="name">{picked.file.name}</span>
        <span class="size">{t.size(picked.file.size)}</span>
        <button
          type="button"
          class="btn"
          data-remove
          disabled={locked}
          aria-label={t.remove(picked.file.name)}
          onclick={() => onremove(picked.key, index)}
        >
          ×
        </button>
      </li>
    {/each}
  </ul>
{/if}
{#each notes as [key, note] (key)}
  <section class="note" aria-label={t.note}>
    <p><strong>{t.note}.</strong> {whyWords(note.why)}</p>
    {#if note.text !== ""}<p class="said">{note.text}</p>{/if}
    {#if note.files.length > 0}
      <p class="names">{note.files.map(({ file }) => file.name).join(", ")}</p>
    {/if}
    <div>
      {#if !deleted}
        <button
          type="button"
          class="btn"
          disabled={locked}
          onclick={(event) => onnote(() => attachments?.putBack(key), event.currentTarget)}
        >
          {t.putBack}
        </button>
      {/if}
      <button
        type="button"
        class="btn"
        onclick={(event) => onnote(() => attachments?.close(key), event.currentTarget)}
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
    border-left: 4px solid var(--red);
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

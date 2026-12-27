<script lang="ts">
  import { tick } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { nameOf } from "./desks";
  import Markdown from "./Markdown.svelte";
  import { itemReader, visible } from "./transcript";

  let { lobby, agentId }: { lobby: LobbyState; agentId: string } = $props();

  const STEP = 60;
  const t = $derived(i18n.t.talk);
  let messages = $state(false);
  let tools = $state(false);
  let shown = $state(STEP);
  const read = $derived(itemReader(agentId));
  const items = $derived(visible(read(lobby.transcripts.get(agentId) ?? []), { messages, tools }));
  const rows = $derived(items.slice(-shown));
  const peer = (id: string) => (id === "server" ? t.server : nameOf(lobby, id));

  let box = $state<HTMLElement>();
  /** Whether new entries should stay in view: true until the person scrolls up. */
  let following = true;
  const atEnd = (node: HTMLElement) => node.scrollHeight - node.scrollTop - node.clientHeight < 40;
  $effect(() => {
    void rows;
    if (box !== undefined && following) box.scrollTop = box.scrollHeight;
  });

  async function showEarlier(): Promise<void> {
    if (box === undefined) return;
    const fromEnd = box.scrollHeight - box.scrollTop;
    following = false;
    shown += STEP;
    await tick();
    box.scrollTop = box.scrollHeight - fromEnd;
  }
</script>

<div class="filter">
  <label><input type="checkbox" bind:checked={messages} />{t.messages}</label>
  <label><input type="checkbox" bind:checked={tools} />{t.tools}</label>
</div>
<!-- svelte-ignore a11y_no_noninteractive_tabindex (a scrolling region has to be reachable) -->
<div
  class="log"
  role="log"
  tabindex="0"
  aria-label={nameOf(lobby, agentId)}
  bind:this={box}
  onscroll={(event) => (following = atEnd(event.currentTarget))}
>
  {#if lobby.historyIncomplete && rows.length === items.length}<p class="note">
      {t.incomplete}
    </p>{/if}
  {#if rows.length < items.length}
    <button class="link" onclick={showEarlier}>{t.earlier(items.length - rows.length)}</button>
  {/if}
  {#if items.length === 0}
    <p class="note">{lobby.historyReceived ? t.empty : t.notReceived}</p>
  {/if}
  <ol>
    {#each rows as item, index (item.key)}
      {const day = $derived(i18n.day(item.ts))}
      {#if index === 0 || day !== i18n.day(rows[index - 1]!.ts)}
        <li class="line">{day}</li>
      {/if}
      {#if item.kind === "divider"}
        <li class="line">{item.cleared ? t.clearedSession : t.newSession}</li>
      {:else if item.kind === "system"}
        <li class="note">{item.text}</li>
      {:else if item.kind === "tool"}
        <li class="tool">
          <details>
            <summary>{t.tool(item.name)}</summary>
            {#if item.input !== null}<pre>{item.input}</pre>{/if}
            {#if item.output !== null}<pre>{item.output}</pre>{/if}
            {#if item.cut}<p class="note">{t.cut}</p>{/if}
          </details>
        </li>
      {:else if item.kind === "error"}
        <li class="bubble failed">
          <b>{t.error}{item.code === null ? "" : ` (${item.code})`}</b>
          {#if item.text !== null}<p class="raw">{item.text}</p>{/if}
          <time datetime={item.ts}>{i18n.time(item.ts)}</time>
        </li>
      {:else if item.kind === "rejected"}
        <li class="bubble failed"><b>{t.rejected(item.reason)}</b></li>
      {:else if item.kind === "message"}
        <li class="bubble peer">
          <small>{item.outgoing ? t.to(peer(item.peer)) : t.from(peer(item.peer))}</small>
          <Markdown text={item.error ?? item.text} />
          <time datetime={item.ts}>{i18n.time(item.ts)}</time>
        </li>
      {:else}
        <li class={["bubble", item.kind === "operator" && "me"]}>
          {#if item.kind === "operator"}<small>{t.you}</small>{/if}
          <Markdown text={item.text} />
          <time datetime={item.ts}>{i18n.time(item.ts)}</time>
        </li>
      {/if}
    {/each}
  </ol>
</div>

<style>
  .filter {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 18px;
    padding: 8px 20px;
    border-bottom: 1px solid var(--line);
    font-size: 13px;
  }
  .filter label {
    display: flex;
    gap: 6px;
    align-items: center;
    min-height: 28px;
  }
  .log {
    flex: 1;
    min-height: 0;
    padding: 14px 20px;
    overflow-y: auto;
  }
  ol {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .bubble {
    max-width: 92%;
    padding: 8px 13px;
    border-radius: 6px;
    background: var(--paper-2);
  }
  .me {
    align-self: flex-end;
    background: var(--mine);
  }
  .peer {
    border-left: 4px solid var(--line);
    background: none;
  }
  .failed {
    border-left: 4px solid var(--red);
  }
  .failed b {
    color: var(--red);
  }
  .raw {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .line {
    color: var(--sub);
    font-size: 13px;
    text-align: center;
  }
  .note,
  small,
  time {
    color: var(--sub);
    font-size: 12.5px;
  }
  small,
  time {
    display: block;
  }
  .tool summary {
    cursor: pointer;
    color: var(--sub);
    font-size: 13px;
    overflow-wrap: anywhere;
  }
  pre {
    max-height: 300px;
    margin: 6px 0 0;
    padding: 8px 12px;
    overflow: auto;
    border-radius: 4px;
    background: var(--code);
    font-size: 12.5px;
  }
</style>

<script lang="ts">
  import { flushSync, tick, untrack, type Snippet } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { nameOf } from "./desks";
  import { Diagrams } from "./diagrams";
  import Explanation from "./Explanation.svelte";
  import Markdown from "./Markdown.svelte";
  import { narrow } from "./screen";
  import { instructionsBefore, itemReader, visible, type Item } from "./transcript";

  type Props = {
    lobby: LobbyState;
    agentId: string;
    beside?: Snippet;
    notices?: Snippet;
    grip?: Snippet;
    work?: Snippet;
    /** Puts a text into the message field, if there is one, and whether that is empty. */
    field?: { empty: boolean; put: (text: string) => void };
  };
  let { lobby, agentId, beside, notices, grip, work, field }: Props = $props();

  const id = $props.id();
  const STEP = 60;
  const SCROLL_KEYS = new Set(["End", "PageDown", "ArrowDown", " "]);
  const t = $derived(i18n.t.talk);
  const delivery = $derived(t.delivery);
  let messages = $state(false);
  let tools = $state(false);
  /** The first entry shown while the end is not followed. */
  let first = $state.raw<Item | null>(null);
  const read = $derived(itemReader(agentId));
  // The list stays the same object until this agent gets an entry.
  const entries = $derived(lobby.transcripts.get(agentId));
  const instructions = $derived(instructionsBefore(entries ?? []));
  const items = $derived(visible(read(entries ?? []), { messages, tools }));
  const rows = $derived(items.slice(startOf(items, first)));
  const peer = (id: string) => (id === "server" ? t.server : nameOf(lobby, id));

  function startOf(all: readonly Item[], from: Item | null): number {
    if (from === null) return -STEP;
    const same = all.findIndex(({ key }) => key === from.key);
    const at = same >= 0 ? same : all.findIndex(({ ts }) => ts >= from.ts);
    return at >= 0 ? at : -STEP;
  }

  let log: HTMLElement;
  let content: HTMLElement;
  /** With its fraction and without the padding: less than a pixel can break a line anew. */
  const breadth = () => content.getBoundingClientRect().width;
  /** Whether the end stays in view: until the person looks at something else. */
  let following = $state(true);
  // What the last look at the log found, to tell a movement of the person from others.
  let top = 0;
  let size = "";
  let width = 0;
  let edge = 0;
  let anchor: ReturnType<typeof reading>;
  /**
   * Until when a movement counts as made by the person: shortly after they turned the
   * wheel and the like, and as long as it goes on without a break.
   */
  let hand = 0;
  let dragging = false;
  const byHand = () => (hand = performance.now() + 200);
  const letGo = () => (dragging = false);
  /** The entries as they are on the screen, one for each `[data-row]`. */
  let drawn: readonly Item[] = [];

  function look(): void {
    top = log.scrollTop;
    size = `${log.scrollHeight} ${log.clientHeight}`;
    width = breadth();
    edge = log.getBoundingClientRect().top;
    if (!following) anchor = reading();
  }

  function reading() {
    const edge = log.getBoundingClientRect().top;
    const shown = nodes();
    let low = 0;
    let high = shown.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (shown[middle]!.getBoundingClientRect().bottom <= edge) low = middle + 1;
      else high = middle;
    }
    const node = shown[low];
    const item = drawn[low];
    if (node && item)
      return {
        node,
        item,
        at: low,
        items: drawn,
        edge,
        offset: node.getBoundingClientRect().top - edge,
      };
  }

  function keepAt(node: HTMLElement, offset: number, shift = 0): void {
    const row = node.getBoundingClientRect();
    log.scrollTop +=
      row.top - log.getBoundingClientRect().top - Math.max(offset, 1 - row.height) + shift;
  }

  function toEnd(): void {
    log.scrollTop = log.scrollHeight;
    look();
  }

  function pause(): void {
    if (!following) return;
    first = rows[0] ?? null;
    following = false;
    look();
  }

  function follow(): void {
    first = null;
    following = true;
    void tick().then(toEnd);
  }

  /** The dialog around this is not shown yet when it is made, and content grows later. */
  function watchSize(element: HTMLElement) {
    content = element;
    log = content.parentElement!;
    const observer = new ResizeObserver(sized);
    observer.observe(log);
    observer.observe(content);
    return () => observer.disconnect();
  }

  function sized(): void {
    if (grip) log.style.setProperty("--grip-height", `${log.clientHeight}px`);
    if (following) return toEnd();
    const shift = log.getBoundingClientRect().top - edge;
    const held =
      (width !== breadth() || shift !== 0) && anchor?.node.isConnected ? anchor : undefined;
    if (held) keepAt(held.node, held.offset, shift);
    look();
    // The rounding of the steps of a drag must not add up.
    if (held && anchor?.node === held.node) anchor.offset = held.offset - shift;
  }

  /** Puts pictures for their code or the code for them. See docs/specs/diagrams.md. */
  function swap(ends: readonly (() => Element)[], change: () => void): void {
    const readingEdge = edge;
    // What else has moved or changed, such as the width, comes first and by its own rules.
    flushSync();
    scrolled();
    sized();
    const below = (end: () => Element) =>
      end().getBoundingClientRect().bottom - log.getBoundingClientRect().top;
    // Count diagrams above the reading edge or newly covered by the work panel.
    const cut = Math.max(0, readingEdge - log.getBoundingClientRect().top);
    const above = ends.map((end) => ({ end, at: below(end) })).filter(({ at }) => at <= cut);
    const lowest = above.sort((a, b) => b.at - a.at)[0];
    flushSync(change);
    if (lowest) log.scrollTop += below(lowest.end) - lowest.at;
    sized();
  }

  const cleared = $derived(lobby.clearWatermarks.get(agentId));
  /** Another one after each clearing of the history, so that nothing of it is kept. */
  const diagrams = $derived.by(() => {
    void cleared;
    return new Diagrams(swap);
  });
  $effect(() => diagrams.close);

  function scrolled(): void {
    const { scrollTop, scrollHeight, clientHeight } = log;
    // Keep the pre-reflow anchor until the size observer has used it.
    const sameSize = size === `${scrollHeight} ${clientHeight}`;
    if (
      width !== breadth() ||
      scrollTop === top ||
      (!sameSize && edge !== log.getBoundingClientRect().top)
    )
      return;
    const before = top;
    const person = dragging || performance.now() < hand;
    if (person) byHand();
    look();
    // With a new size it was not the person who moved the view, and the observer is next.
    if (!sameSize) return;
    const left = scrollHeight - scrollTop - clientHeight;
    if (scrollTop < before && left > 1) pause();
    else if (scrollTop > before && left < 40 && !following && person) follow();
  }

  const nodes = () => log.querySelectorAll<HTMLElement>("[data-row]");

  // Keeps what the person reads in its place while entries come and go.
  $effect.pre(() => {
    void rows;
    if (untrack(() => following)) return;
    const before = width === breadth() ? reading() : anchor;
    if (!before) return;
    const { at, item, items: old, offset } = before;
    void tick().then(() => {
      // The size observer is next and has the anchor from before the reflow.
      if (!log.isConnected || (width !== breadth() && before.node.isConnected)) return;
      const now = new Map(drawn.map(({ key }, index) => [key, index]));
      const kept = old.slice(at).find(({ key }) => now.has(key));
      const next = kept ? now.get(kept.key)! : drawn.findIndex(({ ts }) => ts >= item.ts);
      if (next < 0) return drawn.length ? toEnd() : follow();
      keepAt(nodes()[next]!, kept === item ? offset : 0);
      look();
    });
  });
  $effect(() => {
    // The first entries can appear before the first resize notification.
    if (!drawn.length && rows.length) {
      queueMicrotask(() => {
        if (following && log.isConnected) toEnd();
      });
    }
    drawn = rows;
  });

  function showEarlier(): void {
    pause();
    first = items[Math.max(0, items.length - rows.length - STEP)] ?? null;
  }
</script>

<!-- Not every browser tells when the scrollbar was let go; then the next move does. -->
<svelte:window onpointerup={letGo} onpointercancel={letGo} onpointermove={letGo} />
{@render notices?.()}
<div class="tools">
  {@render beside?.()}
  <div class="filter">
    <div class="messages">
      <label>
        <input type="checkbox" bind:checked={messages} />
        {narrow.current ? t.messagesShort : t.messages}
      </label>
      {#if messages}
        <Explanation keys={["talk.delivery.note"]} subject="delivery" control />
      {/if}
    </div>
    <label>
      <input type="checkbox" bind:checked={tools} />
      {narrow.current ? t.toolsShort : t.tools}
    </label>
  </div>
</div>
<div class="reading">
  {@render work?.()}
  <!-- A scrolling region has to be reachable. The listeners only notice how it is scrolled. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    class="log"
    role="log"
    tabindex="0"
    aria-label={nameOf(lobby, agentId)}
    onscroll={scrolled}
    onwheel={byHand}
    ontouchmove={byHand}
    onkeydown={({ key }) => SCROLL_KEYS.has(key) && byHand()}
    onpointerdown={({ offsetX }) => (dragging = offsetX >= log.clientWidth)}
  >
    {@render grip?.()}
    <div class="entries" {@attach watchSize}>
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
            <li data-row class="line">{item.cleared ? t.clearedSession : t.newSession}</li>
          {:else if item.kind === "system"}
            <li data-row class="note">{item.text}</li>
          {:else if item.kind === "tool"}
            <li data-row class="tool">
              <details>
                <summary onclick={pause}>{t.tool(item.name)}</summary>
                {#if item.input !== null}<pre>{item.input}</pre>{/if}
                {#if item.output !== null}<pre>{item.output}</pre>{/if}
                {#if item.cut}<p class="note">{t.cut}</p>{/if}
              </details>
            </li>
          {:else if item.kind === "error"}
            {const instruction = $derived(instructions.get(item.key))}
            <li data-row class="bubble failed">
              <b class="mark" data-level="fault">
                {t.error}{item.code === null ? "" : ` (${item.code})`}
              </b>
              {#if item.text !== null}<p class="raw">{item.text}</p>{/if}
              {#if field !== undefined && instruction !== undefined}
                <button
                  class="btn"
                  disabled={!field.empty}
                  aria-describedby={field.empty
                    ? `${id}-${index}`
                    : `${id}-${index}-used ${id}-${index}`}
                  onclick={() => field.put(instruction)}
                >
                  {t.putBack}
                </button>
                {#if !field.empty}<small id="{id}-{index}-used">{t.fieldInUse}</small>{/if}
                <small id="{id}-{index}">{t.withoutFiles}</small>
              {/if}
              <time datetime={item.ts}>{i18n.time(item.ts)}</time>
            </li>
          {:else if item.kind === "rejected"}
            <li data-row class="bubble failed">
              <b class="mark" data-level="fault">{t.rejected(i18n.refusedFiles(item.reason))}</b>
            </li>
          {:else if item.kind === "message"}
            <li data-row class="bubble peer">
              <small>{item.outgoing ? t.to(peer(item.peer)) : t.from(peer(item.peer))}</small>
              {#if item.delivery}
                {const d = $derived(item.delivery)}
                {const reasons = $derived(delivery.reasons)}
                {const code = $derived(d.reason ?? delivery.unknown)}
                <b class="mark" data-level="attention">
                  {delivery.mark(delivery[d.requested], delivery[d.granted])}
                </b>
                <small>
                  {delivery.reason(Object.hasOwn(reasons, code) ? reasons[code]! : code)}
                </small>
                {#if d.requested === "yield"}
                  <small>{delivery.work(d.work ?? delivery.unknown)}</small>
                {/if}
              {/if}
              <Markdown text={item.error ?? item.text} {diagrams} />
              <time datetime={item.ts}>{i18n.time(item.ts)}</time>
            </li>
          {:else}
            <li data-row class={["bubble", item.kind === "operator" && "me"]}>
              {#if item.kind === "operator"}<small>{t.you}</small>{/if}
              {#if item.kind === "operator" && item.text === ""}<p class="note">
                  {t.filesOnly}
                </p>{/if}
              <Markdown text={item.text} {diagrams} />
              <time datetime={item.ts}>{i18n.time(item.ts)}</time>
            </li>
          {/if}
        {/each}
      </ol>
      {#if !following}
        <p class="newest"><button class="btn" onclick={follow}>{t.newest}</button></p>
      {/if}
    </div>
  </div>
</div>

<style>
  .reading {
    display: contents;
  }
  .reading:has(> :global(.running-work)) {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    min-height: 120px;
    overflow: clip;
  }
  .reading:has(> :global(.running-work)) .log {
    flex-shrink: 1;
    min-height: 0;
    padding-block: 0;
  }
  .reading:has(> :global(.running-work)) .entries {
    padding-block: 14px;
  }
  .tools {
    border-bottom: 1px solid var(--line);
  }
  .filter {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 18px;
    padding: 8px 20px;
    font-size: var(--fs-small);
  }
  .messages,
  .filter label {
    display: flex;
    align-items: center;
    min-height: 28px;
  }
  .filter input {
    margin-inline-end: 9px;
  }
  /* Leave room for the explanation target even before the filter is on. */
  .messages {
    position: relative;
    margin-inline-end: 28px;
  }
  .log {
    flex: 1 0 120px;
    min-height: 120px;
    padding: 14px 20px;
    overflow-y: auto;
    overflow-anchor: none;
  }
  .newest {
    position: sticky;
    bottom: 0;
    margin-top: 10px;
    text-align: center;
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
    overflow-wrap: anywhere;
    border-left: 4px solid var(--line);
    background: none;
  }
  .failed {
    border-left: 4px solid var(--stop-text);
  }
  .failed .btn {
    display: block;
    margin-block: 6px 2px;
  }
  .raw {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .line {
    color: var(--sub);
    font-size: var(--fs-small);
    text-align: center;
  }
  .note,
  small,
  time {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  small,
  time {
    display: block;
  }
  .tool summary {
    cursor: pointer;
    color: var(--sub);
    font-size: var(--fs-small);
    overflow-wrap: anywhere;
  }
  pre {
    max-height: 300px;
    margin: 6px 0 0;
    padding: 8px 12px;
    overflow: auto;
    border-radius: 4px;
    background: var(--code);
  }
  @media (max-width: 640px) {
    .tools {
      display: flex;
      flex-wrap: wrap;
      padding: 0 14px;
    }
    .filter {
      flex: 1 0 auto;
      gap: 0 14px;
      justify-content: flex-end;
      padding: 0;
    }
    .filter label {
      min-height: 40px;
    }
    .log {
      padding: 10px 14px;
    }
    .reading:has(> :global(.running-work)) .entries {
      padding-block: 10px;
    }
  }
</style>

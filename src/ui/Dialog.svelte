<script lang="ts">
  import type { Snippet } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import { atStart, modal } from "./focus";
  import { openedConfirmation } from "./press";

  let {
    title,
    busy = false,
    light = false,
    focusTitle = false,
    closeAtHeading = false,
    checkClosePress = false,
    wide = false,
    compact = false,
    band = null,
    hold,
    onclose,
    children,
  }: {
    title: string;
    /** While a request is under way the dialog cannot be dismissed. */
    busy?: boolean;
    /** A click beside the dialog closes it, because nothing would be lost. */
    light?: boolean | (() => boolean);
    focusTitle?: boolean;
    closeAtHeading?: boolean;
    checkClosePress?: boolean;
    /** For a long text to read: 720 pixels up to 640 pixels of window width. */
    wide?: boolean;
    /** Stays small, as a form for a name alone does. A dialog with a band always does. */
    compact?: boolean;
    /** The level of the button that carries it out, if that is careful or gone. */
    band?: "gone" | "halt" | "careful" | null;
    /** Asks the person something first if it returns true. The dialog stays then. */
    hold?: () => boolean;
    onclose: () => void;
    children: Snippet;
  } = $props();

  const id = $props.id();
  const held = () => busy || hold?.() === true;
  let early = $state<HTMLButtonElement | null>(null);

  function startWait(dialog: HTMLDialogElement): void {
    early = null;
    openedConfirmation(dialog, (button) => (early = button));
  }

  $effect(() => {
    const button = early;
    const dialog = button?.closest("dialog");
    if (!button || !dialog || band === null) return;
    const clear = () => (early = null);
    // A rejected click stops at the window. Only accepted clicks reach the button.
    button.addEventListener("click", clear);
    const observer = new MutationObserver(() => {
      if (!dialog.contains(button) || button.matches(":disabled")) clear();
    });
    observer.observe(dialog, { subtree: true, childList: true, attributeFilter: ["disabled"] });
    return () => {
      observer.disconnect();
      button.removeEventListener("click", clear);
    };
  });

  function closed(event: Event): void {
    const dialog = event.currentTarget as HTMLDialogElement;
    // The browser can close it in spite of all; a request under way keeps its dialog.
    if (!held()) onclose();
    else if (dialog.isConnected) {
      dialog.showModal();
      if (band !== null) startWait(dialog);
    }
  }
</script>

<dialog
  class={[
    "paper",
    "window",
    band !== null && "banded",
    wide && "wide",
    (compact || band !== null) && "compact",
  ]}
  aria-labelledby={id}
  aria-describedby={band === null ? undefined : `${id}-band`}
  {@attach modal(() => !busy && (typeof light === "function" ? light() : light), held)}
  {@attach band !== null ? startWait : undefined}
  {@attach focusTitle ? atStart : undefined}
  oncancel={(event) => held() && event.preventDefault()}
  onclose={closed}
>
  {#if band !== null}<p class={["band", band]} id="{id}-band">{i18n.t.band[band]}</p>{/if}
  {#if closeAtHeading}
    <div class="head">
      <h2 {id}>{title}</h2>
      <button
        type="button"
        class="btn"
        data-check-press={checkClosePress || undefined}
        disabled={busy}
        onclick={onclose}
      >
        {i18n.t.agent.close}
      </button>
    </div>
  {:else}
    <h2 {id}>{title}</h2>
  {/if}
  {@render children()}
  {#if band !== null}
    <div class="pause">
      <span aria-hidden="true">{i18n.t.waitToConfirm}</span>
      <span role="status">{early ? i18n.t.waitToConfirm : ""}</span>
    </div>
  {/if}
</dialog>

<style>
  dialog {
    display: grid;
    gap: 12px;
    padding: 18px 20px 20px;
    overflow-y: auto;
    border: 0;
  }
  dialog:not([open]) {
    display: none;
  }
  dialog::backdrop {
    background: var(--veil);
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: start;
    gap: 10px;
  }
  .head button {
    flex: none;
  }
  h2 {
    font-size: var(--fs-subject);
    word-break: auto-phrase;
    overflow-wrap: anywhere;
  }
  .band {
    display: flex;
    gap: 8px;
    align-items: center;
    margin: -18px -20px 0;
    padding: 7px 20px;
    font-size: var(--fs-small);
    font-weight: 700;
  }
  .band.gone {
    background: var(--stop);
    color: var(--stop-ink);
  }
  .band:is(.halt, .careful) {
    background: var(--warn);
    color: var(--warn-ink);
  }
  .pause {
    display: grid;
    font-size: var(--fs-small);
    overflow-wrap: anywhere;
  }
  .pause span {
    grid-area: 1 / 1;
  }
  .pause [aria-hidden] {
    visibility: hidden;
  }
  dialog:not(:has(> :global(.actions .main))) > .pause {
    display: none;
  }
  .banded > :global(.actions) {
    order: 1;
  }
  /* Far from each other: what carries it out and what leaves it. */
  .banded :global(.actions > :first-child:not(:only-child)) {
    margin-right: auto;
  }
  @media (max-width: 640px) {
    .banded :global(.actions) {
      flex-direction: column-reverse;
      gap: 20px;
      align-items: stretch;
    }
    .banded :global(.actions > :first-child:not(:only-child)) {
      margin-right: 0;
    }
  }
</style>

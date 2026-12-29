<script lang="ts">
  import { onDestroy, type Snippet } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { Persona } from "../protocol/types";
  import { useApp } from "./context";
  import { focusOn } from "./focus";

  type Props = { persona: Persona; disabled?: boolean; picture?: Snippet };
  let { persona, disabled = false, picture }: Props = $props();

  const app = useApp();
  const t = $derived(i18n.t.persona);
  let close: (() => void) | undefined;
  onDestroy(() => close?.());

  function open(event: MouseEvent & { currentTarget: HTMLButtonElement }): void {
    const workspace = app.workspace;
    if (!app.operator || workspace === null || disabled) return;
    focusOn(event.currentTarget);
    const shown = { id: persona.id, name: persona.name };
    workspace.personaDetails = shown;
    close = () => {
      if (workspace.personaDetails === shown) workspace.personaDetails = null;
    };
  }
</script>

<button
  type="button"
  class={picture ? "picture" : "btn"}
  data-persona-picture={picture ? "" : undefined}
  {disabled}
  aria-label={t.of(persona.name)}
  onclick={open}
>
  {#if picture}
    {@render picture()}<span class="info" aria-hidden="true">i</span>
  {:else}{t.details}{/if}
</button>

<style>
  .picture {
    position: relative;
    min-width: 48px;
    border: 0;
    padding: 0;
    background: transparent;
    align-self: flex-end;
  }
  .info {
    display: grid;
    place-items: center;
    position: absolute;
    inset: auto 0 0 auto;
    width: 18px;
    height: 18px;
    border: 2px solid var(--edge);
    border-radius: 50%;
    background: var(--paper);
    color: var(--ink);
    font-size: var(--fs-small);
    line-height: 1;
  }
  .picture:hover .info {
    background: var(--paper-2);
  }
</style>

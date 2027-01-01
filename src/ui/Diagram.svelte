<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Diagrams, Failure, Picture } from "./diagrams";
  import { dark } from "./screen";

  type Props = {
    /** The code as it stands in the message, right before this. */
    code: HTMLElement;
    text: string;
    diagrams: Diagrams;
  };
  let { code, text, diagrams }: Props = $props();

  const t = $derived(i18n.t.talk.diagram);
  let shown = $state.raw<Picture | Failure | null>(null);
  const picture = $derived(typeof shown === "string" ? null : shown);
  let asText = $state(false);
  let box = $state<HTMLElement>();
  const end = () => box ?? code;

  // What was there before stays until this is answered.
  $effect(() => diagrams.ask(text, dark.current, end, (result) => (shown = result)));
  $effect(() => picture?.hold());
  $effect(() => {
    code.hidden = picture !== null && !asText;
    return () => (code.hidden = false);
  });
</script>

{#if shown !== null}
  <figure bind:this={box}>
    {#if typeof shown !== "string"}
      {#if !asText}
        <div><img src={shown.url} width={shown.width} height={shown.height} alt={t.name} /></div>
      {/if}
      <button class="link" onclick={() => diagrams.swap([end], () => (asText = !asText))}>
        {asText ? t.show : t.text}
      </button>
    {:else}
      <p>{t[shown]}</p>
    {/if}
  </figure>
{/if}

<style>
  figure {
    margin: 0;
    font-size: var(--fs-small);
  }
  div {
    overflow-x: auto;
  }
  img {
    display: block;
  }
  p {
    color: var(--sub);
  }
</style>

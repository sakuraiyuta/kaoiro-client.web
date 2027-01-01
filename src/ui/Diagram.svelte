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
  let picture = $state.raw<Picture | null>(null);
  let failure = $state<Failure | null>(null);
  let asText = $state(false);
  let box = $state<HTMLElement>();
  const swap = (change: () => void) => diagrams.swap(box ?? code, change);

  // What was there before stays until this is answered.
  $effect(() =>
    diagrams.ask(text, dark.current, (result) =>
      swap(() => {
        const failed = typeof result === "string";
        picture = failed ? null : result;
        failure = failed ? result : null;
      }),
    ),
  );
  $effect(() => picture?.free);
  $effect(() => {
    if (picture !== null) picture.image.alt = t.name;
  });
  $effect(() => {
    code.hidden = picture !== null && !asText;
    return () => (code.hidden = false);
  });
</script>

{#if picture !== null || failure !== null}
  <figure bind:this={box}>
    {#if picture !== null}
      {const image = $derived(picture.image)}
      {#if !asText}<div {@attach (place) => place.replaceChildren(image)}></div>{/if}
      <button class="link" onclick={() => swap(() => (asText = !asText))}>
        {asText ? t.show : t.text}
      </button>
    {:else if failure !== null}
      <p>{t[failure]}</p>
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
  div > :global(img) {
    display: block;
  }
  p {
    color: var(--sub);
  }
</style>

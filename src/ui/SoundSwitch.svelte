<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Sound } from "../sound.svelte";
  import Explanation from "./Explanation.svelte";

  /** Stands beside the switch of the notifications while they are on. */
  let { sound }: { sound: Sound } = $props();
  const t = $derived(i18n.t.notices);
  $effect(() => {
    if (sound.on) sound.open();
  });
</script>

<div>
  <span>
    <button class="btn" role="switch" aria-checked={sound.on} onclick={() => void sound.press()}>
      {t.sound}<span aria-hidden="true">: {sound.on ? t.on : t.off}</span>
    </button>
  </span>
  <Explanation keys={["notices.soundNote"]} subject="sound" control />
</div>

<style>
  div {
    /* The mark takes no room of its own. */
    padding-right: 18px;
  }
  div :global(.explanation-mark) {
    color: var(--mat-ink);
  }
</style>

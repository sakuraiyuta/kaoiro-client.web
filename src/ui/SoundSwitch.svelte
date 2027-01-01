<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Sound } from "../sound.svelte";
  import Explanation from "./Explanation.svelte";

  let { sound, preview }: { sound: Sound; preview: boolean } = $props();
  const t = $derived(i18n.t.notices);
</script>

<div>
  <span>
    <button
      class="btn"
      role="switch"
      aria-checked={sound.on}
      onclick={() => void sound.press(preview)}
    >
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
</style>

<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Sound } from "../sound.svelte";

  /** Stands beside the switch of the notifications while they are on. */
  let { sound }: { sound: Sound } = $props();
  const t = $derived(i18n.t.notices);
  const id = $props.id();
  $effect(() => {
    if (sound.on) sound.open();
  });
</script>

<button
  class="btn"
  role="switch"
  aria-checked={sound.on}
  aria-describedby={id}
  onclick={() => void sound.press()}
>
  {t.sound}<span aria-hidden="true">: {sound.on ? t.on : t.off}</span>
</button>
<span {id} role="status">{sound.held ? t.soundHeld : ""}</span>

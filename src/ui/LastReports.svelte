<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Matter } from "../protocol/types";
  import ClosedReports from "./ClosedReports.svelte";

  /** The button of a closed matter for its last reports, and the part that it opens. */
  let { matter }: { matter: Matter } = $props();

  const t = $derived(i18n.t.reports);
  const id = $props.id();
  let open = $state(false);
</script>

<button
  type="button"
  class="btn"
  aria-expanded={open}
  aria-controls={open ? id : undefined}
  onclick={() => (open = !open)}
>
  {open ? t.close : t.last}
</button>
{#if open}
  <div {id}><ClosedReports {matter} /></div>
{/if}

<style>
  button {
    position: relative;
    z-index: 1;
    margin-top: 4px;
  }
</style>

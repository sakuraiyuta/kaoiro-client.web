<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { useApp } from "./context";
  import type { PageState } from "./page.svelte";

  /** The button that starts an agent at a desk or in the waiting room. */
  let { page, room }: { page: PageState; room: string } = $props();

  const app = useApp();
</script>

{#if app.operator && app.link.lobby?.rooms != null}
  <!-- Where the dialog is opened stays its first choice. -->
  <button
    class="btn"
    data-control="start {room}"
    disabled={app.link.phase !== "live"}
    onclick={() => page.open({ kind: "start", room })}
  >
    {i18n.t.launch.open}
  </button>
{/if}

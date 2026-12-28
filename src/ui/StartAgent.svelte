<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { useApp } from "./context";
  import type { PageState } from "./page.svelte";

  /**
   * The button that starts an agent at a desk or in the waiting room. As a `seat` it is drawn
   * as the empty one after the last.
   */
  let { page, room, seat = false }: { page: PageState; room: string; seat?: boolean } = $props();

  const app = useApp();
</script>

{#if app.operator && app.link.lobby?.rooms != null}
  <!-- Where the dialog is opened stays its first choice. -->
  <button
    class={seat ? "empty" : "btn"}
    data-control="start {room}"
    disabled={app.link.phase !== "live"}
    onclick={() => page.open({ kind: "start", room })}
  >
    {#if seat}<span class="chair" aria-hidden="true"><span>+</span></span>{/if}
    <span class={{ plate: seat }}>{i18n.t.launch.open}</span>
  </button>
{/if}

<style>
  .empty {
    display: flex;
    flex: none;
    flex-direction: column;
    align-items: center;
    width: 190px;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
  }
  /* As high as a face, so that the plate begins where the others do. */
  .chair {
    display: grid;
    align-content: end;
    height: 128px;
  }
  .chair span {
    display: grid;
    place-items: center;
    width: 70px;
    height: 70px;
    margin-bottom: 12px;
    border: 2px dashed var(--edge);
    border-radius: 50%;
    font-size: var(--fs-code);
    line-height: 1;
  }
  .plate {
    display: grid;
    flex: 1;
    place-items: center;
    width: 100%;
    min-height: 66px;
    padding: 6px 12px;
    border: 1.5px dashed var(--edge);
    border-bottom: 0;
    border-radius: 6px 6px 0 0;
    font-weight: 700;
  }
  .empty:disabled {
    color: var(--dim);
    cursor: default;
  }
  .empty:disabled .plate,
  .empty:disabled .chair span {
    border-color: var(--dim);
  }
  @media (max-width: 640px) {
    .empty {
      width: 116px;
    }
  }
</style>

<script lang="ts">
  import type { Snippet } from "svelte";
  import { i18n } from "../i18n/index.svelte";

  /**
   * The row at the end of a desk or of the lobby: what is done with the whole of it, next to
   * its name. What ends something stands apart at the end.
   */
  let { name, children, end }: { name: string; children?: Snippet; end: Snippet } = $props();

  const id = $props.id();
</script>

<div class="last" role="group" aria-labelledby={id}>
  <p {id}>{i18n.t.desks.actionsFor(name)}</p>
  {@render children?.()}
  <div class="end">{@render end()}</div>
</div>

<style>
  .last {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 32px;
    align-items: center;
    padding: 10px 14px;
    border: 1px dashed var(--mat-sub);
    border-radius: 6px;
  }
  p {
    font-size: var(--fs-small);
    font-weight: 700;
    overflow-wrap: anywhere;
  }
  .end {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 32px;
    margin-left: auto;
  }
</style>

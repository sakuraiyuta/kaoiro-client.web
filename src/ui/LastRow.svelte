<script lang="ts">
  import type { Snippet } from "svelte";
  import { i18n } from "../i18n/index.svelte";

  /**
   * The row at the end of a desk or of the lobby: what is done with the whole of it, next to
   * its name. What ends something stands apart at the end.
   */
  let {
    name,
    unnamed = false,
    plain = false,
    children,
    end,
  }: {
    name: string;
    /** It is the waiting room without a name, called by the word of this client. */
    unnamed?: boolean;
    /** The name alone says it. */
    plain?: boolean;
    children?: Snippet;
    end: Snippet;
  } = $props();

  const id = $props.id();
</script>

<div class="last" role="group" aria-labelledby={id}>
  <p {id}>{plain ? name : i18n.t.desks.actionsFor(name, unnamed)}</p>
  {@render children?.()}
  <div class="end">{@render end()}</div>
</div>

<style>
  .last {
    display: flex;
    flex-wrap: wrap;
    /* Also between lines: what ends something is 32px from any other button. */
    gap: 32px;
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
    gap: 32px;
    margin-left: auto;
  }
</style>

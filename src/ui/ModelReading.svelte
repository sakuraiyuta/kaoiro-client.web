<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { ModelReads } from "../models.svelte";
  import type { LaunchChoice } from "./choice.svelte";

  /** What is known about reading the models of the chosen engine, and the button to ask again. */
  let {
    reads,
    choice,
    disabled = false,
  }: { reads: ModelReads; choice: LaunchChoice; disabled?: boolean } = $props();

  const t = $derived(i18n.t.launch);
  const at = $derived(choice.readable);
  const failure = $derived(at === null ? null : reads.failure(at));
  const why = (code: string) =>
    Object.hasOwn(t.readFailures, code) ? t.readFailures[code]! : i18n.reason(code);
</script>

{#if at !== null}
  <div class="reading">
    <button
      type="button"
      class="btn"
      disabled={disabled || !reads.canAsk(at)}
      onclick={() => void reads.ask(at, true)}
    >
      {t.readAgain}
    </button>
    <p role="status">
      {#if reads.waits(at)}{t.reading}{:else if failure !== null}
        {t.readFailed(why(failure))}
      {/if}
    </p>
  </div>
{/if}

<style>
  .reading {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    align-items: center;
  }
  p {
    flex: 1 1 200px;
    min-width: 0;
    color: var(--sub);
    font-size: var(--fs-small);
    overflow-wrap: anywhere;
  }
</style>

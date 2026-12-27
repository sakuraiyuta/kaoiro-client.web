<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Matter } from "../protocol/types";
  import { useApp } from "./context";
  import Dialog from "./Dialog.svelte";

  /** The button that closes a matter, after asking. */
  let { matter }: { matter: Matter } = $props();

  const app = useApp();
  const t = $derived(i18n.t.matters);
  // What was asked about stays the same, even if the desk shows another matter.
  let asking = $state.raw<Matter | null>(null);
  let sending = $state(false);
  let refused = $state<string | null>(null);

  const live = $derived(app.link.phase === "live");

  function ask(): void {
    refused = null;
    asking = matter;
  }

  async function close(of: Matter): Promise<void> {
    if (sending) return;
    sending = true;
    refused = null;
    const outcome = await app.changes?.send(
      "close_matter",
      { matter_id: of.id },
      { kind: "matter", roomId: of.roomId, tried: null },
    );
    sending = false;
    if (outcome?.kind === "refused") refused = outcome.reason;
    else asking = null;
  }
</script>

<button class="btn" disabled={!live} onclick={ask}>{t.close}</button>
{#if asking !== null}
  {const of = $derived(asking)}
  <Dialog title={t.closeHeading} busy={sending} onclose={() => (asking = null)}>
    <p><strong>{of.title}</strong></p>
    <p>{t.closeWarning}</p>
    {#if refused !== null}<p role="alert"><strong>{i18n.reason(refused)}</strong></p>{/if}
    <div class="actions">
      <button class="btn" disabled={sending} onclick={() => (asking = null)}>{t.cancel}</button>
      <button class="btn main" disabled={sending || !live} onclick={() => close(of)}>
        {t.close}
      </button>
    </div>
  </Dialog>
{/if}

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: flex-end;
  }
</style>

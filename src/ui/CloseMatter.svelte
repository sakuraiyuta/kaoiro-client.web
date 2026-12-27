<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Matter } from "../protocol/types";
  import { useApp } from "./context";
  import Dialog from "./Dialog.svelte";

  /** The button that closes a matter, after asking. */
  let { matter }: { matter: Matter } = $props();

  const app = useApp();
  const t = $derived(i18n.t.matters);
  let asking = $state(false);
  let sending = $state(false);
  let refused = $state<string | null>(null);

  const live = $derived(app.link.phase === "live");

  function ask(): void {
    refused = null;
    asking = true;
  }

  async function close(): Promise<void> {
    if (sending) return;
    sending = true;
    refused = null;
    const outcome = await app.changes?.send(
      "close_matter",
      { matter_id: matter.id },
      { kind: "matter", roomId: matter.roomId, tried: null },
    );
    sending = false;
    if (outcome?.kind === "refused") refused = outcome.reason;
    else asking = false;
  }
</script>

<button class="btn" disabled={!live} onclick={ask}>{t.close}</button>
{#if asking}
  <Dialog title={t.closeHeading} onclose={() => (asking = false)}>
    <p><strong>{matter.title}</strong></p>
    <p>{t.closeWarning}</p>
    {#if refused !== null}<p role="alert"><strong>{i18n.reason(refused)}</strong></p>{/if}
    <div class="actions">
      <button class="btn" onclick={() => (asking = false)}>{t.cancel}</button>
      <button class="btn main" disabled={sending || !live} onclick={close}>{t.close}</button>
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

<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Outcome } from "../protocol/connection";
  import type { Json } from "../protocol/types";
  import { useApp } from "./context";
  import Dialog from "./Dialog.svelte";
  import { previewWords, roomPreview } from "./room-preview.svelte";

  /** Asks before a move or a deletion, with the numbers of the server. */
  let {
    heading,
    note = null,
    action,
    preview,
    payload,
    confirm,
    onclose,
  }: {
    heading: string;
    note?: string | null;
    action: string;
    preview: "preview_room_move" | "preview_room_delete";
    payload: Json;
    confirm: () => Promise<Outcome | undefined>;
    onclose: () => void;
  } = $props();

  const app = useApp();
  const deletes = $derived(preview === "preview_room_delete");
  const t = $derived(i18n.t.roomActions);
  const counts = roomPreview(
    app,
    () => preview,
    () => payload,
  );
  const counted = $derived(counts());
  let sending = $state(false);
  let refused = $state<string | null>(null);
  const ready = $derived(!sending && counted?.counts != null);

  async function apply(): Promise<void> {
    if (!ready) return;
    sending = true;
    refused = null;
    const outcome = await confirm();
    sending = false;
    if (outcome?.kind === "refused") refused = outcome.reason;
    else onclose();
  }
</script>

<Dialog title={heading} busy={sending} band={deletes ? "gone" : null} {onclose}>
  {#if note !== null}<p>{note}</p>{/if}
  {#if counted !== null && counted.counts === null}
    <p role="alert"><strong>{previewWords(counted)}</strong></p>
  {:else}
    <p role="status">{previewWords(counted)}</p>
  {/if}
  {#if counted?.counts != null}<p class="sub">{t.countsNote}</p>{/if}
  {#if refused !== null}<p role="alert"><strong>{i18n.reason(refused)}</strong></p>{/if}
  <div class="actions">
    <button class="btn" disabled={sending} onclick={onclose}>{i18n.t.matters.cancel}</button>
    <button class={["btn", "main", deletes && "gone"]} disabled={!ready} onclick={apply}>
      {action}
    </button>
  </div>
</Dialog>

<style>
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: flex-end;
  }
</style>

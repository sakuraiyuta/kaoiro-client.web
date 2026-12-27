<script lang="ts">
  import { untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { Outcome } from "../protocol/connection";
  import type { Json } from "../protocol/types";
  import { useApp } from "./context";
  import Dialog from "./Dialog.svelte";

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
  const t = $derived(i18n.t.roomActions);
  const live = $derived(app.link.phase === "live");
  const rooms = $derived(app.link.lobby?.rooms ?? null);
  // The numbers belong to this connection, these rooms and these members.
  const asked = $derived(
    JSON.stringify([
      payload,
      app.generation,
      rooms?.rooms,
      rooms === null ? null : [...rooms.memberships],
    ]),
  );

  interface Answer {
    asked: string;
    counts: { members: number; closing: number } | null;
    reason: string | null;
  }
  let answer = $state.raw<Answer | null>(null);
  let sending = $state(false);
  let refused = $state<string | null>(null);
  const counted = $derived(answer?.asked === asked ? answer : null);

  async function count(of: string): Promise<void> {
    const outcome = await app.request(preview, payload);
    if (of !== asked) return;
    const reply = outcome.kind === "done" ? outcome.reply : null;
    const members = reply?.member_count;
    const closing = reply?.closing_count;
    answer = {
      asked: of,
      counts:
        typeof members === "number" && typeof closing === "number" ? { members, closing } : null,
      reason: outcome.kind === "refused" ? outcome.reason : null,
    };
  }

  $effect(() => {
    const of = asked;
    if (live) untrack(() => void count(of));
  });

  async function apply(): Promise<void> {
    if (sending) return;
    sending = true;
    refused = null;
    const outcome = await confirm();
    sending = false;
    if (outcome?.kind === "refused") refused = outcome.reason;
    else onclose();
  }
</script>

<Dialog title={heading} busy={sending} {onclose}>
  {#if note !== null}<p>{note}</p>{/if}
  {#if counted === null}
    <p role="status">{t.counting}</p>
  {:else if counted.counts === null}
    <p role="alert">
      <strong>{t.countsFailed(counted.reason === null ? "" : i18n.reason(counted.reason))}</strong>
    </p>
  {:else}
    <p role="status">{t.counts(counted.counts.members, counted.counts.closing)}</p>
    <p class="sub">{t.countsNote}</p>
  {/if}
  {#if refused !== null}<p role="alert"><strong>{i18n.reason(refused)}</strong></p>{/if}
  <div class="actions">
    <button class="btn" disabled={sending} onclick={onclose}>{i18n.t.matters.cancel}</button>
    <button class="btn main" disabled={sending || !live || !counted?.counts} onclick={apply}>
      {action}
    </button>
  </div>
</Dialog>

<style>
  .sub {
    color: var(--sub);
    font-size: 13px;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: flex-end;
  }
</style>

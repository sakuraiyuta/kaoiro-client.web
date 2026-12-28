<script lang="ts">
  import { untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { Outcome } from "../protocol/connection";
  import type { Json, Rooms } from "../protocol/types";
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
  const deletes = $derived(preview === "preview_room_delete");
  const t = $derived(i18n.t.roomActions);
  const live = $derived(app.link.phase === "live");
  const rooms = $derived(app.link.lobby?.rooms ?? null);

  interface Answer {
    /** The list of rooms that was there when the numbers were asked for. */
    rooms: Rooms | null;
    generation: number;
    counts: { members: number; closing: number } | null;
    reason: string | null;
  }
  let answer = $state.raw<Answer | null>(null);
  let sending = $state(false);
  let refused = $state<string | null>(null);
  // Every change of rooms and members brings a new list. The list itself is compared and
  // not its content: conversations may have changed even if the members are the same again.
  const current = (of: { rooms: Rooms | null; generation: number }) =>
    of.rooms === rooms && of.generation === app.generation;
  const counted = $derived(answer !== null && current(answer) ? answer : null);
  const ready = $derived(live && !sending && counted?.counts != null);

  async function count(): Promise<void> {
    const asked = { rooms, generation: app.generation };
    const outcome = await app.request(preview, payload);
    if (!current(asked)) return;
    const reply = outcome.kind === "done" ? outcome.reply : null;
    const members = reply?.member_count;
    const closing = reply?.closing_count;
    answer = {
      ...asked,
      counts:
        typeof members === "number" && typeof closing === "number" ? { members, closing } : null,
      reason: outcome.kind === "refused" ? outcome.reason : null,
    };
  }

  $effect(() => {
    void [rooms, app.generation];
    if (live) untrack(() => void count());
  });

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

<script lang="ts">
  import { movedNote } from "../changes.svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { Room } from "../protocol/types";
  import { useApp } from "./context";
  import { roomLabel } from "./desks";
  import PreviewConfirm from "./PreviewConfirm.svelte";
  import TitleForm from "./TitleForm.svelte";

  /** Rename and delete for one room; without a room, creating one. */
  let { room = null }: { room?: Room | null } = $props();

  const app = useApp();
  const t = $derived(i18n.t.roomActions);
  let naming = $state(false);
  let deleting = $state(false);

  const live = $derived(app.link.phase === "live");

  function name(value: string) {
    if (room === null) {
      return app.changes?.send("create_room", { name: value }, { kind: "room" }) ?? null;
    }
    if (value === room.name) return null;
    const body = { room_id: room.id, name: value };
    return app.changes?.send("rename_room", body, { kind: "room" }) ?? null;
  }

  async function remove(id: string) {
    const note = { kind: "membership", agentId: null } as const;
    const outcome = await app.changes?.send("delete_room", { room_id: id }, note);
    if (outcome?.kind === "done") app.changes?.add(movedNote(null, outcome.reply));
    return outcome;
  }
</script>

{#if app.operator}
  <div class="actions">
    <button class="btn" disabled={!live} onclick={() => (naming = true)}>
      {room === null ? t.create : t.rename}
    </button>
    {#if room !== null}
      <button class="btn" disabled={!live} onclick={() => (deleting = true)}>{t.remove}</button>
    {/if}
  </div>

  {#if naming}
    <TitleForm
      heading={room === null ? t.create : t.rename}
      label={t.nameLabel}
      action={room === null ? t.createGo : i18n.t.matters.save}
      name={room?.name ?? ""}
      send={name}
      onclose={() => (naming = false)}
    />
  {/if}
  {#if deleting && room !== null}
    {const id = $derived(room.id)}
    <PreviewConfirm
      heading={t.deleteHeading(roomLabel(room, i18n.t.desks.waitingRoom))}
      note={t.deleteNote}
      action={t.deleteGo}
      preview="preview_room_delete"
      payload={{ room_id: id }}
      confirm={() => remove(id)}
      onclose={() => (deleting = false)}
    />
  {/if}
{/if}

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin: 12px 0 14px;
  }
</style>

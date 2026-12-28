<script lang="ts">
  import { movedNote } from "../changes.svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { Room } from "../protocol/types";
  import { useApp } from "./context";
  import { LOBBY, roomLabel } from "./desks";
  import PreviewConfirm from "./PreviewConfirm.svelte";
  import TitleForm from "./TitleForm.svelte";

  /** Creating a room, or one of the actions on a room. */
  let {
    roomId = null,
    action,
  }: { roomId?: string | null; action: "create" | "rename" | "remove" } = $props();

  const app = useApp();
  const t = $derived(i18n.t.roomActions);
  const live = $derived(app.link.phase === "live");
  const rooms = $derived(app.link.lobby?.rooms ?? null);
  const room = $derived(rooms?.rooms.find((other) => other.id === roomId) ?? null);
  const offered = $derived(roomId === null ? rooms !== null : room !== null && room.id !== LOBBY);
  // What a dialog was opened for; a push or a new connection does not change it.
  let naming = $state.raw<{ room: Room | null } | null>(null);
  let deleting = $state.raw<Room | null>(null);
  /** The label that the room has now, or the one it had if it is gone. */
  function labelOf(target: Room): string {
    const now = rooms?.rooms.find(({ id }) => id === target.id) ?? target;
    return roomLabel(now, i18n.t.desks.waitingRoom, rooms?.rooms);
  }

  function name(of: Room | null, value: string) {
    if (of === null) {
      return app.changes?.send("create_room", { name: value }, { kind: "room" }) ?? null;
    }
    // Somebody else may have changed the name since the form was opened.
    if (value === rooms?.rooms.find(({ id }) => id === of.id)?.name) return null;
    const body = { room_id: of.id, name: value };
    return app.changes?.send("rename_room", body, { kind: "room" }) ?? null;
  }

  async function remove(id: string) {
    const note = { kind: "membership", agentId: null } as const;
    // The answer belongs to this login, also when it comes during the next one.
    const { changes } = app;
    const outcome = await changes?.send("delete_room", { room_id: id }, note);
    if (outcome?.kind === "done") changes?.add(movedNote(null, outcome.reply));
    return outcome;
  }
</script>

{#if app.operator && offered}
  <div class="actions">
    {#if action === "remove"}
      <button class="btn gone" disabled={!live} onclick={() => (deleting = room)}>
        {t.remove}
      </button>
    {:else}
      <button class="btn" disabled={!live} onclick={() => (naming = { room })}>{t[action]}</button>
    {/if}
  </div>
{/if}

{#if naming !== null}
  {const of = $derived(naming.room)}
  <TitleForm
    heading={of === null ? t.create : t.rename}
    label={t.nameLabel}
    action={of === null ? t.createGo : i18n.t.matters.save}
    name={of?.name ?? ""}
    send={(value) => name(of, value)}
    onclose={() => (naming = null)}
  />
{/if}
{#if deleting !== null}
  {const target = $derived(deleting)}
  <PreviewConfirm
    heading={t.deleteHeading(labelOf(target))}
    note={t.deleteNote}
    action={t.deleteGo}
    preview="preview_room_delete"
    payload={{ room_id: target.id }}
    confirm={() => remove(target.id)}
    onclose={() => (deleting = null)}
  />
{/if}

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin: 6px 0;
  }
</style>

<script lang="ts">
  import { untrack } from "svelte";
  import { movedNote } from "../changes.svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { Room } from "../protocol/types";
  import { useApp } from "./context";
  import AgentConversations from "./AgentConversations.svelte";
  import AllReports from "./AllReports.svelte";
  import CopyDialog from "./CopyDialog.svelte";
  import { roomLabel } from "./desks";
  import LeadDialog from "./LeadDialog.svelte";
  import type { PageState } from "./page.svelte";
  import PreviewConfirm from "./PreviewConfirm.svelte";
  import RestoreDialog from "./RestoreDialog.svelte";
  import StartDialog from "./StartDialog.svelte";
  import TitleForm from "./TitleForm.svelte";

  /**
   * The dialogs of the controls of a page. They are here and not with their buttons, which a
   * fold, another width or a new connection may move or take away. See docs/specs/places.md.
   */
  let { page }: { page: PageState } = $props();

  // Of this page: one that answers late does not close a dialog of the next one.
  const own = untrack(() => page);
  const app = useApp();
  const t = $derived(i18n.t.roomActions);
  const rooms = $derived(app.link.lobby?.rooms ?? null);
  // One that ended with the role does not begin anew when the role is back.
  $effect(() => {
    if (!app.operator) own.close();
  });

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

{#if app.operator && own.asked !== null}
  {const asked = $derived(own.asked)}
  {#if asked.kind === "create" || asked.kind === "rename"}
    {const of = $derived(asked.kind === "rename" ? asked.room : null)}
    <TitleForm
      heading={of === null ? t.create : t.rename}
      label={t.nameLabel}
      action={of === null ? t.createGo : i18n.t.matters.save}
      name={of?.name ?? ""}
      send={(value) => name(of, value)}
      onclose={() => own.close()}
    />
  {:else if asked.kind === "delete"}
    {const target = $derived(asked.room)}
    <PreviewConfirm
      heading={t.deleteHeading(labelOf(target))}
      note={t.deleteNote}
      action={t.deleteGo}
      preview="preview_room_delete"
      payload={{ room_id: target.id }}
      confirm={() => remove(target.id)}
      onclose={() => own.close()}
    />
  {:else if asked.kind === "lead"}
    <LeadDialog room={asked.room} desk={labelOf(asked.room)} onclose={() => own.close()} />
  {:else if asked.kind === "conversations"}
    <AgentConversations onclose={() => own.close()} />
  {:else if asked.kind === "reports"}
    <AllReports onclose={() => own.close()} />
  {:else if asked.kind === "restore"}
    <RestoreDialog rows={asked.rows} onclose={() => own.close()} />
  {:else if asked.kind === "start"}
    <StartDialog room={asked.room} onclose={() => own.close()} />
  {:else}
    <CopyDialog desk={asked.desk} agentIds={asked.agentIds} onclose={() => own.close()} />
  {/if}
{/if}

<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { isListed, isPlaced, type LaunchNote } from "../launches.svelte";
  import { useApp } from "./context";
  import DeleteAgent from "./DeleteAgent.svelte";
  import { LOBBY, nameOf, roomLabel } from "./desks";
  import EndAgent from "./EndAgent.svelte";
  import type { Draft } from "./launch";
  import StartDialog from "./StartDialog.svelte";

  /** What is known about starts and stops, for one agent or for all. */
  let { agentId = null }: { agentId?: string | null } = $props();

  const app = useApp();
  const t = $derived(i18n.t.launch);
  const live = $derived(app.link.phase === "live");
  const lobby = $derived(app.link.lobby);
  const notes = $derived(
    (app.launches?.notes ?? []).filter((note) => agentId === null || note.agentId === agentId),
  );
  let again = $state.raw<Draft | null>(null);

  function nameFor({ agentId: id, name, draft }: LaunchNote): string {
    const typed = draft?.name.trim();
    if (typed) return typed;
    const known = id !== null && lobby !== null ? nameOf(lobby, id) : null;
    if (known !== null && known !== id) return known;
    if (name !== null && name !== id) return name;
    const host = draft?.host == null ? undefined : lobby?.hosts?.hosts.get(draft.host);
    return host?.personas.find((one) => one.id === draft?.persona)?.name ?? draft?.persona ?? id!;
  }

  function roomName(id: string): string {
    const found = lobby?.rooms?.rooms.find((room) => room.id === id);
    if (found === undefined) return id === LOBBY ? i18n.t.desks.waitingRoom : id;
    return roomLabel(found, i18n.t.desks.waitingRoom, lobby?.rooms?.rooms);
  }

  function words({ action, reply, reason, draft, arrived, gone }: LaunchNote): string {
    if (reply === "refused") return t.notSent(i18n.reason(reason ?? ""));
    if (gone) return t.deleted;
    if (arrived) return t.arrived;
    if (reply === "waiting") return t.sending;
    if (reply === "passed_on") return action === "end" ? t.endPassedOn : t.passedOn;
    return action === "start" ? t.unconfirmedStart(roomName(draft?.room ?? LOBBY)) : t.unconfirmed;
  }

  /** Where the server put a new agent, if that is not where it was wanted. */
  function place(note: LaunchNote): string | null {
    if (note.action !== "start" || note.agentId === null) return null;
    if (isPlaced(note, live ? lobby : null)) return null;
    const at = live ? lobby?.rooms?.memberships.get(note.agentId) : undefined;
    if (at !== undefined) return t.placed(roomName(at));
    return note.room === null ? t.placeUnknown : t.placedByReply(roomName(note.room));
  }

  /**
   * A failure as reported now, of an agent that never came. After a new connection the lists
   * tell whether its entry is still there.
   */
  function isToRepeat({ action, report, old, arrived, gone, lost, agentId }: LaunchNote): boolean {
    if (action !== "start" || report?.ok !== false || old || arrived || gone) return false;
    return !lost || (lobby !== null && agentId !== null && isListed(lobby, agentId));
  }

  function told({ report }: LaunchNote): string | null {
    if (report === null) return null;
    const { reason } = report;
    const text = report.ok
      ? t.reportedOk
      : reason !== null && Object.hasOwn(t.reports, reason)
        ? t.reports[reason]!
        : (reason ?? t.reports.error!);
    return t.reported(i18n.time(report.at), text);
  }
</script>

{#each notes as note (note.key)}
  {const failed = $derived(note.report?.ok === false)}
  {const toRepeat = $derived(isToRepeat(note))}
  {const where = $derived(place(note))}
  {const report = $derived(told(note))}
  <div class="paper note">
    <div role="status">
      <p><strong>{t.notes[note.action](nameFor(note))}</strong></p>
      <p>{words(note)}</p>
      {#if note.gone}
        {#if note.reply === "refused"}<p>{t.deleted}</p>{/if}
      {:else}
        {#if where !== null}<p>{where}</p>{/if}
        {#if report !== null}<p>{report}</p>{/if}
        {#if note.lost}<p>{t.lost}</p>{/if}
        {#if note.quiet && note.action !== "end" && !failed}
          <p>
            {note.action === "stop" ? t.quietStop : note.report === null ? t.quiet : t.quietStarted}
          </p>
        {/if}
        {#if toRepeat}<p>{t.entryStays}</p>{/if}
      {/if}
    </div>
    <div class="actions">
      {#if toRepeat}
        <button class="btn" disabled={!live} onclick={() => (again = note.draft)}>{t.again}</button>
        {#if note.agentId !== null && lobby !== null}
          <DeleteAgent
            {lobby}
            agentId={note.agentId}
            named
            told={note.lost ? null : nameFor(note)}
          />
        {/if}
      {/if}
      {#if note.report?.reason === "already_running" && !note.old && !note.gone && note.agentId !== null && lobby !== null}
        <EndAgent {lobby} agentId={note.agentId} action="end" />
      {/if}
      <button
        class="btn"
        disabled={note.reply === "waiting"}
        onclick={() => app.launches?.dismiss(note)}
      >
        {i18n.t.roomActions.dismiss}
      </button>
    </div>
  </div>
{/each}
{#if again !== null}
  <StartDialog room={again.room ?? LOBBY} from={again} onclose={() => (again = null)} />
{/if}

<style>
  .note {
    display: grid;
    gap: 8px;
    margin-bottom: 14px;
    padding: 12px 20px 14px;
    font-size: 14px;
    overflow-wrap: anywhere;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
</style>

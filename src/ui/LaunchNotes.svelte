<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { isListed, isPlaced, type LaunchNote } from "../launches.svelte";
  import { useApp } from "./context";
  import DeleteAgent from "./DeleteAgent.svelte";
  import { labelsOf, listedName, LOBBY, roomLabel } from "./desks";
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
  let again = $state.raw<{ draft: Draft; older: boolean } | null>(null);

  function nameFor({ agentId: id, name, draft }: LaunchNote): string {
    const typed = draft?.name.trim();
    if (typed) return typed;
    const known = id !== null && lobby !== null ? listedName(lobby, id) : null;
    if (known !== null) return known;
    if (name !== null) return name;
    const host = draft?.host == null ? undefined : lobby?.hosts?.hosts.get(draft.host);
    return host?.personas.find((one) => one.id === draft?.persona)?.name ?? draft?.persona ?? id!;
  }

  function roomName(id: string): string {
    const found = lobby?.rooms?.rooms.find((room) => room.id === id);
    if (found === undefined) return id === LOBBY ? i18n.t.desks.waitingRoom : id;
    return roomLabel(found, i18n.t.desks.waitingRoom, lobby?.rooms?.rooms);
  }

  function words(note: LaunchNote): string {
    const { action, reply, reason, draft, arrived, gone } = note;
    if (reply === "refused") {
      const isBusy = (action === "restart" || action === "switch") && reason === "agent_busy";
      return t.notSent(isBusy ? t.restart.busy : i18n.reason(reason ?? ""));
    }
    if (gone) return t.deleted;
    if (action === "switch") {
      const past = i18n.t.past;
      if (reply === "waiting") return past.pending;
      if (arrived && reply === "passed_on") return past.confirmed;
      if (note.report?.ok === false) return past.passedOn;
      return reply === "unconfirmed" || note.quiet || note.lost ? past.unknown : t.switchWait;
    }
    if (action === "restart") {
      if (reply === "passed_on") return restartWords(note);
    } else if (arrived) return t.arrived;
    if (reply === "waiting") return t.sending;
    if (reply === "passed_on") {
      if (action === "end") return t.endPassedOn;
      // With what the host reported below it, this line does not say that nothing is known.
      const reported = note.report !== null && (action === "start" || action === "restore");
      return reported ? t.hostAsked : t.passedOn;
    }
    return action === "start" ? t.unconfirmedStart(roomName(draft?.room ?? LOBBY)) : t.unconfirmed;
  }

  /** While the page had no connection, the agent can have come, and gone again. */
  function restartWords({ away, quiet, lost }: LaunchNote): string {
    if (lost) return t.lost;
    if (away) return quiet ? t.restart.notBack : t.restart.away;
    return quiet ? t.restart.notSeen : t.restart.told;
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

  function mayEnd(note: LaunchNote): boolean {
    const wait = note.agentId === null ? null : app.launches?.waitOf(note.agentId);
    // A process reported during a restart or switch may be the new one.
    return (
      note.action !== "restart" &&
      note.sessionId === null &&
      wait !== "restart" &&
      wait !== "switch" &&
      note.report?.reason === "already_running" &&
      !note.old &&
      !note.gone
    );
  }

  function told({ report, action, sessionId }: LaunchNote): string | null {
    if (report === null || ((action === "restart" || action === "switch") && report.ok))
      return null;
    const { reason } = report;
    const text = report.ok
      ? t.reportedOk
      : reason !== null && Object.hasOwn(t.reports, reason)
        ? t.reports[reason]!
        : (reason ?? t.reports.error!);
    if (action === "restart") return t.restart.reported(text);
    if (action === "start" && sessionId !== null && reason === "already_running") {
      return t.reported(i18n.time(report.at), i18n.t.past.occupiedReport);
    }
    return t.reported(i18n.time(report.at), text);
  }

  function problem(note: LaunchNote) {
    if (note.reply === "waiting") return null;
    if (note.gone || note.reply === "refused" || note.reply === "unconfirmed") return words(note);
    if (note.action === "restart") {
      if (note.quiet || note.lost) return words(note);
      return note.skip ? t[note.skip] : null;
    }
    if (note.report?.ok === false) return told(note);
    if (note.action === "switch" && (note.quiet || note.lost)) return words(note);
    if (note.lost) return t.lost;
    if (note.quiet) return note.report ? t.quietStarted : t.quiet;
    return note.skip ? t[note.skip] : null;
  }
</script>

{#if agentId === null}
  <span class="unseen" role="status">
    {app.launches?.announcement ? t[app.launches.announcement] : ""}
  </span>
  {#each [...new Set(notes.map((n) => n.group).filter(Boolean))] as group (group)}
    {const rows = $derived(notes.filter((n) => n.group === group))}
    {const problems = $derived(rows.filter((n) => problem(n) !== null))}
    {const count = $derived(rows.length - problems.length)}
    {const label = $derived(
      labelsOf(lobby, new Map(rows.map((n) => [n.agentId!, n.name ?? n.agentId!]))),
    )}
    {const sent = $derived(rows.filter((n) => n.reply !== "skipped"))}
    <div class="paper note">
      {#if sent.length}
        <details>
          <summary>{count ? t.pending(count) : t.group}</summary>
          {#each sent as note (note.key)}{@render individual(note, label(note.agentId!))}{/each}
        </details>
      {:else}<strong>{t.group}</strong>{/if}
      {#each problems as note (note.key)}
        <p>{label(note.agentId!)}: {problem(note)}</p>
      {/each}
      {#if problems.length}
        <div class="actions">
          <button class="btn" onclick={() => problems.forEach((n) => app.launches?.dismiss(n))}>
            {i18n.t.roomActions.dismiss}
          </button>
        </div>
      {/if}
    </div>
  {/each}
{/if}
{#each notes as note (note.key)}
  {#if note.reply !== "skipped" && (!note.group || agentId !== null)}
    {@render individual(note, null)}
  {/if}
{/each}
{#snippet individual(note: LaunchNote, label: string | null)}
  {const grouped = $derived(label !== null)}
  {const failed = $derived(note.report?.ok === false)}
  {const toRepeat = $derived(isToRepeat(note))}
  {const where = $derived(place(note))}
  {const report = $derived(told(note))}
  <div class={grouped ? undefined : "paper note"}>
    <div role={grouped ? undefined : "status"}>
      <p><strong>{t.notes[note.action](label ?? nameFor(note))}</strong></p>
      <p>{words(note)}</p>
      {#if note.gone}
        {#if note.reply === "refused"}<p>{t.deleted}</p>{/if}
      {:else}
        {#if where !== null}<p>{where}</p>{/if}
        {#if report !== null}<p>{report}</p>{/if}
        {#if note.lost && note.action !== "restart" && note.action !== "switch"}<p>{t.lost}</p>{/if}
        {#if note.quiet && note.action !== "end" && note.action !== "restart" && note.action !== "switch" && !failed}
          <p>
            {note.action === "stop" ? t.quietStop : note.report === null ? t.quiet : t.quietStarted}
          </p>
        {/if}
        {#if toRepeat}<p>{t.entryStays}</p>{/if}
      {/if}
    </div>
    <div class="actions">
      {#if toRepeat}
        <button
          class="btn"
          disabled={!live}
          onclick={() => {
            if (note.draft) again = { draft: note.draft, older: note.sessionId !== null };
          }}
        >
          {t.again}
        </button>
        {#if note.agentId !== null && lobby !== null}
          <DeleteAgent {lobby} agentId={note.agentId} named told={nameFor(note)} />
        {/if}
      {/if}
      {#if mayEnd(note) && note.agentId !== null && lobby !== null}
        <EndAgent {lobby} agentId={note.agentId} action="end" />
      {/if}
      {#if !grouped}<button
          class="btn"
          disabled={note.reply === "waiting"}
          onclick={() => app.launches?.dismiss(note)}
        >
          {i18n.t.roomActions.dismiss}
        </button>{/if}
    </div>
  </div>
{/snippet}
{#if again !== null}
  <StartDialog
    room={again.draft.room ?? LOBBY}
    from={again.draft}
    older={again.older}
    onclose={() => (again = null)}
  />
{/if}

<style>
  details > div {
    display: grid;
    gap: 8px;
    margin-top: 14px;
  }
  .note {
    display: grid;
    gap: 8px;
    margin-bottom: 14px;
    padding: 12px 20px 14px;
    overflow-wrap: anywhere;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
</style>

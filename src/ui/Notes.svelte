<script lang="ts">
  import type { Note } from "../changes.svelte";
  import { LEGACY_DASHBOARD } from "../config";
  import { i18n } from "../i18n/index.svelte";
  import ClosedMatters from "./ClosedMatters.svelte";
  import { useApp } from "./context";
  import { modelOf, nameOf, roomLabel } from "./desks";
  import { currentEffort } from "./settings";

  /** What happened to changes, for one agent or for all. A note stays until closed. */
  let { agentId = null, inSettings = false }: { agentId?: string | null; inSettings?: boolean } =
    $props();

  const app = useApp();
  const t = $derived(i18n.t.roomActions);
  // What the server has now is only known on a live connection.
  const lobby = $derived(app.link.phase === "live" ? app.link.lobby : null);
  const notes = $derived(
    (app.changes?.notes ?? []).filter(
      (note) =>
        (note.kind !== "delivery" || inSettings) &&
        (agentId === null || ("agentId" in note && note.agentId === agentId)),
    ),
  );

  function openTitle(roomId: string): string | null {
    const matters = lobby?.matters;
    if (matters?.kind !== "known") return null;
    const found = matters.open.find((matter) => matter.roomId === roomId);
    return found === undefined ? i18n.t.matters.openNone : i18n.t.matters.openNow(found.title);
  }

  function whereNow(id: string): string | null {
    const rooms = lobby?.rooms;
    const found = rooms?.rooms.find((room) => room.id === rooms.memberships.get(id));
    if (lobby === null || found === undefined) return null;
    return t.nowIn(nameOf(lobby, id), roomLabel(found, i18n.t.desks.waitingRoom, rooms?.rooms));
  }

  /** Why an agent was not deleted, or what is not known about it. */
  function undeleted({ name, reason }: Extract<Note, { kind: "deletion" }>): string {
    const c = i18n.t.change;
    if (reason === null) return c.partly(name);
    if (reason === "changed") return c.over(name);
    if (reason === "not_disconnected") return c.wasConnected(name);
    if (reason === "unknown_agent") return c.notThere(name);
    return c.notRemoved(name, i18n.reason(reason));
  }

  function settingNow(note: Extract<Note, { kind: "setting" }>): string | null {
    const agent = lobby?.agents.get(note.agentId);
    if (agent === undefined || (note.setting !== "model" && note.setting !== "effort")) return null;
    const value = note.setting === "model" ? modelOf(agent) : currentEffort(agent);
    return value === null ? null : i18n.t.settings.now(i18n.t.settings[note.setting], value);
  }
</script>

{#each notes as note (note)}
  <div class="paper note" role="status">
    {#if note.kind === "matter"}
      <p><strong>{i18n.t.matters.uncertain}</strong></p>
      {const open = $derived(openTitle(note.roomId))}
      {#if open !== null}<p>{open}</p>{/if}
      {#if note.tried !== null}
        <p>{i18n.t.matters.tried}</p>
        <p class="tried">{note.tried}</p>
      {/if}
      <details open>
        <summary>{i18n.t.matters.closedHere}</summary>
        <ClosedMatters roomId={note.roomId} />
      </details>
    {:else if note.kind === "lead"}
      <p><strong>{i18n.t.desk.uncertain(note.desk, note.choice ?? i18n.t.desk.noLead)}</strong></p>
    {:else if note.kind === "room"}
      <p><strong>{t.uncertain}</strong></p>
    {:else if note.kind === "membership"}
      <p><strong>{t.uncertainSplit}</strong></p>
      {const where = $derived(note.agentId === null ? null : whereNow(note.agentId))}
      {#if where !== null}<p>{where}</p>{/if}
      <p><a href={LEGACY_DASHBOARD} target="_blank" rel="noopener noreferrer">{t.dashboard}</a></p>
    {:else if note.kind === "setting"}
      {const who = $derived(lobby === null ? note.agentId : nameOf(lobby, note.agentId))}
      <p>
        <strong>
          {note.setting === "session"
            ? i18n.t.settings.uncertainSession(who)
            : note.setting === "permission"
              ? i18n.t.permission.uncertain(who)
              : i18n.t.settings.uncertain(who, i18n.t.settings[note.setting])}
        </strong>
      </p>
      {const now = $derived(settingNow(note))}
      {#if now !== null}<p>{now}</p>{/if}
    {:else if note.kind === "delivery"}
      <p><strong>{i18n.t.deliverySetting.unconfirmed}</strong></p>
    {:else if note.kind === "reset"}
      {const who = $derived(lobby === null ? note.agentId : nameOf(lobby, note.agentId))}
      <p><strong>{i18n.t.settings.resultLost(who)}</strong></p>
    {:else if note.kind === "name"}
      {const who = $derived(lobby === null ? note.agentId : nameOf(lobby, note.agentId))}
      <p><strong>{i18n.t.change.uncertainName(who)}</strong></p>
      <p>{i18n.t.matters.tried}</p>
      <p class="tried">{note.tried}</p>
    {:else if note.kind === "deletion"}
      <p><strong>{undeleted(note)}</strong></p>
    {:else if note.kind === "deleted"}
      <p>{i18n.t.change.removed(note.name)}</p>
    {:else}
      <p>{t.moved(note.members, note.closed)}</p>
    {/if}
    <button class="btn" onclick={() => app.changes?.dismiss(note)}>{t.dismiss}</button>
  </div>
{/each}

<style>
  .note {
    display: grid;
    gap: 6px;
    justify-items: start;
    margin-bottom: 14px;
    padding: 12px 20px 14px;
    overflow-wrap: anywhere;
  }
  .tried {
    white-space: pre-wrap;
    color: var(--sub);
  }
  details {
    width: 100%;
  }
  a {
    color: var(--link);
  }
</style>

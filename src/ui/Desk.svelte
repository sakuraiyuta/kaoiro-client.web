<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState, Room } from "../protocol/types";
  import AbsentAgents from "./AbsentAgents.svelte";
  import AwayAgents from "./AwayAgents.svelte";
  import Composer from "./Composer.svelte";
  import { useApp } from "./context";
  import CopyTeam from "./CopyTeam.svelte";
  import { byName, emptiness, isPresent, nameOf, roomLabel } from "./desks";
  import { focusOn } from "./focus";
  import MatterSheet from "./MatterSheet.svelte";
  import { listingOf } from "./order";
  import { PageState } from "./page.svelte";
  import PageDialogs from "./PageDialogs.svelte";
  import OrderChoice from "./OrderChoice.svelte";
  import RoomControls from "./RoomControls.svelte";
  import ResetDesk from "./ResetDesk.svelte";
  import { placeLink } from "./router.svelte";
  import Seat from "./Seat.svelte";
  import StartAgent from "./StartAgent.svelte";
  import StatusText from "./StatusText.svelte";
  import { watchSwipes } from "./swipe";
  import { agentOf } from "./waiting";
  import WaitingList from "./WaitingList.svelte";

  let { lobby, roomId }: { lobby: LobbyState; roomId: string } = $props();

  const app = useApp();
  const t = $derived(i18n.t);
  const id = $props.id();
  // A desk is a page of its own: what was open on another one ends with it.
  const page = $derived.by(() => {
    void roomId;
    return new PageState();
  });
  const teams = $derived(listingOf(app, lobby));
  const team = $derived(teams.desks.find(({ room }) => room.id === roomId));
  const leadId = $derived(app.leads.of(roomId));
  const lead = $derived(team?.seats.find((agent) => agent.agentId === leadId));
  const leadHere = $derived(isPresent(lead));
  /** The chosen lead whose input holds something that this desk has no input for. */
  const heldBy = $derived(
    leadId !== null &&
      !isPresent(lobby.agents.get(leadId)) &&
      app.workspace?.attachments.holds(leadId) === true
      ? leadId
      : null,
  );
  const waiting = $derived(
    teams.waiting.filter((item) => lobby.rooms?.memberships.get(agentOf(item)) === roomId),
  );
  const others = $derived(team?.seats.filter((agent) => agent !== lead) ?? []);
  const choices = $derived(team?.seats.toSorted(byName) ?? []);
  /** All of the team in the order of the page, also those whose name is not known yet. */
  const roster = $derived([
    ...new Set([
      ...(team?.seats.map(({ agentId }) => agentId) ?? []),
      ...(team?.absent ?? []),
      ...(team?.members ?? []),
    ]),
  ]);
  const at = $derived(teams.desks.findIndex(({ room }) => room.id === roomId));
  const before = $derived(at > 0 ? teams.desks[at - 1]!.room : null);
  const after = $derived(at >= 0 ? (teams.desks[at + 1]?.room ?? null) : null);
  const label = (room: Room) => roomLabel(room, t.desks.waitingRoom, lobby.rooms?.rooms);
  const teamLabel = $derived(team === undefined ? roomId : label(team.room));

  /** The heading of a desk that was reached from another one. */
  let heading = $state<HTMLElement>();
  let arriving = false;

  function goTo(desk: string): void {
    if (!teams.desks.some(({ room }) => room.id === desk)) return;
    arriving = true;
    app.router.replace({ desk });
  }

  function follow(event: MouseEvent, desk: string): void {
    // The browser opens it elsewhere if the person asks for that.
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    goTo(desk);
  }

  $effect(() => {
    void roomId;
    if (!arriving || heading === undefined) return;
    arriving = false;
    scrollTo(0, 0);
    focusOn(heading);
  });
  $effect(() => {
    const abort = new AbortController();
    const beside = () => ({ before: before?.id ?? null, after: after?.id ?? null });
    watchSwipes(beside, goTo, abort.signal);
    return () => abort.abort();
  });
</script>

<nav>
  <a href={placeLink({})}>← {t.desks.back}</a>
  {#if before !== null || after !== null}
    <span class="beside" role="group" aria-label={t.desks.beside}>
      {#if before !== null}
        {const { id } = $derived(before)}
        <a href={placeLink({ desk: id })} onclick={(event) => follow(event, id)}>
          ‹ {label(before)}
        </a>
      {/if}
      {#if after !== null}
        {const { id } = $derived(after)}
        <a href={placeLink({ desk: id })} onclick={(event) => follow(event, id)}>
          {label(after)} ›
        </a>
      {/if}
    </span>
  {/if}
</nav>
{#if team === undefined}
  <p>{lobby.rooms === null ? t.rooms.unknown : t.desk.gone}</p>
{/if}
<!-- Outside the desk, as the matter below. -->
<div class="head">
  {#if team !== undefined}
    <h1 bind:this={heading}>{team.room.name ?? team.room.id}</h1>
  {/if}
  {#key roomId}<RoomControls {page} {roomId} action="rename" />{/key}
  {#key roomId}<StartAgent {page} room={roomId} />{/key}
  {#key roomId}<CopyTeam {page} {roomId} desk={teamLabel} agentIds={roster} />{/key}
  {#if team !== undefined}<OrderChoice of="agents" answers={teams.answers} />{/if}
</div>
{#if team !== undefined}
  <div class="far wall">
    {#if lead !== undefined}<Seat agent={lead} desk={roomId} lead />{/if}
    {#each others as agent (agent.agentId)}<Seat {agent} desk={roomId} />{/each}
    {#if team.seats.length === 0 && team.absent.length === 0}
      <p>{t.desks[emptiness(team, teams.incomplete)]}</p>
    {/if}
  </div>
  <AwayAgents {lobby} seats={team.seats} />
  <AbsentAgents {lobby} ids={team.absent} desk={roomId} />
{/if}
<!-- Outside the desk: a new connection has no rooms yet and must not end a dialog. -->
{#key roomId}<MatterSheet {lobby} {roomId} />{/key}
{#if team !== undefined}
  {#if waiting.length > 0}<div class="waits"><WaitingList {lobby} items={waiting} /></div>{/if}

  <div class="desk">
    <section class="paper">
      {#if lead !== undefined}
        <h2>{t.desk.says(lead.displayName)}</h2>
        <p class="sub">{t.desk.ownWords}</p>
        <div class="words"><StatusText {lobby} agentId={lead.agentId} /></div>
      {/if}
      {#if app.operator}
        <label for={id}>{t.desk.chooseLead}</label>
        <select
          {id}
          value={lead?.agentId ?? ""}
          onchange={(event) => app.leads.choose(roomId, event.currentTarget.value || null)}
        >
          <option value="">{t.desk.noLead}</option>
          {#each choices as agent (agent.agentId)}
            <option value={agent.agentId}>{agent.displayName} ({agent.agentId})</option>
          {/each}
        </select>
        <p class="sub">{t.desk.leadNote}</p>
      {/if}
      {#if lead === undefined}<p>{app.operator ? t.desk.addressee : t.desk.noLead}</p>{/if}
    </section>

    {#if others.length > 0}
      <section class="paper">
        <h2>{t.desk.others}</h2>
        <ul>
          {#each others as agent (agent.agentId)}
            <li>
              <h3>{agent.displayName}</h3>
              <StatusText {lobby} agentId={agent.agentId} />
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  </div>

  {#if app.operator && (lead !== undefined || heldBy !== null)}
    <div class="talk paper">
      {#if lead !== undefined}
        {#if leadHere}
          <Composer agentId={lead.agentId} name={lead.displayName} />
        {:else}
          <p>{t.desk.leadAway(lead.displayName)}</p>
        {/if}
      {/if}
      {#if heldBy !== null}
        <a href={placeLink({ desk: roomId, agent: heldBy })}>
          {t.attach.held(nameOf(lobby, heldBy))}
        </a>
      {/if}
    </div>
  {/if}
{/if}
{#key roomId}
  <div class="room">
    <ResetDesk {roomId} />
    <RoomControls {page} {roomId} action="remove" />
  </div>
{/key}
<!-- Apart from the buttons: a fold or a new connection may take those away. -->
{#key page}<PageDialogs {page} />{/key}

<style>
  nav,
  .beside {
    display: flex;
    flex-wrap: wrap;
    gap: 0 18px;
    justify-content: space-between;
  }
  nav a {
    padding: 6px 0;
    color: var(--mat-ink);
    overflow-wrap: anywhere;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    gap: 0 16px;
    align-items: center;
    margin-bottom: 8px;
  }
  .head > :global(label) {
    margin-left: auto;
  }
  h1 {
    margin: 0;
    font-size: var(--fs-subject);
    overflow-wrap: anywhere;
  }
  .far {
    display: flex;
    gap: 14px 26px;
    align-items: flex-end;
    padding: 12px 20px 0;
    overflow-x: auto;
    border-bottom: 12px solid var(--mat-edge);
  }
  .far p {
    padding-bottom: 12px;
  }
  .waits {
    margin-top: 22px;
  }
  .desk {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    gap: 22px;
    align-items: start;
    margin-top: 22px;
  }
  section {
    padding: 20px 26px 22px;
  }
  h2 {
    font-size: var(--fs-text);
  }
  h3 {
    font-size: var(--fs-text);
  }
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  .words {
    margin: 10px 0 18px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--line);
  }
  label {
    display: block;
    font-size: var(--fs-small);
    font-weight: 700;
  }
  select {
    max-width: 100%;
    min-height: 40px;
    margin: 4px 0;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
  }
  li {
    padding: 10px 0;
    border-top: 1px solid var(--line);
  }
  li:first-child {
    border-top: 0;
  }
  .room {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    margin-top: 22px;
  }
  .talk {
    margin-top: 22px;
    padding: 14px 26px 16px;
  }
  .talk a {
    display: inline-block;
    padding: 8px 0;
    color: var(--link);
    overflow-wrap: anywhere;
  }
  @media (max-width: 900px) {
    .desk {
      grid-template-columns: minmax(0, 1fr);
    }
    section,
    .talk {
      padding: 16px;
    }
  }
</style>

<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import AbsentAgents from "./AbsentAgents.svelte";
  import AwayAgents from "./AwayAgents.svelte";
  import { useApp } from "./context";
  import { LOBBY, type Team, emptiness } from "./desks";
  import Face from "./Face.svelte";
  import HomeMatters from "./HomeMatters.svelte";
  import { faceLevel } from "./levels";
  import { membersOf } from "./members";
  import { listingOf } from "./order";
  import { PageState } from "./page.svelte";
  import PageDialogs from "./PageDialogs.svelte";
  import OrderChoice from "./OrderChoice.svelte";
  import ResetDesk from "./ResetDesk.svelte";
  import RoomControls from "./RoomControls.svelte";
  import { placeLink } from "./router.svelte";
  import { narrow } from "./screen";
  import Seat from "./Seat.svelte";
  import StartAgent from "./StartAgent.svelte";
  import StatusText from "./StatusText.svelte";
  import WaitingList from "./WaitingList.svelte";

  let { lobby }: { lobby: LobbyState } = $props();

  const app = useApp();
  const t = $derived(i18n.t);
  const teams = $derived(listingOf(app, lobby));
  const page = new PageState();
  /** How many faces fit on a tile. */
  const faces = $derived(narrow.current ? 4 : 5);
  const roomOf = (agentId: string) => lobby.rooms?.memberships.get(agentId);
  const roomName = (agentId: string) =>
    lobby.rooms?.rooms.find(({ id }) => id === roomOf(agentId))?.name ?? null;

  function leadOf({ room, seats }: Team) {
    const lead = app.leads.of(room.id);
    return seats.find((agent) => agent.agentId === lead);
  }
</script>

{#if lobby.rooms === null}<p>{t.rooms.unknown}</p>{/if}
{#if teams.incomplete}<p>{t.rooms.incomplete}</p>{/if}

<WaitingList {lobby} items={teams.waiting} room={roomName} />

{#if lobby.rooms !== null}
  <h1>{t.desks.title}</h1>
{/if}
<div class="above">
  <RoomControls {page} action="create" />
  {#if lobby.rooms !== null}
    <OrderChoice of="desks" answers={teams.answers} />
    <OrderChoice of="agents" answers={teams.answers} />
  {/if}
</div>
{#if lobby.rooms !== null && teams.desks.length === 0}<p>{t.desks.none}</p>{/if}
<ul class="tiles">
  {#each teams.desks as team (team.room.id)}
    {const lead = $derived(leadOf(team))}
    {const members = $derived(membersOf(team))}
    {const drawn = $derived(Math.min(faces, team.seats.length))}
    <li class={["paper", { stopped: team.waits.stopped > 0 }]}>
      <div class="heads wall">
        {#each team.seats.slice(0, faces) as agent (agent.agentId)}
          <Face
            persona={agent.persona}
            state={agent.state}
            height={narrow.current ? 62 : 88}
            level={faceLevel(agent.state)}
          />
        {/each}
        {#if members.all > faces || team.absent.length > 0}
          <span class="hidden" title={t.desks.hidden(members.all - drawn)}>
            +{members.all - drawn}
          </span>
        {/if}
      </div>
      <div class="body">
        <h2>
          <a href={placeLink({ desk: team.room.id })}>{team.room.name ?? team.room.id}</a>
        </h2>
        {#if team.waits.all > 0}
          <p class="counts">
            {#if team.waits.stopped > 0}
              <span class="mark" data-level="stopped">
                {t.waiting.stoppedCount(team.waits.stopped)}
              </span>
            {/if}
            <strong>{t.waiting.count(team.waits.all)}</strong>
          </p>
        {/if}
        <p class="sub">
          {#if members.all === 0}
            {t.desks[emptiness(team, teams.incomplete)]}
          {:else}
            {[
              ...members.named.map(({ name, state }) => `${name}: ${t.states[state] ?? state}`),
              ...(members.others > 0
                ? [t.desks.more(members.others, members.named.length > 0, teams.incomplete)]
                : teams.incomplete
                  ? [t.desks.atLeast(members.all)]
                  : []),
            ].join(" · ")}
          {/if}
        </p>
        {#if lead !== undefined}
          <h3>{t.desk.says(lead.displayName)}</h3>
          <div class="line"><StatusText {lobby} agentId={lead.agentId} /></div>
        {/if}
      </div>
    </li>
  {/each}
</ul>

{#snippet seats(title: string, note: string | null, agents: typeof teams.unplaced, none = "")}
  <section>
    <h2>{title}</h2>
    {#if note !== null}<p class="matsub">{note}</p>{/if}
    <div class="row wall">
      {#each agents as agent (agent.agentId)}<Seat {agent} desk={null} />{:else}
        <p>{none}</p>
      {/each}
    </div>
  </section>
{/snippet}

{#if teams.lobby !== null}
  {@render seats(
    teams.lobby.room.name ?? t.desks.waitingRoom,
    t.desks.waitingNote,
    teams.lobby.seats,
    teams.lobby.absent.length > 0 ? "" : t.desks[emptiness(teams.lobby, teams.incomplete)],
  )}
  <AwayAgents {lobby} seats={teams.lobby.seats} />
  <AbsentAgents {lobby} ids={teams.lobby.absent} desk={null} />
  <div class="start">
    <StartAgent {page} room={LOBBY} />
    <ResetDesk roomId={LOBBY} />
  </div>
{/if}
{#if teams.unplaced.length > 0}
  {@render seats(t.rooms.unknownRoom, null, teams.unplaced)}
{/if}
<HomeMatters {lobby} />
<PageDialogs {page} />

<style>
  h1 {
    margin-bottom: 14px;
    font-size: var(--fs-statement);
  }
  .above {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 18px;
    align-items: center;
    margin-bottom: 10px;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 460px), 1fr));
    gap: 22px;
  }
  li {
    position: relative;
    overflow: hidden;
  }
  .heads {
    display: flex;
    gap: 12px;
    align-items: flex-end;
    height: 100px;
    padding: 0 20px;
    overflow: hidden;
    border-bottom: 7px solid var(--mat-edge);
  }
  li.stopped .heads {
    border-top: 6px solid var(--stop);
  }
  /* The faces give way, so that the number after them is always seen. */
  .heads > :global(.face) {
    min-width: 0;
  }
  .hidden {
    flex: none;
    align-self: center;
  }
  @media (max-width: 640px) {
    .heads {
      height: 72px;
      padding: 0 14px;
    }
  }
  .body {
    display: grid;
    gap: 6px;
    padding: 14px 20px 18px;
  }
  .body h2 {
    font-size: var(--fs-statement);
    overflow-wrap: anywhere;
  }
  h2 a {
    color: inherit;
    text-decoration: none;
  }
  /* The whole tile opens the desk. */
  h2 a::after {
    position: absolute;
    inset: 0;
    content: "";
  }
  li:hover h2 a {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  h3 {
    color: var(--sub);
  }
  .counts {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    align-items: center;
  }
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  .line {
    max-height: 7.2em;
    overflow: hidden;
  }
  .line :global(:is(a, button)) {
    position: relative;
    z-index: 1;
  }
  section {
    margin-top: 32px;
  }
  .start {
    margin-top: 10px;
  }
  section h2 {
    font-size: var(--fs-statement);
  }
  .matsub {
    color: var(--mat-sub);
    font-size: var(--fs-small);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 18px;
    margin-top: 10px;
    padding: 10px 18px 0;
    border-bottom: 7px solid var(--mat-edge);
    border-radius: 6px 6px 0 0;
  }
  .row p {
    padding-bottom: 10px;
  }
</style>

<script lang="ts">
  import Explanation from "./Explanation.svelte";
  import { i18n } from "../i18n/index.svelte";
  import { hasSheets, sheetOf } from "../protocol/sheets";
  import type { LobbyState } from "../protocol/types";
  import AbsentAgents from "./AbsentAgents.svelte";
  import { useApp } from "./context";
  import { LOBBY, deskOf, leadOf, nameOf, emptiness, withoutDesk } from "./desks";
  import Face from "./Face.svelte";
  import HomeMatters from "./HomeMatters.svelte";
  import OverQuestions from "./OverQuestions.svelte";
  import Lead from "./Lead.svelte";
  import LastRow from "./LastRow.svelte";
  import Fold from "./Fold.svelte";
  import { faceLevel } from "./levels";
  import { membersOf } from "./members";
  import { listingOf } from "./order";
  import PageDialogs from "./PageDialogs.svelte";
  import OrderChoice from "./OrderChoice.svelte";
  import Panel from "./Panel.svelte";
  import { authors, hasLeft } from "./reports";
  import ResetDesk from "./ResetDesk.svelte";
  import RestoreGroup from "./RestoreGroup.svelte";
  import RoomControls from "./RoomControls.svelte";
  import { placeLink } from "./router.svelte";
  import { narrow } from "./screen";
  import Seat from "./Seat.svelte";
  import StartAgent from "./StartAgent.svelte";
  import StatusText from "./StatusText.svelte";
  import { askedBackOf } from "./waiting";
  import WaitingList from "./WaitingList.svelte";

  let { lobby }: { lobby: LobbyState } = $props();

  const app = useApp();
  const t = $derived(i18n.t);
  const teams = $derived(listingOf(app, lobby));
  const page = app.router.open();
  /** How many faces fit on a tile at full size, also on the narrowest one. */
  const faces = 4;
  const sheet = $derived(
    app.link.phase === "live" &&
      hasSheets(app.link.capabilities) &&
      app.link.capabilities.panels === "v1"
      ? sheetOf(lobby, LOBBY)
      : null,
  );
  const lobbyName = $derived(teams.lobby?.room.name ?? t.desks.waitingRoom);
  const asked = $derived(app.operator ? askedBackOf(lobby) : []);
  const unreadable = $derived(app.operator && lobby.questions.kind === "unavailable");
  /** The paper has an entry, a question that was asked back, or the line about reading. */
  const paper = $derived(teams.waiting.length > 0 || asked.length > 0 || unreadable);
  /** A link to all closed matters alone is not something in the first column. */
  const first = $derived(
    paper || (app.link.capabilities.matters === "v1" && withoutDesk(lobby).length > 0),
  );
  const roomName = (agentId: string) =>
    lobby.rooms?.rooms.find(({ id }) => id === deskOf(lobby, agentId))?.name ?? null;
</script>

<!-- Two columns in a wide window; the order in the source is that of one column. -->
<div class={["home", { first }, { waiting: paper }]}>
  {#if paper}
    <div class="waits">
      <WaitingList {lobby} items={teams.waiting} {asked} {unreadable} room={roomName} />
    </div>
  {/if}

  <div class="rest">
    {#if lobby.rooms === null}<p>{t.rooms.unknown}</p>{/if}
    {#if teams.incomplete}<p>{t.rooms.incomplete}</p>{/if}
    {#snippet heading()}
      {#if lobby.rooms !== null}<h1>{t.desks.title}</h1>{/if}
    {/snippet}
    {#snippet orders()}
      {#if lobby.rooms !== null}
        <OrderChoice of="desks" answers={teams.answers} />
        <OrderChoice of="agents" answers={teams.answers} />
      {/if}
    {/snippet}
    {#snippet conversations()}
      {#if app.operator}
        <button
          class="btn"
          data-control="conversations"
          onclick={() => page.open({ kind: "conversations" })}
        >
          {t.agentConversations.title}
        </button>
        {#if hasSheets(app.link.capabilities)}
          <button
            class="btn"
            data-control="reports"
            disabled={app.link.phase !== "live"}
            onclick={() => page.open({ kind: "reports" })}
          >
            {t.allReports.title}
          </button>
        {/if}
        <RestoreGroup {page} teams={[...teams.desks, teams.lobby]} />
      {/if}
    {/snippet}
    {#if narrow.current}
      <!-- A viewer has the orders. -->
      <Fold
        {page}
        name="list"
        label={t.desks.listFold}
        offered={lobby.rooms !== null || app.operator}
        line={heading}
      >
        <RoomControls {page} action="create" />
        {@render conversations()}
        {@render orders()}
        {#if app.operator && teams.desks.length > 0}
          <div class="ends">
            <p>{t.desks.all}</p>
            <ResetDesk roomId={null} />
          </div>
        {/if}
      </Fold>
    {:else}
      <div class="above">
        {@render heading()}
        <RoomControls {page} action="create" />
        {@render conversations()}
        <span class="orders">{@render orders()}</span>
      </div>
    {/if}
    {#if lobby.rooms !== null && teams.desks.length === 0}<p>{t.desks.none}</p>{/if}
    <ul class="tiles">
      {#each teams.desks as team (team.room.id)}
        {const lead = $derived(app.operator ? leadOf(lobby, team.room) : null)}
        {const members = $derived(membersOf(team))}
        {const drawn = $derived(Math.min(faces, team.seats.length))}
        <li class={["paper", { stopped: team.waits.stopped > 0 }]}>
          <div class="heads wall">
            {#each team.seats.slice(0, faces) as agent (agent.agentId)}
              <Face
                persona={agent.persona}
                state={agent.state}
                {agent}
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
            <p class="sub who">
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
            {#if lead !== null}
              <h3>{t.desk.lead} · {nameOf(lobby, lead)}</h3>
              {#if lobby.agents.has(lead)}
                <div class="line"><StatusText {lobby} agentId={lead} /></div>
              {/if}
            {/if}
          </div>
        </li>
      {/each}
    </ul>

    {#snippet seats(
      title: string,
      note: string | null,
      agents: typeof teams.unplaced,
      none = "",
      isLobby = false,
    )}
      <section>
        {#snippet heading()}
          <h2>{title}</h2>
        {/snippet}
        {#if isLobby && narrow.current}
          <Fold {page} name="lobby" label={t.desks.lobbyFold} offered={app.operator} line={heading}>
            <StartAgent {page} room={LOBBY} />
            {#if teams.lobby}<Lead {page} room={teams.lobby.room} />{/if}
            <div class="ends">
              <p>{title}</p>
              <ResetDesk roomId={LOBBY} />
            </div>
          </Fold>
        {:else}
          {@render heading()}
        {/if}
        {#if isLobby && teams.lobby}<Lead room={teams.lobby.room} />{/if}
        {#if note !== null}<p class="matsub">{note}</p>{/if}
        <div class="row wall">
          {#each agents as agent (agent.agentId)}
            <Seat {agent} desk={null} lobby={isLobby ? lobby : undefined} />
          {:else}
            <p>{none}</p>
          {/each}
          {#if isLobby && !narrow.current}
            <StartAgent {page} room={LOBBY} seat />
          {/if}
        </div>
      </section>
    {/snippet}

    {#if teams.lobby !== null}
      {@render seats(
        lobbyName,
        t.desks.waitingNote,
        teams.lobby.seats,
        teams.lobby.absent.length > 0 ? "" : t.desks[emptiness(teams.lobby, teams.incomplete)],
        true,
      )}
      <AbsentAgents {lobby} ids={teams.lobby.absent} desk={null} />
      {#if sheet?.kind === "ready" && (sheet.panels === null || sheet.panels?.size)}
        <div class="paper panels">
          {#if sheet.panels === null}
            <p class="sub">{t.panels.failed}</p>
          {:else}
            <p class="sub">{t.explanation.source}</p>
            <Explanation keys={["reports.unchecked"]} subject="words" />
            {#each authors(lobby, sheet.rows, sheet.panels, teams.lobby) as row (row.agentId)}
              {#if row.panel}
                <Panel
                  panel={row.panel}
                  heading="h3"
                  name={row.displayName}
                  left={hasLeft(lobby, LOBBY, row.agentId)}
                />
              {/if}
            {/each}
          {/if}
        </div>
      {/if}
      {#if !narrow.current && app.operator}
        <div class="start">
          <LastRow name={lobbyName} unnamed={teams.lobby.room.name === null}>
            <Lead {page} room={teams.lobby.room} />
            {#snippet end()}<ResetDesk roomId={LOBBY} />{/snippet}
          </LastRow>
        </div>
      {/if}
    {/if}
    {#if teams.unplaced.length > 0}
      {@render seats(t.rooms.unknownRoom, null, teams.unplaced)}
    {/if}
    {#if !narrow.current && app.operator && teams.desks.length > 0}
      <div class="start">
        <LastRow name={t.desks.all} plain>
          {#snippet end()}<ResetDesk roomId={null} />{/snippet}
        </LastRow>
      </div>
    {/if}
  </div>

  <div class="matters">
    <HomeMatters {lobby} />
    <OverQuestions {lobby} />
  </div>
</div>
<PageDialogs {page} />

<style>
  .home {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: start;
  }
  .home.first {
    grid-template-columns: minmax(0, 460px) minmax(0, 1fr);
    grid-template-rows: auto 1fr;
    column-gap: 28px;
  }
  .first .waits {
    grid-column: 1;
    grid-row: 1;
  }
  .first .matters {
    grid-column: 1;
    grid-row: 2;
  }
  .first .rest {
    grid-column: 2;
    grid-row: 1 / span 2;
  }
  .home:not(.waiting) .matters :global(section) {
    margin-top: 0;
  }
  .above {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 18px;
    align-items: center;
    margin-bottom: 12px;
  }
  h1 {
    font-size: var(--fs-statement);
  }
  .orders {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 18px;
    margin-left: auto;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 330px), 1fr));
    gap: 20px;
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
  .who {
    min-height: 2lh;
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
  .panels {
    margin-top: 12px;
    padding: 16px;
  }
  .start {
    margin-top: 12px;
  }
  section h2 {
    font-size: var(--fs-statement);
  }
  .matsub {
    color: var(--mat-sub);
    font-size: var(--fs-small);
  }
  /* The seats go on in a new row, and each row stands on an edge of the board. */
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 14px 20px;
    margin-top: 10px;
    padding: 10px 18px 0;
    overflow-x: clip;
    border-bottom: 7px solid var(--mat-edge);
    border-radius: 6px 6px 0 0;
  }
  .row > :global(*) {
    position: relative;
  }
  .row > :global(*)::after {
    position: absolute;
    right: -100vw;
    bottom: -8px;
    left: -100vw;
    height: 8px;
    background: var(--mat-edge);
    content: "";
    pointer-events: none;
  }
  .row > p::after {
    display: none;
  }
  .row p {
    padding-bottom: 10px;
  }
  @media (max-width: 900px) {
    .home.first {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: none;
    }
    .first .waits,
    .first .matters,
    .first .rest {
      grid-column: 1;
      grid-row: auto;
    }
    .home:not(.waiting) .matters :global(section) {
      margin-top: 32px;
    }
  }
  /* One row that scrolls sideways, so that ten agents take the height of three. */
  @media (max-width: 640px) {
    .row {
      flex-wrap: nowrap;
      padding: 6px 8px 0;
      overflow-x: auto;
    }
    .row > :global(*)::after {
      display: none;
    }
  }
</style>

<script lang="ts">
  import Explanation from "./Explanation.svelte";
  import { flushSync, untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import { hasSheets, sheetOf } from "../protocol/sheets";
  import type { LobbyState, Room, SheetRow } from "../protocol/types";
  import AbsentAgents from "./AbsentAgents.svelte";
  import Composer from "./Composer.svelte";
  import { useApp } from "./context";
  import CopyTeam from "./CopyTeam.svelte";
  import { contextUse, leadOf, emptiness, isPresent, nameOf, roomLabel } from "./desks";
  import Fold from "./Fold.svelte";
  import FoldButton from "./FoldButton.svelte";
  import { focusDraft, focusOn } from "./focus";
  import { CONTEXT_WARNING, stateLevel } from "./levels";
  import Lead from "./Lead.svelte";
  import LastRow from "./LastRow.svelte";
  import MatterSheet from "./MatterSheet.svelte";
  import { listingOf } from "./order";
  import type { PageState } from "./page.svelte";
  import PageDialogs from "./PageDialogs.svelte";
  import OrderChoice from "./OrderChoice.svelte";
  import Panel from "./Panel.svelte";
  import Report from "./Report.svelte";
  import { placeReports } from "./reports";
  import RoomControls from "./RoomControls.svelte";
  import ResetDesk from "./ResetDesk.svelte";
  import RestoreGroup from "./RestoreGroup.svelte";
  import { placeLink } from "./router.svelte";
  import { narrow } from "./screen";
  import Seat from "./Seat.svelte";
  import { seatMark } from "./usage-words";
  import StartAgent from "./StartAgent.svelte";
  import StatusText from "./StatusText.svelte";
  import { watchSwipes } from "./swipe";
  import { agentOf, askedBackOf } from "./waiting";
  import WaitingList from "./WaitingList.svelte";

  let { lobby, roomId }: { lobby: LobbyState; roomId: string } = $props();

  const app = useApp();
  const t = $derived(i18n.t);
  // The prop also reads the route when only the open conversation changes.
  const pageKey = $derived(roomId);
  const page = $derived.by(() => {
    void pageKey;
    return app.router.open();
  });
  const teams = $derived(listingOf(app, lobby));
  const team = $derived(teams.desks.find(({ room }) => room.id === roomId));
  const leadId = $derived(app.operator ? (team?.room.lead ?? null) : null);
  const confirmed = $derived(app.operator ? leadOf(lobby, team?.room) : null);
  const lead = $derived(team?.seats.find((agent) => agent.agentId === confirmed));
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
  const asked = $derived(
    app.operator
      ? askedBackOf(lobby).filter((q) => lobby.rooms?.memberships.get(q.agentId) === roomId)
      : [],
  );
  const paper = $derived(waiting.length > 0 || asked.length > 0);
  const id = $props.id();
  const wordsId = `${id}-lead`;
  const othersId = `${id}-others`;
  const othersOpen = $derived(page.isOpen("others"));
  const others = $derived(team?.seats.filter((agent) => agent !== lead) ?? []);
  // One row of seats at first, as many as fit the width. See docs/specs/places.md#seats-of-a-desk.
  const seats = $derived(lead ? [lead, ...others] : others);
  const seatsId = `${id}-seats`;
  let row = $state<HTMLElement>();
  let fits = $state(Infinity);
  $effect(() => {
    const box = row;
    if (!box) return;
    const measure = () => {
      const drawn = box.querySelectorAll<HTMLElement>(":scope > .place, :scope > .empty");
      const width = Math.max(0, ...[...drawn].map((seat) => seat.offsetWidth));
      if (width === 0) return;
      const gap = parseFloat(getComputedStyle(box).columnGap) || 0;
      fits = Math.max(1, Math.floor((box.clientWidth + gap) / (width + gap)));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    // At once, so that a reload finds the page at its height.
    measure();
    return () => observer.disconnect();
  });
  const folds = $derived(!narrow.current && seats.length > fits);
  const folded = $derived(folds && !page.isOpen("seats"));
  const shownSeats = $derived(folded ? seats.slice(0, fits) : seats);
  /** What the folded seats show. A seat counts in each kind that it has. */
  const alarms = $derived.by(() => {
    if (!folded) return [];
    const hidden = seats.slice(fits).map((agent) => ({
      state: stateLevel(agent.state),
      limit: seatMark(agent, app.operator)?.level,
      full: (contextUse(agent) ?? 0) >= CONTEXT_WARNING,
    }));
    const count = (has: (seat: (typeof hidden)[number]) => boolean) => hidden.filter(has).length;
    return [
      {
        level: "fault",
        words: t.desks.hiddenFault,
        count: count((seat) => seat.state === "fault" || seat.limit === "fault"),
      },
      {
        level: "stopped",
        words: t.desks.hiddenWaiting,
        count: count((seat) => seat.state === "stopped"),
      },
      { level: "away", words: t.desks.hiddenAway, count: count((seat) => seat.state === "away") },
      {
        level: "attention",
        words: t.desks.hiddenCare,
        count: count(
          (seat) => seat.state === "attention" || seat.limit === "attention" || seat.full,
        ),
      },
    ].filter((alarm) => alarm.count > 0);
  });

  // A seat with the focus that is folded away passes the focus to the button of the fold.
  let lost = false;
  $effect.pre(() => {
    const ids = new Set(shownSeats.map((agent) => agent.agentId));
    const focused = row?.querySelector(":focus")?.closest<HTMLElement>("[data-seat], .empty");
    const seat = focused?.dataset.seat;
    lost = !!focused && (seat === undefined ? folded : !ids.has(seat));
  });
  $effect(() => {
    void shownSeats;
    if (lost) document.querySelector<HTMLElement>(`[aria-controls="${seatsId}"]`)?.focus();
    lost = false;
  });
  /** Null if the server offers this person no sheets, or the connection is lost. */
  const sheet = $derived(
    app.link.phase === "live" && hasSheets(app.link.capabilities) ? sheetOf(lobby, roomId) : null,
  );
  const panels = $derived(
    sheet?.kind === "ready" && app.link.capabilities.panels === "v1" ? sheet.panels : undefined,
  );
  const reports = $derived(
    sheet?.kind === "ready"
      ? placeReports(lobby, roomId, sheet.rows, team?.seats ?? [], confirmed, panels)
      : null,
  );
  const live = $derived(app.link.phase === "live");
  // A room that cannot be asked for is not confirmed either, but is not among these rooms.
  const awaited = $derived(
    !live || (sheet?.kind === "unconfirmed" && lobby.sheets.rooms.has(roomId)),
  );
  let leadPaper = $state<HTMLElement>();
  let othersPaper = $state<HTMLElement>();
  /** The heights that these papers had, from the loss of the reports until they are back. */
  let kept = $state.raw<(string | undefined)[] | null>(null);
  /** What remains of the 5 seconds of a live connection for which they are kept. */
  let left = 0;
  let reportedRoom: string | null = null;
  // The events that keep coming must not run this again while the reports are lost.
  $effect.pre(() => {
    const lost = awaited && reportedRoom === pageKey;
    const height = (paper?: HTMLElement) => paper && `${paper.getBoundingClientRect().height}px`;
    kept = lost ? untrack(() => [height(leadPaper), height(othersPaper)]) : null;
    if (lost) left = 5000;
    else reportedRoom = sheet?.kind === "ready" ? pageKey : null;
  });
  $effect.pre(() => {
    if (!kept || !live) return;
    const since = performance.now();
    const timer = setTimeout(() => (kept = null), left);
    return () => {
      clearTimeout(timer);
      left -= performance.now() - since;
    };
  });
  const othersHere = $derived(others.length > 0 || !!reports?.apart.length);
  const othersHeight = $derived(othersHere && !othersOpen ? undefined : kept?.[1]);
  let original = $state<string | null>(null);
  let previous: string | null = null;
  let owner: PageState;
  const paused = $derived(original !== null);
  const changed = $derived(paused && team?.room.lead !== undefined && team.room.lead !== original);
  const draft = $derived(
    original && (app.workspace?.drafts.get(original) || app.workspace?.attachments.holds(original))
      ? original
      : null,
  );
  $effect.pre(() => {
    const next = leadHere ? confirmed : null;
    if (page !== owner || !app.operator || (next && next === original)) original = null;
    else if (previous && previous !== next && document.activeElement?.closest(".talk form")) {
      original = previous;
      if (heading) focusOn(heading);
    }
    owner = page;
    previous = next;
  });

  function replyTo({ agentId, revision, reportedAt }: SheetRow) {
    const workspace = app.workspace;
    if (!workspace || sheet?.kind !== "ready") return;
    const line = t.reports.reference(revision, i18n.moment(reportedAt));
    const { target } = sheet;
    flushSync(() => workspace.replyToReport(agentId, roomId, target, revision, line));
    if (agentId === confirmed) focusDraft(document.querySelector(".talk textarea"));
    else {
      workspace.reportFocus = agentId;
      location.hash = app.router.link({ agent: agentId });
    }
  }

  function write() {
    flushSync(() => (original = null));
    document.querySelector<HTMLTextAreaElement>(".talk textarea")?.focus();
  }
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

{#snippet replyButton(row: SheetRow, paused = false)}
  <button
    class="btn report-reply"
    disabled={paused ||
      ["sending", "uploading"].includes(app.workspace?.sends.get(row.agentId)?.kind ?? "")}
    onclick={() => replyTo(row)}
  >
    {t.reports.reply}
  </button>
{/snippet}

<div class="far wall">
  <div class="column">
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
      {#if lobby.rooms === null}
        <p>{t.rooms.unknown}</p>
      {:else}
        <!-- The heading of the page, for the focus after what was here is gone. -->
        <h1>{t.desk.gone}</h1>
        {#key roomId}<StartAgent {page} room={roomId} />{/key}
      {/if}
    {/if}
    <!-- Outside the desk, as the matter below. -->
    {#snippet name()}
      {#if team !== undefined}
        <h1 bind:this={heading}>{team.room.name ?? team.room.id}</h1>
      {/if}
    {/snippet}
    {#if narrow.current}
      <!-- Every one of its controls is there for one who is shown the order. -->
      <Fold {page} name="desk" label={t.desks.deskFold} offered={team !== undefined} line={name}>
        {#key roomId}<RoomControls {page} {roomId} action="rename" />{/key}
        {#key roomId}<StartAgent {page} room={roomId} />{/key}
        {#key roomId}<CopyTeam {page} {roomId} desk={teamLabel} agentIds={roster} />{/key}
        <OrderChoice of="agents" answers={teams.answers} />
        {#if app.operator}
          <div class="ends">
            <p>{teamLabel}</p>
            {#key roomId}<ResetDesk {roomId} />{/key}
            {#key roomId}<RoomControls {page} {roomId} action="remove" />{/key}
          </div>
        {/if}
      </Fold>
    {:else}
      <div class="head">
        {@render name()}
        {#key roomId}<RoomControls {page} {roomId} action="rename" />{/key}
        {#if team !== undefined}<OrderChoice of="agents" answers={teams.answers} />{/if}
      </div>
    {/if}
    {#if team !== undefined}
      <div class="seats" id={seatsId} bind:this={row}>
        {#each shownSeats as agent (agent.agentId)}
          <Seat {agent} desk={roomId} lead={agent === lead} {lobby} />
        {/each}
        {#if team.seats.length === 0 && team.absent.length === 0}
          <p>{t.desks[emptiness(team, teams.incomplete)]}</p>
        {/if}
        {#if !narrow.current && !folded}
          {#key roomId}<StartAgent {page} room={roomId} seat />{/key}
        {/if}
      </div>
    {/if}
  </div>
</div>
<div class="column board">
  {#if team !== undefined}
    {#if folds}
      <div class="more">
        <FoldButton
          {page}
          name="seats"
          label={folded ? t.desks.moreSeats(seats.length - fits) : t.desks.oneRow}
          controls={seatsId}
        >
          {#each alarms as alarm (alarm.level)}
            <span class="mark" data-level={alarm.level}>{alarm.words} {alarm.count}</span>
          {/each}
        </FoldButton>
      </div>
    {/if}
    <RestoreGroup {page} teams={[team]} />
    <AbsentAgents {lobby} ids={team.absent} desk={roomId} />
  {/if}
  <!-- In one column what waits comes first. -->
  <div class={["desk", { waiting: team !== undefined && paper }]}>
    {#if team !== undefined && paper}
      <div class="waits"><WaitingList {lobby} items={waiting} {asked} /></div>
    {/if}
    <div class={["work", { still: kept }]}>
      <!-- Outside the desk: a new connection has no rooms yet and must not end a dialog. -->
      {#key roomId}<MatterSheet {lobby} {roomId} />{/key}
      {#if team !== undefined && app.operator}
        <section class="paper" bind:this={leadPaper} style:min-height={kept?.[0]}>
          {#if panels === null}<p class="sub">{t.panels.failed}</p>{/if}
          {#if sheet !== null && sheet.kind !== "ready"}
            <p class="sub">{t.reports[sheet.kind]}</p>
          {/if}
          {#if lead !== undefined}
            {const report = $derived(reports?.lead)}
            {const panel = $derived(panels?.get(lead.agentId))}
            {#if report !== undefined}
              <h2>{t.reports.where}</h2>
              <Explanation keys={["desk.ownWords"]} subject="status" />
              <p class="sub">
                <bdi>{lead.displayName}</bdi>
                {t.reports.byLead(i18n.moment(report.reportedAt))}
              </p>
              <Report row={report} lead />
              {#if leadHere}{@render replyButton(report, paused)}{/if}
            {/if}
            {#if panel}
              {#key lead.agentId}<Panel
                  {panel}
                  name={lead.displayName}
                  heading={report ? "h3" : "h2"}
                />{/key}
            {/if}
            {const fold = $derived(`lead:${lead.agentId}`)}
            {const label = $derived(t.desk.says(lead.displayName))}
            {const showLine = $derived(!report || page.isOpen(fold))}
            <h2 class={{ below: !!report || !!panel }}>
              {#if report}
                <FoldButton {page} name={fold} {label} controls={showLine ? wordsId : undefined} />
              {:else}
                {label}
              {/if}
            </h2>
            {#if !report}<Explanation keys={["desk.ownWords"]} subject="status" />{/if}
            {#if showLine}
              <div class="words" id={wordsId}>
                <StatusText {lobby} agentId={lead.agentId} inParts />
              </div>
            {/if}
          {/if}
          <Lead room={team.room} />
          {#if !leadHere}<p>{t.desk.addressee}</p>{/if}
          <Lead {page} room={team.room} />
        </section>
      {/if}
      {#if team !== undefined}
        {#if othersHere || kept?.[1]}
          <section class="paper" bind:this={othersPaper} style:min-height={othersHeight}>
            {#if othersHere}
              <h2>
                <FoldButton
                  {page}
                  name="others"
                  label={t.desk.others}
                  controls={othersOpen ? othersId : undefined}
                />
              </h2>
              {#if othersOpen}
                <Explanation keys={["desk.ownWords"]} subject="others" control />
                <div class="others" id={othersId}>
                  <ul>
                    {#each others as agent (agent.agentId)}
                      {const report = $derived(reports?.seats.get(agent.agentId))}
                      {const panel = $derived(panels?.get(agent.agentId))}
                      <li>
                        <h3>{agent.displayName}</h3>
                        <StatusText {lobby} agentId={agent.agentId} inParts />
                        {#if report !== undefined}
                          <div class="report"><Report row={report} /></div>
                          {#if app.operator && isPresent(agent)}{@render replyButton(report)}{/if}
                        {/if}
                        {#if panel}<Panel {panel} name={agent.displayName} />{/if}
                      </li>
                    {/each}
                    {#each reports?.apart ?? [] as { row, left } (row.agentId)}
                      <li>
                        <h3><bdi>{row.displayName}</bdi></h3>
                        {#if left}<p class="left"><b>{t.reports.left}</b></p>{/if}
                        {#if row.report}<div class="alone"><Report row={row.report} /></div>{/if}
                        {#if row.panel}<Panel panel={row.panel} name={row.displayName} />{/if}
                      </li>
                    {/each}
                  </ul>
                </div>
              {/if}
            {/if}
          </section>
        {/if}

        {#if app.operator && (lead !== undefined || (paused ? changed || draft : heldBy))}
          <div class="talk paper">
            {#if paused}
              {#if changed}
                <p role="status">{t.desk.changed}</p>
              {/if}
              {#if draft}
                <a href={placeLink({ desk: roomId, agent: draft })}>
                  {t.desk.draft(nameOf(lobby, draft))}
                </a>
              {/if}
            {/if}
            {#if lead !== undefined}
              {#if leadHere}
                {#if paused}
                  <button class="btn main" onclick={write}>{t.desk.write(lead.displayName)}</button>
                {/if}
                <Composer {paused} agentId={lead.agentId} name={lead.displayName} />
              {:else}
                <p>{t.desk.leadAway(lead.displayName)}</p>
              {/if}
            {/if}
            {#if heldBy !== null && !paused}
              <a href={placeLink({ desk: roomId, agent: heldBy })}>
                {t.attach.held(nameOf(lobby, heldBy))}
              </a>
            {/if}
          </div>
        {/if}
      {/if}
      {#if !narrow.current && app.operator && team !== undefined}
        {#key roomId}
          <LastRow name={teamLabel}>
            <CopyTeam {page} {roomId} desk={teamLabel} agentIds={roster} />
            {#snippet end()}
              <ResetDesk {roomId} />
              <RoomControls {page} {roomId} action="remove" />
            {/snippet}
          </LastRow>
        {/key}
      {/if}
    </div>
  </div>
</div>
<!-- Apart from the buttons: a fold or a new connection may take those away. -->
{#key page}<PageDialogs {page} />{/key}

<style>
  .far {
    overflow-x: clip;
    border-bottom: 14px solid var(--mat-edge);
  }
  .far .column {
    padding-top: 12px;
  }
  .far p {
    padding-bottom: 12px;
  }
  nav,
  .beside {
    display: flex;
    flex-wrap: wrap;
    gap: 0 18px;
    justify-content: space-between;
  }
  nav a {
    padding: 6px 0;
    color: inherit;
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
  .seats {
    display: flex;
    flex-wrap: wrap;
    gap: 14px 20px;
  }
  .more {
    /* The button has the ground of paper on the board, and so have the marks on it. */
    --dim: var(--sub);
    display: flex;
    margin-bottom: 12px;
  }
  /* Each row stands on an edge of the board. That of the last one is on the edge of the wall. */
  .seats > :global(*) {
    position: relative;
  }
  .seats > :global(*)::after {
    position: absolute;
    right: -100vw;
    bottom: -8px;
    left: -100vw;
    height: 8px;
    background: var(--mat-edge);
    content: "";
    pointer-events: none;
  }
  .seats > p::after {
    display: none;
  }
  .board {
    padding-top: 24px;
  }
  .board > :global([data-control="restore-group"]) {
    display: block;
    margin-bottom: 8px;
  }
  .desk {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 20px 24px;
    align-items: start;
    margin-top: 6px;
  }
  .waits > :global(section) {
    margin-bottom: 0;
  }
  /* Only the two papers at the top share a row. Keep the source order for Tab. */
  @media (width > 900px) {
    .desk.waiting:has(> .work > :global(.matter)) {
      grid-template-columns: minmax(0, 1fr) min(630px, 50%);
      .waits {
        display: grid;
        grid-area: 1 / 2;
        align-self: stretch;
      }
      .work > :global(.matter) {
        grid-area: 1 / 1;
        align-self: stretch;
        align-content: start;
      }
    }
  }
  /* No anchor for the scroll position while their heights are kept, nor just after: the rows in
     them move as the reports come back. For that an empty paper stays the same element. */
  section.paper {
    transition: overflow-anchor 0.1s step-end allow-discrete;
  }
  .still > section.paper {
    overflow-anchor: none;
    transition: none;
  }
  /* Changing display here can lose the scroll anchor while typing. */
  .work {
    display: contents;
  }
  .work > :global(*) {
    grid-column: 1 / -1;
  }
  .work > :global(section) {
    margin-top: 0;
  }
  section {
    padding: 20px 26px 22px;
  }
  h2 {
    font-size: var(--fs-text);
    overflow-wrap: anywhere;
  }
  h3 {
    font-size: var(--fs-text);
  }
  .others {
    margin-top: 8px;
  }
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  p.sub > bdi {
    overflow-wrap: anywhere;
  }
  .below {
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  .report {
    margin-top: 8px;
    padding-top: 6px;
    border-top: 1px solid var(--line);
  }
  .report-reply {
    margin-top: 6px;
  }
  /* A label without a colour. */
  .left b {
    font-size: var(--fs-small);
  }
  .words {
    margin: 10px 0 18px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--line);
  }
  li {
    padding: 10px 0;
    border-top: 1px solid var(--line);
  }
  li:first-child {
    border-top: 0;
  }
  li h3 {
    overflow-wrap: anywhere;
  }
  /* The name with the time, and the rest beside them. */
  @media (width > 640px) {
    li {
      display: grid;
      grid-template-columns: minmax(0, 11em) minmax(0, 1fr);
      grid-template-rows: auto 1fr;
      column-gap: 16px;
      align-items: start;
    }
    li > :global(.when) {
      grid-column: 1;
    }
    li > :global(.said) {
      grid-column: 2;
      grid-row: 1 / span 2;
      min-width: 0;
    }
    li > .report-reply {
      grid-column: 2;
      justify-self: start;
    }
    .report,
    .alone {
      grid-column: 2;
      min-width: 0;
    }
    .alone {
      grid-row: 1 / span 2;
    }
    .left {
      grid-column: 1;
    }
  }
  .talk {
    padding: 14px 26px 16px;
    overflow-wrap: anywhere;
  }
  .talk a {
    margin-right: 10px;
    display: inline-block;
    padding: 8px 0;
    color: var(--link);
    overflow-wrap: anywhere;
  }
  @media (max-width: 900px) {
    section,
    .talk {
      padding: 16px;
    }
  }
  /* One row that scrolls sideways, so that ten agents take the height of three. */
  @media (max-width: 640px) {
    .seats {
      flex-wrap: nowrap;
      padding: 6px 6px 0;
      overflow-x: auto;
    }
    .seats > :global(*)::after {
      display: none;
    }
  }
</style>

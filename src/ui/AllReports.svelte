<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { hasSheets, sheetOf } from "../protocol/sheets";
  import { useApp } from "./context";
  import { LOBBY, leadOf, roomLabel } from "./desks";
  import Dialog from "./Dialog.svelte";
  import Explanation from "./Explanation.svelte";
  import { listingOf } from "./order";
  import Panel from "./Panel.svelte";
  import Report from "./Report.svelte";
  import { authors, hasLeft } from "./reports";
  import { placeLink } from "./router.svelte";

  /** The reports and panels of every desk, to read. See docs/specs/reports-of-all-desks.md. */
  let { onclose }: { onclose: () => void } = $props();

  const app = useApp();
  const t = $derived(i18n.t);
  const lobby = $derived(app.link.phase === "live" ? app.link.lobby : null);
  // A new connection can come without sheets.
  $effect(() => {
    if (app.link.phase === "live" && !hasSheets(app.link.capabilities)) onclose();
  });

  const sections = $derived.by(() => {
    if (lobby === null) return [];
    const { desks, lobby: waiting } = listingOf(app, lobby);
    return [...desks, ...(waiting === null ? [] : [waiting])].map((team) => {
      const { room } = team;
      const sheet = sheetOf(lobby, room.id);
      const isReady = sheet.kind === "ready";
      const panels = isReady && app.link.capabilities.panels === "v1" ? sheet.panels : undefined;
      const rows = isReady ? authors(lobby, sheet.rows, panels, team) : [];
      const lead = leadOf(lobby, room);
      const matters = lobby.matters.kind === "known" ? lobby.matters : null;
      const open = matters?.open.find(({ roomId }) => roomId === room.id);
      return {
        room,
        lead,
        rows: [
          ...rows.filter((r) => r.agentId === lead),
          ...rows.filter((r) => r.agentId !== lead),
        ],
        kind: sheet.kind,
        failed: panels === null,
        // A row that was left out could have been the matter of this room.
        matter: open?.title ?? (matters?.incomplete === false ? t.allReports.noMatter : null),
      };
    });
  });

  /** What holds for every desk is said once. */
  const common = $derived.by(() => {
    if (lobby === null) return t.connection.waiting;
    const kind = sections[0]?.kind ?? "unconfirmed";
    const isCommon = kind !== "ready" && sections.every((section) => section.kind === kind);
    return isCommon ? t.reports[kind] : null;
  });
</script>

<Dialog title={t.allReports.title} light focusTitle {onclose}>
  <p role="status">{common ?? ""}</p>
  {#if common === null}
    <div>
      <p class="sub">{t.explanation.source}</p>
      <Explanation keys={["reports.unchecked"]} subject="words" />
    </div>
    {#each sections as { room, lead, rows, kind, failed, matter } (room.id)}
      {const name = $derived(roomLabel(room, t.desks.waitingRoom, lobby?.rooms?.rooms))}
      <section>
        <h3>
          {#if room.id === LOBBY}{name}{:else}<a href={placeLink({ desk: room.id })}>{name}</a>{/if}
        </h3>
        {#if matter !== null}<p class="sub"><bdi>{matter}</bdi></p>{/if}
        {#if failed}<p>{t.panels.failed}</p>{/if}
        {#if kind !== "ready"}
          <p>{t.reports[kind]}</p>
        {:else if rows.length === 0 && !failed}
          <p>{t.allReports.none}</p>
        {/if}
        <ul>
          {#each rows as { agentId, displayName, report, panel } (agentId)}
            <li>
              <h4>
                <bdi>{displayName}</bdi>{agentId === lead ? ` · ${t.desk.lead}` : ""}
              </h4>
              {#if hasLeft(lobby!, room.id, agentId)}<p><b>{t.reports.left}</b></p>{/if}
              {#if report}<Report row={report} />{/if}
              {#if panel}<Panel {panel} name={displayName} heading="h5" />{/if}
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  {/if}
  <div class="end"><button class="btn" onclick={onclose}>{t.agent.close}</button></div>
</Dialog>

<style>
  section {
    min-width: 0;
    padding-top: 12px;
    border-top: 2px solid var(--line);
    overflow-wrap: anywhere;
  }
  h3,
  h4 {
    margin: 0;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    padding: 10px 0;
  }
  li + li {
    border-top: 1px solid var(--line);
  }
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  .end {
    display: flex;
    justify-content: flex-end;
  }
</style>

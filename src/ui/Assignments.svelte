<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Assignments, WorkCell } from "../protocol/panels";
  import { now } from "./clock.svelte";
  import { useApp } from "./context";
  import { listedName, personaOf } from "./desks";
  import Face from "./Face.svelte";

  /** Which agent has which work, and since when its stages are so; see docs/specs/assignments.md. */
  let { part, title }: { part: Assignments; title: string } = $props();

  const app = useApp();
  const lobby = $derived(app.link.lobby);
  const t = $derived(i18n.t.panels);
  /** One zone for all that is drawn here. It and the year wait for the clock to look again. */
  const zone = $derived((now(), i18n.deviceZone()));
  const year = $derived(i18n.year(now(), zone));
  /** The sign in the disc or ring of each state. */
  const SIGNS = {
    done: "M6.5 12.5l3.7 3.8 7.3-8",
    active: "M9.5 7.2v9.6l7.6-4.8z",
    stopped: "M5.4 5.4l13.2 13.2",
    skipped: "M7 7.5l4.6 4.5L7 16.5m5.4-9l4.6 4.5-4.6 4.5",
  };
  type Sign = keyof typeof SIGNS;
  const sources = $derived(
    part.rows.flatMap(({ cells }) => cells.map((c) => (c && "at" in c ? c.source : null))),
  );
  /** A `clientWidth` is a whole number. */
  let box = $state.raw<DOMRectReadOnly>();
  const wide = $derived((box?.width ?? 0) >= 300 + 130 * part.stages.length);
</script>

{#snippet mark(state: Sign)}
  <svg class={state} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="10.2" />
    <path d={SIGNS[state]} />
  </svg>
{/snippet}

{#snippet stage(cell: WorkCell)}
  <div class="stage">
    {#if cell === null}
      <span aria-hidden="true">—</span><span class="unseen">{t.planned}</span>
    {:else}
      {@render mark(cell.state)}
      <div>
        <strong>{t[cell.state]}</strong>
        {#if "at" in cell}
          <time datetime={cell.at}>
            <span>{i18n.shortDay(cell.at, zone, year)}</span>
            <span>{i18n.time(cell.at, zone)}</span>
          </time>
          {#if cell.source === "author"}<span>{t.author}</span>{/if}
        {:else}
          <bdi>{cell.reason}</bdi>
        {/if}
      </div>
    {/if}
  </div>
{/snippet}

{#snippet agent(id: string | null)}
  {const name = $derived(id !== null && lobby ? listedName(lobby, id) : null)}
  <div class="agent">
    {#if id !== null && lobby && name !== null}
      <!-- Never the state of the agent: the panel says nothing about who works now. -->
      <div class="face"><Face persona={personaOf(lobby, id)} state="idle" height={34} /></div>
    {/if}
    <bdi>{name ?? id ?? t.nobody}</bdi>
  </div>
{/snippet}

<!-- Measured at once too: another form later would move the page. -->
<div
  class="part"
  bind:contentRect={box}
  {@attach (place) => void (box = place.getBoundingClientRect())}
>
  {#if wide}
    <table aria-label={title}>
      <thead>
        <tr>
          <th scope="col">{t.work}</th>
          <th scope="col">{t.agent}</th>
          {#each part.stages as { key, name } (key)}<th scope="col"><bdi>{name}</bdi></th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each part.rows as row (row.key)}
          <tr>
            <th scope="row"><bdi class="work">{row.title}</bdi></th>
            <td>{@render agent(row.agent_id)}</td>
            {#each row.cells as cell}<td>{@render stage(cell)}</td>{/each}
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <ul aria-label={title}>
      {#each part.rows as row (row.key)}
        <li>
          <strong><bdi>{row.title}</bdi></strong>
          <span class="unseen">{t.agent}</span>
          {@render agent(row.agent_id)}
          <dl>
            {#each part.stages as { key, name }, index (key)}
              <div>
                <dt><bdi>{name}</bdi></dt>
                <dd>{@render stage(row.cells[index]!)}</dd>
              </div>
            {/each}
          </dl>
        </li>
      {/each}
    </ul>
  {/if}
  <!-- Only for the eye: each cell says its state in words. -->
  <p class="key" aria-hidden="true">
    {#each Object.keys(SIGNS) as Sign[] as state}
      <span>{@render mark(state)}{t[state]}</span>
    {/each}
    <span>— {t.planned}</span>
  </p>
  {#if sources.some((source) => source)}<p>{t.times(i18n.zone(zone))}</p>{/if}
  {#if sources.includes("author")}<p>{t.authorNote}</p>{/if}
</div>

<style>
  .part,
  p {
    margin-top: 6px;
    line-height: 1.4;
  }
  table {
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
  }
  th,
  td {
    width: 130px;
    padding: 9px 8px;
    border-bottom: 1px solid var(--line);
    text-align: start;
    vertical-align: top;
  }
  th:first-child {
    width: 175px;
  }
  th:nth-child(2) {
    width: 125px;
  }
  thead th {
    border-bottom-width: 2px;
  }
  thead th,
  dt,
  .stage,
  p {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  strong {
    display: block;
    color: var(--ink);
  }
  bdi {
    display: block;
    overflow: clip;
    white-space: pre-wrap;
  }
  /* One line stands in the middle of the picture, and of the two lines of a stage. */
  .work,
  .agent,
  .stage {
    min-height: 40px;
  }
  .agent,
  .stage {
    display: flex;
    gap: 8px;
  }
  .work,
  .agent > bdi,
  .stage > span {
    align-content: center;
  }
  /* A line can end between them. */
  time span,
  time + span {
    display: inline-block;
  }
  .face {
    flex: none;
    width: 28px;
    margin-top: 3px;
  }
  li {
    padding: 12px 0;
    border-bottom: 1px solid var(--line);
  }
  dl {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px 10px;
    margin: 6px 0 0;
  }
  dt {
    font-weight: 700;
  }
  dd {
    margin: 0;
  }
  .key span {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    margin-inline-end: 14px;
    vertical-align: top;
  }
  svg {
    flex: none;
    width: 22px;
    height: 22px;
    margin-top: 9px;
    fill: none;
    stroke: var(--sign);
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .key svg {
    width: 18px;
    height: 18px;
    margin: 0;
  }
  .done {
    color: var(--done);
  }
  .skipped {
    color: var(--skip);
  }
  circle {
    fill: currentcolor;
    stroke: currentcolor;
    stroke-width: 1.4;
  }
  .active circle {
    fill: var(--warn);
    stroke: var(--warn-edge);
  }
  .active path {
    fill: var(--warn-ink);
    stroke: none;
  }
  .stopped * {
    fill: none;
    stroke: var(--stop);
    stroke-width: 2.8;
  }
</style>

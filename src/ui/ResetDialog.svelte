<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import type { Changes } from "../changes.svelte";
  import { i18n } from "../i18n/index.svelte";
  import { DeskReset, type ResetRow } from "../resetting.svelte";
  import { useApp } from "./context";
  import { labelsOf, leadOf, roomLabel } from "./desks";
  import Dialog from "./Dialog.svelte";
  import Face from "./Face.svelte";
  import { stateLevel } from "./levels";
  import { listingOf } from "./order";

  /**
   * Closes the conversations inside a desk, or with null all those among agents, and gives
   * the agents new sessions.
   */
  let { roomId, changes }: { roomId: string | null; changes: Changes } = $props();

  const app = useApp();
  const t = $derived(i18n.t.deskReset);
  // The desk and its name are those that the dialog was opened for.
  const of = untrack(() => roomId);
  const names = untrack(() => {
    const rooms = app.link.lobby?.rooms?.rooms ?? [];
    return new Map(rooms.map((r) => [r.id, roomLabel(r, i18n.t.desks.waitingRoom, rooms)]));
  });
  const nameOfDesk = (id: string) => names.get(id) ?? id;

  /** At each desk the lead first, then the others, as they sit there. */
  function seats(): string[] {
    const { desks, lobby: waiting } = listingOf(app, app.link.lobby!);
    const teams = [...desks, ...(waiting === null ? [] : [waiting])];
    return teams
      .filter(({ room }) => of === null || room.id === of)
      .flatMap((team) => {
        const ids = team.seats.map(({ agentId }) => agentId);
        return [...ids.filter(isLead), ...ids.filter((id) => !isLead(id))];
      });
  }

  const lobby = $derived(app.link.lobby);
  const rooms = $derived(lobby?.rooms?.rooms ?? []);
  const leads = $derived(new Set(lobby && rooms.map((room) => leadOf(lobby, room))));
  const isLead = (id: string) => leads.has(id);
  const reset = new DeskReset(of, {
    link: () => app.link,
    channel: () => app.channel(),
    operator: () => app.operator,
    seats,
    afterReset: (agentId) => app.launches?.afterReset(agentId),
  });
  $effect(() => reset.observe());
  $effect(() => untrack(() => void reset.load()));
  onDestroy(() => reset.end());

  /** The rows under the name of their desk. One desk is named in the heading. */
  const groups = $derived(
    of === null
      ? [...new Set(reset.rows.map((row) => row.roomId))].map((id) => ({
          name: nameOfDesk(id),
          rows: reset.rows.filter((row) => row.roomId === id),
        }))
      : [{ name: null, rows: reset.rows }],
  );
  const taken = $derived(reset.rows.filter((row) => row.taken).length);
  const label = $derived(labelsOf(lobby, reset.names));
  const listed = (ids: readonly string[] = []) => ids.map(label).join(", ");
  const leftOut = $derived(listed(reset.targets?.leftOut));
  const stay = $derived(reset.targets?.stay?.length ?? 0);

  const unasked = $derived({
    conversations: (reset.targets?.conversations.length ?? 0) - reset.closed - reset.unconfirmed,
    names: listed(
      reset.rows
        .filter(({ taken, answer }) => taken && answer === null)
        .map(({ agentId }) => agentId),
    ),
  });

  /**
   * The lines below a row. The acceptance of the request and what is seen of the resets of
   * the agent are said apart, since a reset is not known to be the one that was asked for.
   */
  function told({ answer, run, taken }: ResetRow): string[] {
    if (answer === null) return reset.phase === "over" && taken ? [t.notAsked] : [];
    if (answer.kind === "refused") return [t.refused(i18n.reason(answer.reason))];
    if (answer.kind !== "ok") return [t[answer.kind]];
    const end = run?.end ?? null;
    const lines = [t.accepted];
    if (run !== null && end === null) lines.push(t.seen(t.running));
    if (end !== null) {
      const how = end.failure === null ? t.complete : t.failed(i18n.reason(end.failure));
      lines.push(t.seen(how));
    }
    if (end === null && !reset.live()) lines.push(t.endUnknown);
    return lines;
  }

  function close(): void {
    if (reset.reconnectDue()) app.reconnect();
    changes.closeReset();
  }
</script>

<Dialog
  title={of === null ? t.titleAll : t.title(nameOfDesk(of))}
  busy={reset.phase === "running"}
  band="gone"
  onclose={close}
>
  {#if reset.phase === "asking"}
    <p role="status">{t.asking}</p>
  {:else if reset.phase === "none"}
    <p role="alert"><strong>{t.noTargets}</strong></p>
  {:else}
    {const count = $derived(reset.targets!.conversations.length)}
    {#if of !== null && reset.phase !== "over"}
      <p>{t.conversations(count)}</p>
    {:else if reset.phase === "ready"}
      <p>{t.amount(reset.deskCount, reset.rows.length, count)}</p>
      {#if leftOut !== ""}<p>{t.leftOut(leftOut)}</p>{/if}
      {#if stay > 0}<p>{t.stay(stay)}</p>{/if}
    {:else if reset.phase === "running"}
      <p>{t.closed(reset.closed)}</p>
    {/if}
    {#each groups as group (of === null ? group.rows[0]?.roomId : "single")}
      {#if group.name !== null}<h3>{group.name}</h3>{/if}
      <ul class="rows">
        {#each group.rows as row (row.agentId)}
          {const agent = $derived(app.link.lobby?.agents.get(row.agentId))}
          {const said = $derived(told(row))}
          <li>
            <label>
              <input
                type="checkbox"
                disabled={reset.phase !== "ready" || reset.renamed}
                bind:checked={row.taken}
              />
              <Face
                persona={row.persona}
                state={agent?.state ?? "disconnected"}
                {agent}
                height={40}
              />
              <span class="who">
                {label(row.agentId)}{isLead(row.agentId) ? ` · ${i18n.t.desk.lead}` : ""}
                {#if agent !== undefined}
                  <span class="mark" data-level={stateLevel(agent.state)}>
                    {i18n.t.states[agent.state] ?? agent.state}
                  </span>
                {/if}
              </span>
            </label>
            {#if said.length > 0}
              <div role="status">
                {#each said as line (line)}<p>{line}</p>{/each}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/each}
    {#if reset.phase === "ready"}
      <ul class="notes">
        <li>{t.forgets}</li>
        <li>{t.atWork}</li>
        <li>{t.noWayBack}</li>
        {#if of !== null}
          <li>{t.checkedOnce}</li>
        {:else if count > 0}
          <li>{t.alsoLeftOut(count)}</li>
        {/if}
      </ul>
      {#if reset.stop() !== null || reset.renamed}
        <p role="alert"><strong>{reset.renamed ? t.renamed : t.reopen}</strong></p>
      {/if}
    {:else if reset.phase === "over"}
      <div role="status">
        <p>{t.closed(reset.closed)}</p>
        <p>{t.unconfirmed(reset.unconfirmed)}</p>
        {#if reset.stopped !== null}
          <p><strong>{t.stops[reset.stopped]}</strong></p>
          <p>{t.unasked(unasked.conversations, unasked.names)}</p>
        {/if}
        {#if reset.since !== null && reset.since.conversations + reset.since.agents.length > 0}
          <p>{t.since(reset.since.conversations, listed(reset.since.agents))}</p>
        {/if}
      </div>
    {/if}
  {/if}
  <div class="actions">
    <button class="btn" disabled={reset.phase === "running"} onclick={close}>
      {reset.phase === "over" || reset.phase === "none" ? t.close : i18n.t.matters.cancel}
    </button>
    {#if reset.phase === "ready"}
      <button class="btn main gone" disabled={!reset.canReset} onclick={() => void reset.run()}>
        {of === null ? t.goAll(taken, reset.targets!.conversations.length) : t.go}
      </button>
    {/if}
  </div>
</Dialog>

<style>
  ul {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  h3 {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .rows li {
    padding-top: 8px;
    border-top: 1px solid var(--line);
  }
  .notes {
    padding-left: 20px;
    list-style: disc;
  }
  label {
    display: flex;
    gap: 10px;
    align-items: center;
    min-height: 40px;
  }
  input {
    flex: none;
    width: 20px;
    height: 20px;
  }
  .who {
    flex: 1;
    min-width: 0;
    font-weight: 700;
    overflow-wrap: anywhere;
  }
  .who .mark {
    display: flex;
    width: fit-content;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: flex-end;
  }
</style>

<script lang="ts">
  import { untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { Room } from "../protocol/types";
  import { useApp } from "./context";
  import { byName, listedName, member, nameOf } from "./desks";
  import Dialog from "./Dialog.svelte";
  import Lead from "./Lead.svelte";

  let { room, desk, onclose }: { room: Room; desk: string; onclose: () => void } = $props();
  const app = useApp();
  const t = $derived(i18n.t.desk);
  const lobby = $derived(app.link.lobby);
  const current = $derived(lobby?.rooms?.rooms.find((r) => r.id === room.id));
  const choices = $derived.by(() => {
    if (!lobby?.rooms) return [];
    const rows = [];
    for (const agentId of lobby.rooms.memberships.keys()) {
      if (member(lobby, room.id, agentId))
        rows.push({ agentId, displayName: nameOf(lobby, agentId) });
    }
    return rows.sort(byName);
  });
  const initial = untrack(() => room.lead ?? null);
  let choice = $state(initial);
  let busy = $state(false);
  let error = $state<string | null>(null);
  const valid = $derived(choice === null || choices.some((row) => row.agentId === choice));
  /** Of one who cannot be chosen now, for example after a move to another desk. */
  const chosenName = $derived(choice !== null && lobby ? listedName(lobby, choice) : null);
  const ready = $derived(
    valid && !busy && app.operator && app.link.phase === "live" && current?.lead !== undefined,
  );

  async function save() {
    const changes = app.changes;
    if (!ready || !changes) return;
    busy = true;
    error = null;
    const body = { room_id: room.id, agent_id: choice };
    const label = choice && lobby ? `${nameOf(lobby, choice)} (${choice})` : null;
    const note = { kind: "lead", desk, choice: label } as const;
    const result = await changes.send("set_room_representative", body, note);
    if (changes !== app.changes) return;
    if (result.kind !== "refused") return onclose();
    busy = false;
    error = result.reason;
  }
</script>

<Dialog title={t.chooseLead(desk)} {busy} light={initial === choice} {onclose}>
  <p>{t.leadNote}</p>
  <div role="status">
    {#if current?.lead !== initial}
      <strong>{t.current}</strong>
      {#if current}<Lead room={current} />{:else}{lobby?.rooms ? t.gone : i18n.t.rooms.unknown}{/if}
    {/if}
  </div>
  <div {@attach (list) => list.querySelector(":checked:enabled")?.setAttribute("autofocus", "")}>
    {#if !valid}
      <label>
        <input type="radio" name="lead" checked disabled />
        {#if chosenName === null}
          {t.unverified} ({choice})
        {:else}
          <span><bdi>{chosenName}</bdi> (<bdi>{choice}</bdi>) · {t.unverified}</span>
        {/if}
      </label>
    {/if}
    <label>
      <input type="radio" name="lead" disabled={busy} value={null} bind:group={choice} />{t.noLead}
    </label>
    {#each choices as { agentId, displayName } (agentId)}
      <label>
        <input type="radio" name="lead" disabled={busy} value={agentId} bind:group={choice} />
        <span><bdi>{displayName}</bdi> (<bdi>{agentId}</bdi>)</span>
      </label>
    {/each}
  </div>
  {#if error !== null}<p role="alert">{i18n.reason(error)}</p>{/if}
  <div class="actions">
    <button class="btn" disabled={busy} onclick={onclose}>{i18n.t.matters.cancel}</button>
    <button class="btn main" disabled={!ready} onclick={save}>{i18n.t.matters.save}</button>
  </div>
</Dialog>

<style>
  .actions,
  label {
    display: flex;
    align-items: center;
    min-height: 40px;
    gap: 10px;
    overflow-wrap: anywhere;
  }
  .actions {
    justify-content: flex-end;
    flex-wrap: wrap;
  }
</style>

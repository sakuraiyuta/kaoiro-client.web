<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { i18n } from "../i18n/index.svelte";
  import { connected, type Skip } from "../launches.svelte";
  import { useApp } from "./context";
  import { member, roomLabel } from "./desks";
  import Dialog from "./Dialog.svelte";
  import { hostOf } from "./launch";
  import type { Asked } from "./page.svelte";

  type Rows = Extract<Asked, { kind: "restore" }>["rows"];
  let { rows, onclose }: { rows: Rows; onclose: () => void } = $props();
  const app = useApp();
  const t = $derived(i18n.t.launch);
  const desk = untrack(() => app.router.place.desk);
  const launches = untrack(() => app.launches!);
  const omitted = new SvelteSet(
    untrack(() => rows.filter((r) => why(r.id) === "openStart").map((r) => r.id)),
  );
  const asked = new SvelteSet<string>();
  let confirmed = $state(0);
  const busy = $derived(confirmed > 0);
  let stop: (() => void) | undefined;
  onDestroy(() => stop?.());
  $effect(() => {
    if (app.launches !== launches || app.router.place.agent !== null) onclose();
  });

  function why(id: string): Skip | "connected" | null {
    const { lobby, phase } = app.link;
    const note = launches.notes.find((n) => n.agentId === id);
    if (note?.action === "start" && !note.arrived) return "openStart";
    if (!lobby || phase !== "live") return "unsure";
    if (lobby.deleted.has(id)) return "deleted";
    const online = connected(lobby, id);
    if (online) return "connected";
    const room = lobby.rooms?.memberships.get(id);
    const known = lobby.rooms?.rooms.some((r) => r.id === room);
    if (!room || !known || !member(lobby, room, id) || online === null) return "unsure";
    if (desk !== null && desk !== room) return "moved";
    if (!launches.canAsk(id)) return note?.reply === "unconfirmed" ? "unknownReply" : "previous";
    if (launches.waitOf(id) !== null) return "previous";
    const hosts = lobby.hosts;
    if (!hosts?.hosts.has(hostOf(id))) return !hosts || hosts.incomplete ? "hostUnknown" : "noHost";
    return null;
  }

  const choices = $derived(rows.map((row) => ({ ...row, reason: why(row.id) })));
  const chosen = $derived(choices.filter((row) => !omitted.has(row.id)));
  const count = $derived(chosen.filter((row) => !row.reason).length);

  async function send() {
    const channel = app.channel();
    if (!channel || busy || !count || launches !== app.launches || !app.operator) return;
    confirmed = count;
    launches.announcement = null;
    const group = Symbol();
    const queue = chosen.values();
    // Drain the same iterator on close, before a new request can replace any of these rows.
    stop = () => {
      if (launches !== app.launches || !app.operator) return;
      for (const { id, name, reason } of queue) {
        if (reason !== "connected") launches.skip(group, id, name, reason ?? "skipped");
      }
      launches.observe();
      launches.announcement = "stoppedGroup";
      stop = undefined;
    };
    for (const { id, name, reason } of queue) {
      const skip = reason ?? why(id);
      if (skip) {
        if (skip !== "connected") launches.skip(group, id, name, skip);
        continue;
      }
      asked.add(id);
      const result = await launches.ask("restore", id, hostOf(id), group);
      if (!stop || launches !== app.launches || !app.operator) return;
      const forbidden = result?.kind === "refused" && result.reason === "forbidden";
      const left = !channel.current() || app.router.place.desk !== desk;
      if (!result || result.kind === "unconfirmed" || forbidden || left) {
        stop();
        return onclose();
      }
    }
    launches.observe();
    launches.announcement = "sentGroup";
    stop = undefined;
    onclose();
  }
</script>

<Dialog title={desk === null ? t.across : t.atDesk} focusTitle {onclose}>
  <p>{t.restoreHint}</p>
  {#each choices as { id, name, reason, room }, i (id)}
    {#if room !== rows[i - 1]?.room}
      <h3>{roomLabel(room, i18n.t.desks.waitingRoom, app.link.lobby?.rooms?.rooms)}</h3>
    {/if}
    {const blocked = $derived(busy || !!reason)}
    {const wait = $derived(launches.waitOf(id))}
    <label>
      <input
        type="checkbox"
        aria-disabled={blocked}
        checked={asked.has(id) || (!reason && !omitted.has(id))}
        onclick={(event) => {
          if (blocked) event.preventDefault();
          else if (!omitted.delete(id)) omitted.add(id);
        }}
      />
      <span>
        {name}{rows.some((r) => r.name === name && r.id !== id) ? ` (${id})` : ""}
        {#if asked.has(id)}
          · {t.asked}{:else if reason}
          · {reason !== "previous" || wait === null
            ? t[reason]
            : wait === "restart"
              ? t.restart.wait
              : t.restoreWait}{/if}
      </span>
    </label>
  {/each}
  {#if busy}<p>{t.sendingGroup}</p>{/if}
  <div class="actions">
    <button class="btn" onclick={onclose}>
      {busy ? i18n.t.agent.close : i18n.t.matters.cancel}
    </button>
    <button class="btn main" disabled={busy || !count} onclick={send}>
      {t.selected(confirmed || count)}
    </button>
  </div>
</Dialog>

<style>
  .actions,
  label {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 40px;
    overflow-wrap: anywhere;
  }
  .actions {
    justify-content: flex-end;
    flex-wrap: wrap;
  }
  input[aria-disabled="true"]:not(:focus-visible) {
    opacity: 0.5;
  }
  input {
    flex: none;
    width: 20px;
    height: 20px;
  }
</style>

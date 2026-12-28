<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState, Matter } from "../protocol/types";
  import CloseMatter from "./CloseMatter.svelte";
  import ClosedMatters from "./ClosedMatters.svelte";
  import { useApp } from "./context";
  import { LOBBY } from "./desks";
  import { normalGoal } from "./limits";
  import Markdown from "./Markdown.svelte";
  import TitleForm from "./TitleForm.svelte";

  /** The matter of a desk. Shown only to those the server tells about matters. */
  let {
    lobby,
    roomId,
    onreset,
  }: { lobby: LobbyState; roomId: string; onreset: (roomId: string) => void } = $props();

  const app = useApp();
  const t = $derived(i18n.t.matters);
  const live = $derived(app.link.phase === "live");
  const current = $derived(
    lobby.matters.kind === "known"
      ? lobby.matters.open.find((matter) => matter.roomId === roomId)
      : undefined,
  );
  /** The room to open a matter in, or the matter as it was when editing began. */
  let form = $state.raw<{ roomId: string } | { matter: Matter } | null>(null);
  let closedShown = $state(false);
  // Without a list of rooms the desk is not known to be gone.
  const onDesk = $derived(
    lobby.rooms === null ||
      (roomId !== LOBBY && lobby.rooms.rooms.some((room) => room.id === roomId)),
  );

  function open(title: string, goal: string) {
    const text = normalGoal(goal);
    const body = { room_id: roomId, title, ...(text && { goal: text }) };
    const note = { kind: "matter", roomId, tried: `${title}\n${text}`.trim() } as const;
    return app.changes?.send("open_matter", body, note) ?? null;
  }

  function update(matter: Matter, title: string, goal: string) {
    const text = normalGoal(goal);
    const changes = {
      ...(title !== matter.title && { title }),
      ...(text !== (matter.goal ?? "") && { goal: text }),
    };
    if (Object.keys(changes).length === 0) return null;
    const note = { kind: "matter", roomId, tried: `${title}\n${text}`.trim() } as const;
    return app.changes?.send("update_matter", { matter_id: matter.id, ...changes }, note) ?? null;
  }
</script>

{#if app.link.capabilities.matters === "v1" && onDesk}
  <section class="paper">
    {#if lobby.matters.kind === "unknown"}
      <p>{t.unknown}</p>
    {:else if lobby.matters.kind === "unavailable"}
      <p>{t.unavailable}</p>
    {:else}
      {#if current === undefined}
        <p>{t.none}</p>
        <button class="btn" disabled={!live} onclick={() => (form = { roomId })}>{t.open}</button>
      {:else}
        <h2>{current.title}</h2>
        <p class="sub">{t.opened(i18n.date(current.openedAt))}</p>
        {#if current.goal !== null}<div class="goal"><Markdown text={current.goal} /></div>{/if}
        <div class="actions">
          <button class="btn" disabled={!live} onclick={() => (form = { matter: current })}>
            {t.edit}
          </button>
          <CloseMatter
            matter={current}
            onreset={app.operator && lobby.rooms !== null ? onreset : undefined}
          />
        </div>
      {/if}
      <button class="link" aria-expanded={closedShown} onclick={() => (closedShown = !closedShown)}>
        {t.closedHere}
      </button>
      {#if closedShown}<ClosedMatters {roomId} />{/if}
    {/if}
  </section>
{/if}

{#if form !== null && "matter" in form}
  {const editing = $derived(form.matter)}
  <TitleForm
    heading={t.edit}
    label={t.titleLabel}
    action={t.save}
    name={editing.title}
    goal={editing.goal ?? ""}
    send={(title, goal) => update(editing, title, goal)}
    blocked={lobby.matters.kind !== "known"}
    onclose={() => (form = null)}
  />
{:else if form !== null && form.roomId === roomId}
  <TitleForm
    heading={t.open}
    label={t.titleLabel}
    action={t.open}
    goal=""
    send={open}
    blocked={lobby.matters.kind !== "known"}
    onclose={() => (form = null)}
  />
{/if}

<style>
  section {
    display: grid;
    gap: 8px;
    justify-items: start;
    margin-top: 16px;
    padding: 16px 26px 18px;
  }
  h2 {
    font-size: 19px;
    overflow-wrap: anywhere;
  }
  .sub {
    color: var(--sub);
    font-size: 13px;
  }
  .goal {
    max-width: 100%;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  @media (max-width: 900px) {
    section {
      padding: 16px;
    }
  }
</style>

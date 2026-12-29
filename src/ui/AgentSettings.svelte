<script lang="ts">
  import { onDestroy, tick } from "svelte";
  import { movedNote } from "../changes.svelte";
  import { i18n } from "../i18n/index.svelte";
  import { connected } from "../launches.svelte";
  import { isResetting } from "../protocol/lobby";
  import type { LobbyState, Room } from "../protocol/types";
  import { useApp } from "./context";
  import AgentFacts from "./AgentFacts.svelte";
  import AgentPermission from "./AgentPermission.svelte";
  import Dialog from "./Dialog.svelte";
  import { isPresent, modelOf, nameOf, personaOf, roomLabel } from "./desks";
  import EndAgent from "./EndAgent.svelte";
  import { focusOn } from "./focus";
  import LaunchNotes from "./LaunchNotes.svelte";
  import Notes from "./Notes.svelte";
  import PreviewConfirm from "./PreviewConfirm.svelte";
  import RenameAgent from "./RenameAgent.svelte";
  import { narrow } from "./screen";
  import { currentEffort, effortChoices, modelChoices, resetModes, switchError } from "./settings";
  import type { ResetMode } from "./settings";

  /** Room, model, effort and session of one agent. */
  let { lobby, agentId }: { lobby: LobbyState; agentId: string } = $props();

  const app = useApp();
  const t = $derived(i18n.t.settings);
  const id = $props.id();
  const live = $derived(app.link.phase === "live");
  const agent = $derived(lobby.agents.get(agentId));
  const present = $derived(agent !== undefined && isPresent(agent) ? agent : null);
  const name = $derived(nameOf(lobby, agentId));
  const known = $derived(personaOf(lobby, agentId) !== null);

  // Room
  const rooms = $derived(lobby.rooms);
  const roomId = $derived(rooms?.memberships.get(agentId) ?? null);
  const room = $derived(rooms?.rooms.find((other) => other.id === roomId) ?? null);
  const others = $derived(rooms?.rooms.filter((other) => other.id !== roomId) ?? []);
  let target = $state<string | null>(null);
  let moving = $state.raw<Room | null>(null);
  const label = (of: Room) => roomLabel(of, i18n.t.desks.waitingRoom, rooms?.rooms);
  /** The label that the room has now, or the one it had if it is gone. */
  const labelNow = (of: Room) => label(rooms?.rooms.find(({ id }) => id === of.id) ?? of);

  function askMove(): void {
    const chosen = others.find((other) => other.id === target);
    if (chosen) moving = chosen;
  }

  async function move(to: string) {
    const note = { kind: "membership", agentId } as const;
    const body = { agent_id: agentId, room_id: to };
    // The answer belongs to this login, also when it comes during the next one.
    const { changes } = app;
    const outcome = await changes?.send("move_agent", body, note);
    if (outcome?.kind === "done") {
      changes?.add(movedNote(agentId, outcome.reply));
      target = null;
    }
    return outcome;
  }

  // Model and effort
  const models = $derived(present === null ? [] : modelChoices(present));
  const efforts = $derived(present === null ? [] : effortChoices(present));
  const model = $derived(present === null ? null : modelOf(present));
  const effort = $derived(present === null ? null : currentEffort(present));
  let chosenModel = $state<string | null>(null);
  let chosenEffort = $state<string | null>(null);
  let sent = $state<{ refused: string | null } | null>(null);
  let sending = $state(false);

  async function change(setting: "model" | "effort", value: string): Promise<void> {
    if (sending) return;
    sending = true;
    sent = null;
    const body = { agent_id: agentId, [setting]: value };
    const note = { kind: "setting", agentId, setting } as const;
    const outcome = await app.changes?.send(`set_${setting}`, body, note);
    sending = false;
    if (outcome === undefined) return;
    if (outcome.kind !== "unconfirmed") {
      sent = { refused: outcome.kind === "refused" ? outcome.reason : null };
    }
    // After an unknown end nothing invites a second try.
    if (outcome.kind !== "refused") {
      if (setting === "model") chosenModel = null;
      else chosenEffort = null;
    }
  }

  const pendingModel = $derived(present?.ext.pending_model);
  const pendingEffort = $derived(present?.ext.pending_effort);
  const failedSwitch = $derived(present === null ? null : switchError(present));

  // Session
  const modes = $derived(present === null ? [] : resetModes(present));
  const resetting = $derived(isResetting(lobby, agentId));
  const own = $derived(app.changes?.resets.get(agentId));
  const lastRun = $derived(lobby.resetRuns.get(agentId)?.at(-1));
  const lastEnd = $derived(app.changes?.lastEnds.get(agentId));

  /** What the person is asked about: this session on this connection. */
  interface Confirming {
    mode: ResetMode;
    sessionId: string | null;
    generation: number;
    lastRun: string | null;
    /** Once something changed, it stays invalid, also if that is taken back. */
    over: boolean;
  }
  let confirming = $state.raw<Confirming | null>(null);
  const asksFor = (mode: ResetMode): Confirming => ({
    mode,
    sessionId: lobby.sessions.get(agentId) ?? null,
    generation: app.generation,
    lastRun: lastRun?.id ?? null,
    over: false,
  });
  const stillTrue = $derived.by(() => {
    if (confirming === null || !live || resetting || !modes.includes(confirming.mode)) return false;
    return JSON.stringify(asksFor(confirming.mode)) === JSON.stringify(confirming);
  });
  $effect(() => {
    if (confirming !== null && !stillTrue && !confirming.over) {
      confirming = { ...confirming, over: true };
    }
  });

  async function reset(): Promise<void> {
    if (sending || !stillTrue || confirming === null) return;
    sending = true;
    await app.changes?.reset(agentId, confirming.mode);
    sending = false;
    confirming = null;
  }

  // How it went was shown here. One that is still to end is kept.
  onDestroy(() => app.changes?.forgetReset(agentId));

  /** A cut list does not say that it went away. */
  const permits = $derived(
    connected(lobby, agentId) !== false ||
      lobby.markers?.get(agentId)?.requests.includes("permission_recovery") === true,
  );
  const anything = $derived(
    (rooms !== null && known) ||
      permits ||
      models.length > 0 ||
      efforts.length > 0 ||
      modes.length > 0,
  );
  // Something may be asked about in here while a new connection has not told it all again.
  let shown = $state(false);
  let isOpen = $state(false);
  let permissionHeading: HTMLHeadingElement | undefined = $state();
  $effect(() => {
    const workspace = app.workspace;
    const heading = permissionHeading;
    if (workspace?.permissionFocus !== agentId || heading === undefined) return;
    isOpen = true;
    void tick().then(() => {
      if (!heading.isConnected || workspace.permissionFocus !== agentId || !isOpen) return;
      workspace.permissionFocus = null;
      focusOn(heading);
      heading.scrollIntoView?.({ block: "nearest" });
    });
  });
  $effect(() => {
    if (anything) shown = true;
  });
</script>

<div class="settings">
  <Notes {agentId} />
  <LaunchNotes {agentId} />
  <div role="status">
    {#if resetting}
      <p>{t.resetting}</p>
    {:else if own?.state === "accepted"}
      <p>{t.accepted}</p>
    {:else if lastEnd !== undefined}
      <p>
        {lastEnd.failure === null
          ? t.lastResetDone
          : t.lastResetFailed(i18n.reason(lastEnd.failure))}
      </p>
    {/if}
    {#if typeof pendingModel === "string"}<p>{t.pending(pendingModel)}</p>{/if}
    {#if typeof pendingEffort === "string"}<p>{t.pending(pendingEffort)}</p>{/if}
    {#if failedSwitch?.reason === "sdk_fallback"}
      <p>{t.fallback(failedSwitch.requested, failedSwitch.rolledBackTo ?? "")}</p>
    {:else if failedSwitch !== null}
      <p>
        {t.switchFailed(
          failedSwitch.requested,
          Object.hasOwn(t.switchReasons, failedSwitch.reason)
            ? t.switchReasons[failedSwitch.reason]!
            : failedSwitch.reason,
        )}
        {#if failedSwitch.rolledBackTo !== null}{t.rolledBack(failedSwitch.rolledBackTo)}{/if}
      </p>
    {/if}
    {#if present?.ext.effort_reset === true}<p>{t.effortReset}</p>{/if}
  </div>

  {#if anything || shown || narrow.current}
    <details bind:open={isOpen}>
      <summary>{t.title}</summary>
      <div class="fields">
        {#if narrow.current}
          <!-- A line is of the moment it is drawn, so not while it cannot be seen. -->
          <div class="sub"><AgentFacts {lobby} {agentId} limits={isOpen} /></div>
          <div><RenameAgent {lobby} {agentId} /></div>
        {/if}
        {#if rooms !== null && known}
          <p class="sub">
            {room === null ? t.roomUnknown : t.inRoom(label(room))}
          </p>
          <label for="{id}-room">{t.moveTo}</label>
          <div class="pick">
            <select id="{id}-room" bind:value={target}>
              <option value={null} disabled>{t.chooseRoom}</option>
              {#each others as other (other.id)}
                <option value={other.id}>{label(other)}</option>
              {/each}
            </select>
            <button
              class="btn"
              disabled={!live || !others.some((other) => other.id === target)}
              onclick={askMove}
            >
              {t.move}
            </button>
          </div>
        {/if}

        {#if models.length > 0}
          <label for="{id}-model">{t.model}</label>
          <div class="pick">
            <select id="{id}-model" bind:value={chosenModel}>
              <option value={null} disabled>{model ?? t.chooseModel}</option>
              {#each models as choice (choice.value)}
                <option value={choice.value}>{choice.name}</option>
              {/each}
            </select>
            <button
              class="btn"
              disabled={!live ||
                sending ||
                chosenModel === model ||
                !models.some((choice) => choice.value === chosenModel)}
              aria-label={t.changeModel}
              onclick={() => chosenModel !== null && change("model", chosenModel)}
            >
              {t.apply}
            </button>
          </div>
        {/if}

        {#if efforts.length > 0}
          <label for="{id}-effort">{t.effort}</label>
          <div class="pick">
            <select id="{id}-effort" bind:value={chosenEffort}>
              <option value={null} disabled>{effort ?? t.chooseEffort}</option>
              {#each efforts as level (level)}
                <option value={level}>{level}</option>
              {/each}
            </select>
            <button
              class="btn"
              disabled={!live ||
                sending ||
                chosenEffort === effort ||
                !efforts.some((level) => level === chosenEffort)}
              aria-label={t.changeEffort}
              onclick={() => chosenEffort !== null && change("effort", chosenEffort)}
            >
              {t.apply}
            </button>
          </div>
        {/if}

        {#if sent !== null}
          <p role="status">{sent.refused === null ? t.passedOn : i18n.reason(sent.refused)}</p>
        {/if}

        {#if permits}
          <AgentPermission {lobby} {agentId} open={isOpen} bind:heading={permissionHeading} />
        {/if}

        <!-- What ends something, apart from what only changes it. -->
        <div class="ends">
          {#if modes.length > 0}
            <p class="label">{t.session}</p>
            <div class="pick">
              {#each modes as mode (mode)}
                <button
                  class="btn gone"
                  disabled={!live || sending || resetting}
                  onclick={() => (confirming = asksFor(mode))}
                >
                  {mode === "new" ? t.newSession : t.clearSession}
                </button>
              {/each}
            </div>
            {#if own?.state === "refused"}
              <p role="alert"><strong>{i18n.reason(own.reason ?? "")}</strong></p>
            {/if}
          {/if}
          <div class="pick"><EndAgent {lobby} {agentId} action="stop" /></div>
        </div>
      </div>
    </details>
  {/if}
</div>

{#if moving !== null}
  {const to = $derived(moving)}
  <PreviewConfirm
    heading={i18n.t.roomActions.moveHeading(name, labelNow(to))}
    action={i18n.t.roomActions.moveGo}
    preview="preview_room_move"
    payload={{ agent_id: agentId, room_id: to.id }}
    confirm={() => move(to.id)}
    onclose={() => (moving = null)}
  />
{/if}
{#if confirming !== null}
  {const mode = $derived(confirming.mode)}
  <Dialog
    title={mode === "new" ? t.newHeading(name) : t.clearHeading(name)}
    busy={sending}
    band="gone"
    onclose={() => (confirming = null)}
  >
    <p>{mode === "new" ? t.newLoses : t.clearLoses}</p>
    <p>{t.resetKeeps}</p>
    {#if !stillTrue && !sending}<p role="alert"><strong>{t.askAgain}</strong></p>{/if}
    <div class="pick end actions">
      <button class="btn" disabled={sending} onclick={() => (confirming = null)}>
        {i18n.t.matters.cancel}
      </button>
      <button class="btn main gone" disabled={sending || !stillTrue} onclick={reset}>
        {t.start}
      </button>
    </div>
  </Dialog>
{/if}

<style>
  .settings {
    display: grid;
    gap: 4px;
    max-height: 45dvh;
    padding: 0 20px;
    overflow-y: auto;
  }
  summary {
    min-height: 40px;
    padding: 8px 0;
    cursor: pointer;
    font-weight: 700;
  }
  .fields {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 6px 14px;
    align-items: center;
    padding-bottom: 10px;
  }
  /* What is not a name or its choice takes the whole row. */
  .fields > :global(:not(label, .pick)) {
    grid-column: 1 / -1;
  }
  .ends {
    display: grid;
    gap: 6px;
    padding: 10px;
    border: 1px dashed var(--edge);
    border-radius: 6px;
  }
  .ends:not(:has(button, p)) {
    display: none;
  }
  label,
  .label {
    font-size: var(--fs-small);
    font-weight: 700;
  }
  .sub {
    color: var(--sub);
    overflow-wrap: anywhere;
  }
  .pick {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  .pick.end {
    justify-content: flex-end;
  }
  select {
    min-width: 0;
    max-width: 100%;
    min-height: 40px;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
  }
  @media (max-width: 640px) {
    .settings {
      flex: 0 1 auto;
      padding: 0;
    }
    .fields {
      grid-template-columns: minmax(0, 1fr);
    }
    /* With something to say or to choose it takes the whole row. */
    .settings:has(> details[open]),
    .settings:has(> :not(details) p) {
      flex: 1 0 100%;
    }
    summary {
      padding-right: 12px;
    }
  }
</style>

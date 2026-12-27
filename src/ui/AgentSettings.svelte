<script lang="ts">
  import { movedNote } from "../changes.svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState, ResetResult } from "../protocol/types";
  import { useApp } from "./context";
  import Dialog from "./Dialog.svelte";
  import { isPresent, modelOf, nameOf, personaOf, roomLabel } from "./desks";
  import Notes from "./Notes.svelte";
  import PreviewConfirm from "./PreviewConfirm.svelte";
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
  let moving = $state<{ room: string; name: string } | null>(null);

  function askMove(): void {
    const chosen = others.find((other) => other.id === target);
    if (chosen) moving = { room: chosen.id, name: roomLabel(chosen, i18n.t.desks.waitingRoom) };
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
  const resetting = $derived(lobby.resets.has(agentId));
  const result = $derived(lobby.resetResults.get(agentId));
  let confirming = $state<ResetMode | null>(null);
  /** Set when this panel asked, with the result that was there before. */
  let asked = $state.raw<{
    before: ResetResult | undefined;
    accepted: boolean;
    generation: number;
    /** The answer once it was seen; a new connection forgets it. */
    seen?: ResetResult;
  } | null>(null);
  let refusedReset = $state<string | null>(null);
  // A result from before the request is not its answer.
  const answer = $derived(asked !== null && result === asked.before ? undefined : result);
  const outcomeOfReset = $derived(answer ?? asked?.seen);
  $effect(() => {
    if (asked !== null && (resetting || answer !== undefined) && asked.seen !== answer) {
      asked = { ...asked, seen: answer };
    }
  });

  async function reset(mode: ResetMode): Promise<void> {
    if (sending) return;
    sending = true;
    refusedReset = null;
    const before = result;
    const generation = app.generation;
    // Also after a refusal or no answer: an earlier result is not about this request.
    asked = { before, accepted: false, generation };
    const body = { agent_id: agentId, mode };
    const note = { kind: "setting", agentId, setting: "session" } as const;
    const outcome = await app.changes?.send("session_reset", body, note);
    sending = false;
    if (outcome?.kind === "done") asked = { before, accepted: true, generation };
    else if (outcome?.kind === "refused") refusedReset = outcome.reason;
    confirming = null;
  }

  const anything = $derived(
    (rooms !== null && known) || models.length > 0 || efforts.length > 0 || modes.length > 0,
  );
</script>

<div class="settings">
  <Notes {agentId} />
  <div role="status">
    {#if resetting}
      <p>{t.resetting}</p>
    {:else if outcomeOfReset !== undefined && (outcomeOfReset.failure !== null || asked?.accepted)}
      <p>
        {outcomeOfReset.failure === null
          ? t.resetDone
          : t.resetFailed(i18n.reason(outcomeOfReset.failure))}
      </p>
    {:else if asked?.accepted}
      <p>{asked.generation === app.generation ? t.accepted : t.resultLost}</p>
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

  {#if anything}
    <details>
      <summary>{t.title}</summary>
      <div class="fields">
        {#if rooms !== null && known}
          <p class="sub">
            {room === null ? t.roomUnknown : t.inRoom(roomLabel(room, i18n.t.desks.waitingRoom))}
          </p>
          <label for="{id}-room">{t.moveTo}</label>
          <div class="pick">
            <select id="{id}-room" bind:value={target}>
              <option value={null} disabled>{t.chooseRoom}</option>
              {#each others as other (other.id)}
                <option value={other.id}>{roomLabel(other, i18n.t.desks.waitingRoom)}</option>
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

        {#if modes.length > 0}
          <p class="label">{t.session}</p>
          <div class="pick">
            {#each modes as mode (mode)}
              <button
                class="btn"
                disabled={!live || sending || resetting}
                onclick={() => (confirming = mode)}
              >
                {mode === "new" ? t.newSession : t.clearSession}
              </button>
            {/each}
          </div>
          {#if refusedReset !== null}
            <p role="alert"><strong>{i18n.reason(refusedReset)}</strong></p>
          {/if}
        {/if}
      </div>
    </details>
  {/if}
</div>

{#if moving !== null}
  {const to = $derived(moving.room)}
  <PreviewConfirm
    heading={i18n.t.roomActions.moveHeading(name, moving.name)}
    action={i18n.t.roomActions.moveGo}
    preview="preview_room_move"
    payload={{ agent_id: agentId, room_id: to }}
    confirm={() => move(to)}
    onclose={() => (moving = null)}
  />
{/if}
{#if confirming !== null}
  {const mode = $derived(confirming)}
  <Dialog
    title={mode === "new" ? t.newHeading(name) : t.clearHeading(name)}
    busy={sending}
    onclose={() => (confirming = null)}
  >
    <p>{mode === "new" ? t.newLoses : t.clearLoses}</p>
    <p>{t.resetKeeps}</p>
    <div class="pick end">
      <button class="btn" disabled={sending} onclick={() => (confirming = null)}>
        {i18n.t.matters.cancel}
      </button>
      <button class="btn main" disabled={!live || sending} onclick={() => reset(mode)}>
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
    font-size: 13.5px;
  }
  summary {
    min-height: 40px;
    padding: 8px 0;
    cursor: pointer;
    font-weight: 700;
  }
  .fields {
    display: grid;
    gap: 6px;
    padding-bottom: 10px;
  }
  label,
  .label {
    font-size: 13px;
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
    border: 1px solid var(--sub);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
  }
</style>

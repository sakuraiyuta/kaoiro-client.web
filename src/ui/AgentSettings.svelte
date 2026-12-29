<script lang="ts">
  import { onDestroy, tick } from "svelte";
  import { movedNote } from "../changes.svelte";
  import { i18n } from "../i18n/index.svelte";
  import { REQUEST_TIMEOUT_MS, type Outcome } from "../protocol/connection";
  import { isResetting } from "../protocol/lobby";
  import type { Json, LobbyState, Room } from "../protocol/types";
  import { useApp } from "./context";
  import AgentFacts from "./AgentFacts.svelte";
  import AgentPermission from "./AgentPermission.svelte";
  import Dialog from "./Dialog.svelte";
  import { isPresent, nameOf, personaOf, roomLabel } from "./desks";
  import EndAgent from "./EndAgent.svelte";
  import { focusOn } from "./focus";
  import LaunchNotes from "./LaunchNotes.svelte";
  import Notes from "./Notes.svelte";
  import { NOTHING } from "./permission";
  import { previewWords, roomPreview } from "./room-preview.svelte";
  import RenameAgent from "./RenameAgent.svelte";
  import { narrow } from "./screen";
  import { currentEffort, effortChoices, matchesModel, modelChoices, reportedEffort, reportedModel, resetModes, switchError } from "./settings";
  import type { ResetMode } from "./settings";

  /** Room, model, effort and session of one agent. */
  let { lobby, agentId, open = $bindable() }: {
    lobby: LobbyState; agentId: string; open: boolean;
  } = $props();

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
  const label = (of: Room) => roomLabel(of, i18n.t.desks.waitingRoom, rooms?.rooms);
  const moveWanted = $derived(target !== null && target !== roomId);
  const moveBody = $derived(moveWanted && others.some(({ id }) => id === target)
    ? { agent_id: agentId, room_id: target } : null);
  const preview = roomPreview(app, "preview_room_move", () => moveBody);
  const counted = $derived(preview());

  const models = $derived(present === null ? [] : modelChoices(present));
  const model = $derived(agent === undefined ? null : reportedModel(agent));
  const effort = $derived(agent === undefined ? null : reportedEffort(agent));
  let chosenModel = $state<string | null>(null);
  let chosenEffort = $state<string | null>(null);
  let cleared = $state(false);
  const scope = $derived(JSON.stringify([app.generation, lobby.sessions.get(agentId) ?? null]));
  let sentModel = $state.raw<ReturnType<typeof modelBoundary> | null>(null);
  const reported = (choice: string) => present !== null && matchesModel(present, choice);
  function modelBoundary(choice: string) {
    return { choice, scope, seq: agent?.seq ?? -1, error: JSON.stringify(failedSwitch),
      reset: present?.ext.effort_reset === true };
  }

  function fresh(boundary: NonNullable<typeof sentModel>) {
    return present?.type === "state_change" &&
      (scope !== boundary.scope || present.seq > boundary.seq);
  }

  const modelWanted = $derived(chosenModel !== null && !reported(chosenModel));
  const modelReady = $derived(models.some(({ value }) => value === chosenModel));
  const waitingForModel = $derived(sentModel !== null &&
    !(fresh(sentModel) && reported(sentModel.choice)));
  const effortTarget = $derived(chosenModel ?? (waitingForModel ? sentModel?.choice : model));
  const efforts = $derived(present === null ? [] : effortChoices(present, effortTarget ?? undefined));
  const effortWanted = $derived(chosenEffort !== null &&
    (effortTarget === null || !reported(effortTarget) || chosenEffort !== effort));
  const effortReady = $derived(chosenEffort !== null && efforts.includes(chosenEffort));
  const permissionBusy = $derived(app.changes?.isWaiting("permission", agentId) === true);
  let wanted = $state({ ...NOTHING });
  let permission = $state<AgentPermission>();
  const permissionWanted = $derived(Object.values(wanted).some((value) => value !== null));
  const patch = $derived(permission?.draft() ?? null);
  const warns = $derived(wanted.mode === "bypassPermissions" ||
    wanted.sandbox === "danger-full-access");
  let sending = $state(false);
  type Field = "model" | "effort" | "permission" | "moveTo";
  type Result = { field: Field; mode?: string; outcome?: Outcome; waiting?: boolean };
  let results = $state.raw<Result[]>([]);
  const busy = $derived(sending || permissionBusy);
  const hold = $derived(!live ? t.offline : resetting ? t.resetHold : null);
  const waitingEffort = $derived(effortWanted && !modelWanted &&
    chosenModel === null && waitingForModel);
  const ready = $derived(!busy && hold === null && app.changes !== null &&
    (modelWanted || effortWanted || permissionWanted || moveWanted) &&
    (!modelWanted || modelReady) && (!effortWanted || effortReady && !waitingEffort) &&
    (!permissionWanted || patch !== null) && (!moveWanted || counted?.counts != null));

  $effect(() => {
    if (!sending && sentModel !== null && !waitingForModel) sentModel = null;
    if (!sending && chosenEffort !== null && efforts.length && !effortReady) {
      chosenEffort = null;
      cleared = true;
    }
  });

  let finishWait = $state.raw<((ready: boolean) => void) | null>(null);
  function canUseEffort(choice: string, level: string) {
    if (present === null || !reported(choice) || !effortChoices(present, choice).includes(level))
      return false;
    const inUse = currentEffort(present);
    return typeof pendingModel === "string" || inUse === null ||
      effortChoices(present, choice).includes(inUse);
  }

  $effect(() => {
    if (finishWait === null || sentModel === null || chosenEffort === null) return;
    if (!live || resetting || sentModel.scope !== scope) finishWait(false);
    else if (fresh(sentModel)) {
      const failed = failedSwitch !== null && JSON.stringify(failedSwitch) !== sentModel.error;
      if (failed || (present?.ext.effort_reset === true && !sentModel.reset)) finishWait(false);
      else if (canUseEffort(sentModel.choice, chosenEffort)) finishWait(true);
    }
  });

  function waitForModel(): Promise<boolean> {
    return new Promise((resolve) => {
      const timeout = setTimeout(() => finishWait?.(false), REQUEST_TIMEOUT_MS);
      finishWait = (ok) => {
        clearTimeout(timeout);
        finishWait = null;
        resolve(ok);
      };
    });
  }

  function close(): void {
    if (busy) return;
    chosenModel = chosenEffort = target = null;
    wanted = { ...NOTHING };
    sentModel = null;
    results = [];
    cleared = false;
    open = false;
  }

  let destroyed = false;
  async function apply(): Promise<void> {
    const changes = app.changes;
    if (!ready || changes === null) return;
    sending = true;
    cleared = false;
    results = [];
    const from = scope;
    const count = counted;
    const choice = effortTarget;
    const todo: [Field, string | Json | null][] = [
      ["model", modelWanted ? chosenModel : null],
      ["effort", effortWanted ? chosenEffort : null],
      ["permission", permissionWanted ? patch : null],
      ["moveTo", moveWanted ? target : null],
    ];
    const current = () => !destroyed && !lobby.deleted.has(agentId) &&
      live && !resetting && scope === from && app.changes === changes;
    let stopped = false;
    for (const [field, value] of todo) {
      if (value === null) continue;
      let outcome: Outcome | null = null;
      let waiting = false;
      const mode = typeof value === "object" && typeof value.mode === "string" ? value.mode : undefined;
      if (!stopped && current()) {
        if (field === "model" && typeof value === "string" && modelReady) {
          const boundary = modelBoundary(value);
          outcome = await changes.send("set_model", { agent_id: agentId, model: value },
            { kind: "setting", agentId, setting: field });
          if (!destroyed && outcome.kind !== "refused") {
            chosenModel = null;
            sentModel = boundary;
          }
        } else if (field === "effort" && typeof value === "string" && choice != null) {
          waiting = sentModel !== null && waitingForModel;
          const ok = !waiting || await waitForModel();
          if (ok && current() && canUseEffort(choice, value)) {
            waiting = false;
            outcome = effort === value ? { kind: "done", reply: {} } :
              await changes.send("set_effort", { agent_id: agentId, effort: value },
                { kind: "setting", agentId, setting: field });
            if (!destroyed && outcome.kind !== "refused") chosenEffort = null;
          }
        } else if (field === "permission" && patch !== null) {
          outcome = await changes.permission(agentId, patch, () => app.generation);
          if (!destroyed && outcome !== null && outcome.kind !== "refused") wanted = { ...NOTHING };
        } else if (field === "moveTo" && count === preview() && moveBody !== null) {
          outcome = await changes.send("move_agent", moveBody, { kind: "membership", agentId });
          if (outcome.kind === "done") changes.add(movedNote(agentId, outcome.reply));
          if (!destroyed && outcome.kind !== "refused") target = null;
        }
      }
      if (destroyed) return;
      results = [...results, { field, mode, outcome: outcome ?? undefined, waiting }];
      stopped ||= outcome?.kind !== "done";
    }
    sending = false;
    if (!stopped) close();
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

  onDestroy(() => {
    destroyed = true;
    finishWait?.(false);
    app.changes?.forgetReset(agentId);
  });

  let permissionHeading = $state<HTMLHeadingElement>();
  $effect(() => {
    const workspace = app.workspace;
    const heading = permissionHeading;
    if (!open || workspace?.permissionFocus !== agentId || heading === undefined) return;
    void tick().then(() => {
      if (!heading.isConnected || workspace.permissionFocus !== agentId) return;
      workspace.permissionFocus = null;
      focusOn(heading);
      heading.scrollIntoView?.({ block: "nearest" });
    });
  });
</script>

{#snippet notices()}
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

{/snippet}

{#if open}
  <Dialog title={t.heading(name)} {busy} startAtHeading onclose={close}
    light={() => !modelWanted && chosenEffort === null && !permissionWanted &&
      !moveWanted && results.length === 0}>
    <fieldset disabled={busy}>
      {@render notices()}
      {#if narrow.current}
        <div class="sub"><AgentFacts {lobby} {agentId} /></div>
        <RenameAgent {lobby} {agentId} />
      {/if}
      <div class="fields">
        {#if (rooms !== null && known) || target !== null}
          <label for="{id}-room">{t.moveTo}</label>
          <select id="{id}-room" bind:value={target}>
            <option value={null}>{t.noChange}</option>
            {#if target !== null && !others.some(({ id }) => id === target)}
              <option value={target} disabled>{target}</option>
            {/if}
            {#each others as other (other.id)}
              <option value={other.id}>{label(other)}</option>
            {/each}
          </select>
          <p class="sub">{room === null ? t.roomUnknown : t.inRoom(label(room))}</p>
          {#if moveWanted}
            <p role={counted !== null && counted.counts === null ? "alert" : "status"}>
              {moveBody === null ? t.roomUnknown : previewWords(counted)}
            </p>
            {#if counted?.counts != null}<p class="sub">{i18n.t.roomActions.countsNote}</p>{/if}
          {/if}
        {/if}
        {#if models.length > 0 || chosenModel !== null}
          <label for="{id}-model">{t.model}</label>
          <select id="{id}-model" bind:value={chosenModel}>
            <option value={null}>{t.noChange}</option>
            {#if chosenModel !== null && !modelReady}
              <option value={chosenModel} disabled>{chosenModel}</option>
            {/if}
            {#each models as choice (choice.value)}
              <option value={choice.value}>{choice.name}</option>
            {/each}
          </select>
          <p class="sub">{t.current(model ?? i18n.t.permission.notKnown)}</p>
        {/if}
        {#if efforts.length > 0 || chosenEffort !== null || cleared}
          <label for="{id}-effort">{t.effort}</label>
          <select id="{id}-effort" bind:value={chosenEffort} onchange={() => (cleared = false)}>
            <option value={null}>{t.noChange}</option>
            {#if chosenEffort !== null && !effortReady}
              <option value={chosenEffort} disabled>{chosenEffort}</option>
            {/if}
            {#each efforts as level (level)}
              <option value={level}>{level}</option>
            {/each}
          </select>
          <p class="sub">{t.current(effort ?? i18n.t.permission.notKnown)}</p>
        {/if}
        {#if cleared}<p role="status">{t.effortCleared}</p>{/if}
        {#if chosenEffort !== null && efforts.length === 0}<p>{t.effortUnknown}</p>{/if}
      </div>
      <AgentPermission {lobby} {agentId} bind:wanted bind:this={permission}
        bind:heading={permissionHeading} />
      {#if hold !== null}<p role="status">{hold}</p>{/if}
      {#if waitingEffort && !sending}<p role="status">{t.modelWait}</p>{/if}
      <div role="status">
        {#each results as { field, mode, outcome, waiting } (field)}
          <p>{field === "permission" ? i18n.t.launch.permission : t[field]}:
            {#if mode !== undefined}{i18n.t.launch.modes[mode] ?? mode} · {/if}
            {outcome?.kind === "done" ? i18n.t.permission.accepted
              : outcome?.kind === "refused" ? i18n.reason(outcome.reason)
              : outcome?.kind === "unconfirmed" ? i18n.t.roomActions.unconfirmed
              : t.unsent}
            {#if waiting}{t.modelWait}{/if}
          </p>
        {/each}
      </div>
      <div class="pick end">
        <button class="btn" onclick={close}>{i18n.t.matters.cancel}</button>
        <button class={["btn", "main", warns && "careful"]} disabled={!ready} onclick={apply}>
          {t.apply}
        </button>
      </div>
      <div class="ends">
        {#if modes.length > 0}
          <p class="label">{t.session}</p>
          <div class="pick">
            {#each modes as mode (mode)}
              <button class="btn gone" disabled={!live || resetting}
                onclick={() => (confirming = asksFor(mode))}>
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
    </fieldset>
  </Dialog>
{:else}
  <div class="settings">{@render notices()}</div>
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
    padding: 0 20px;
  }
  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
    display: grid;
    gap: 12px;
  }
  .fields {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 6px 14px;
    align-items: center;
    padding-bottom: 10px;
  }
  /* What is not a name or its choice takes the whole row. */
  .fields > :global(:not(label, select)) {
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
  }
</style>

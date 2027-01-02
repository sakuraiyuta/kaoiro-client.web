<script lang="ts">
  import Explanation from "./Explanation.svelte";
  import { onDestroy, tick, untrack, type Snippet } from "svelte";
  import { movedNote } from "../changes.svelte";
  import { i18n } from "../i18n/index.svelte";
  import { REQUEST_TIMEOUT_MS, type Outcome } from "../protocol/connection";
  import { isResetting } from "../protocol/lobby";
  import type { Json, LobbyState, Room } from "../protocol/types";
  import { useApp } from "./context";
  import AgentFacts from "./AgentFacts.svelte";
  import AgentPermission from "./AgentPermission.svelte";
  import ContinueSession from "./ContinueSession.svelte";
  import DeliverySetting from "./DeliverySetting.svelte";
  import Dialog from "./Dialog.svelte";
  import { buildWords, deskOf, isPresent, nameOf, personaOf, roomLabel } from "./desks";
  import EndAgent from "./EndAgent.svelte";
  import { focusOn } from "./focus";
  import LaunchNotes from "./LaunchNotes.svelte";
  import Notes from "./Notes.svelte";
  import OfflineActions from "./OfflineActions.svelte";
  import { NOTHING } from "./permission";
  import ResetSession from "./ResetSession.svelte";
  import RestartAgent from "./RestartAgent.svelte";
  import { previewWords, roomPreview } from "./room-preview.svelte";
  import { cramped, narrow } from "./screen";
  import {
    currentEffort,
    effortChoices,
    effortCatalog,
    matchesModel,
    modelChoices,
    reportedEffort,
    reportedModel,
    resetModes,
    switchError,
  } from "./settings";
  import type { ResetMode } from "./settings";

  /** Room, model, effort and session of one agent. */
  let {
    lobby,
    agentId,
    open = $bindable(),
    renameButton,
  }: {
    lobby: LobbyState;
    agentId: string;
    open: boolean;
    renameButton: Snippet;
  } = $props();

  const app = useApp();
  const t = $derived(i18n.t.settings);
  const id = $props.id();
  const live = $derived(app.link.phase === "live");
  const clearWords = $derived(i18n.t.clearLogs);
  const sessionToKeep = $derived(app.changes?.sessionToKeep(agentId));
  const resetting = $derived(isResetting(lobby, agentId));
  const agent = $derived(lobby.agents.get(agentId));
  const present = $derived(agent !== undefined && isPresent(agent) ? agent : null);
  const name = $derived(nameOf(lobby, agentId));
  const switching = $derived(
    app.launches?.notes.some((note) => note.agentId === agentId && note.action === "switch"),
  );
  const known = $derived(personaOf(lobby, agentId) !== null);

  // Room
  const rooms = $derived(lobby.rooms);
  const roomId = $derived(deskOf(lobby, agentId));
  const room = $derived(rooms?.rooms.find((other) => other.id === roomId) ?? null);
  const others = $derived(rooms?.rooms.filter((other) => other.id !== roomId) ?? []);
  let target = $state<string | null>(null);
  const label = (of: Room) => roomLabel(of, i18n.t.desks.waitingRoom, rooms?.rooms);
  const moveWanted = $derived(target !== null && target !== roomId);
  /** The desk may be gone; its id says nothing to a person. */
  const targetName = $derived.by(() => {
    const at = rooms?.rooms.find((other) => other.id === target);
    return at === undefined ? t.roomUnknown : label(at);
  });
  const moveBody = $derived(
    moveWanted && others.some(({ id }) => id === target)
      ? { agent_id: agentId, room_id: target }
      : null,
  );
  const preview = roomPreview(
    app,
    () => "preview_room_move",
    () => moveBody,
  );
  const counted = $derived(preview());

  const models = $derived(present === null ? [] : modelChoices(present));
  const pendingModel = $derived(present?.ext.pending_model);
  const pendingEffort = $derived(present?.ext.pending_effort);
  const failedSwitch = $derived(present === null ? null : switchError(present));
  const model = $derived(agent === undefined ? null : reportedModel(agent));
  const effort = $derived(agent === undefined ? null : reportedEffort(agent));
  let chosenModel = $state<string | null>(null);
  /** The agent may name no models any more. */
  let modelName = $state("");
  let chosenEffort = $state<string | null>(null);
  let cleared = $state(false);
  const scope = $derived(JSON.stringify([app.generation, lobby.sessions.get(agentId) ?? null]));
  let sentModel = $state.raw<ReturnType<typeof modelBoundary> | null>(null);
  const reported = (choice: string) => present !== null && matchesModel(present, choice);
  function modelBoundary(choice: string) {
    return {
      choice,
      scope,
      seq: agent?.seq ?? -1,
      error: JSON.stringify(failedSwitch),
      reset: present?.ext.effort_reset === true,
    };
  }

  function fresh(boundary: NonNullable<typeof sentModel>) {
    return (
      present?.type === "state_change" && (scope !== boundary.scope || present.seq > boundary.seq)
    );
  }

  const modelWanted = $derived(chosenModel !== null && !reported(chosenModel));
  const modelReady = $derived(models.some(({ value }) => value === chosenModel));
  const waitingForModel = $derived(
    sentModel !== null && !(fresh(sentModel) && reported(sentModel.choice)),
  );
  const effortTarget = $derived(chosenModel ?? (waitingForModel ? sentModel?.choice : model));
  const catalog = $derived(
    present === null ? null : effortCatalog(present, effortTarget ?? undefined),
  );
  const efforts = $derived(catalog ?? []);
  const effortWanted = $derived(
    chosenEffort !== null &&
      (effortTarget == null || !reported(effortTarget) || chosenEffort !== effort),
  );
  const effortReady = $derived(chosenEffort !== null && efforts.includes(chosenEffort));
  const permissionBusy = $derived(app.changes?.isWaiting("permission", agentId) === true);
  let wanted = $state({ ...NOTHING });
  let permission = $state<AgentPermission>();
  const patch = $derived(permission?.draft() ?? null);
  const permissionWanted = $derived(Object.values(wanted).some((value) => value !== null));
  const warns = $derived(
    permissionWanted &&
      (wanted.mode === "bypassPermissions" || wanted.sandbox === "danger-full-access"),
  );
  let sending = $state(false);
  type Field = "model" | "effort" | "permission" | "moveTo";
  type Result = {
    field: Field;
    mode?: string;
    outcome?: Outcome;
    blocked?: boolean;
  };
  let results = $state.raw<Result[]>([]);
  let resultArea = $state<HTMLDivElement>();
  let buttons = $state<HTMLDivElement>();
  const focusResults = () => resultArea?.isConnected && focusOn(resultArea);
  async function showResults(): Promise<void> {
    await tick();
    focusResults();
    if (results.length === 0) return;
    // The new rows have pushed all this down, and the focus does not scroll. The
    // rows come last: they stay in view if there is no space for the buttons too.
    for (const part of [buttons, resultArea]) part?.scrollIntoView?.({ block: "nearest" });
  }
  const acceptedInBlock = $derived(
    results.some((row) => row.blocked && row.outcome?.kind === "done"),
  );
  let savingDelivery = $state(false);
  const busy = $derived(sending || permissionBusy || savingDelivery);
  const otherBusy = $derived(
    sending ||
      permissionBusy ||
      resetting ||
      app.changes?.resets.get(agentId)?.state === "sending" ||
      app.launches?.notes.some((note) => note.agentId === agentId && note.reply === "waiting") ===
        true,
  );
  const hold = $derived(!live ? t.offline : resetting ? t.resetHold : null);
  const waitingEffort = $derived(
    effortWanted &&
      !modelWanted &&
      chosenModel === null &&
      sentModel !== null &&
      (waitingForModel || !canUseEffort(sentModel.choice, chosenEffort!, true)),
  );
  const ready = $derived(
    !busy &&
      hold === null &&
      app.changes !== null &&
      (modelWanted || effortWanted || permissionWanted || moveWanted) &&
      (!modelWanted || modelReady) &&
      (!effortWanted || (effortReady && !waitingEffort)) &&
      (!permissionWanted || patch !== null) &&
      (!moveWanted || counted?.counts != null),
  );

  $effect(() => {
    // Somebody else has moved it there.
    if (!sending && target !== null && target === roomId) target = null;
  });
  $effect(() => {
    if (
      !sending &&
      sentModel !== null &&
      !waitingForModel &&
      (chosenEffort === null || canUseEffort(sentModel.choice, chosenEffort, true))
    )
      sentModel = null;
    if (!sending && chosenEffort !== null && catalog !== null && !effortReady) {
      chosenEffort = null;
      cleared = true;
    }
  });

  let finishWait = $state.raw<((ready: boolean) => void) | null>(null);
  function canUseEffort(choice: string, level: string, afterModel: boolean) {
    if (present === null || !reported(choice) || !effortChoices(present, choice).includes(level))
      return false;
    const inUse = currentEffort(present);
    return (
      !afterModel ||
      typeof pendingModel === "string" ||
      inUse === null ||
      effortChoices(present, choice).includes(inUse)
    );
  }

  $effect(() => {
    if (finishWait === null || sentModel === null || chosenEffort === null) return;
    if (!live || resetting || sentModel.scope !== scope) finishWait(false);
    else if (fresh(sentModel)) {
      const failed = failedSwitch !== null && JSON.stringify(failedSwitch) !== sentModel.error;
      if (failed || (present?.ext.effort_reset === true && !sentModel.reset)) finishWait(false);
      else if (canUseEffort(sentModel.choice, chosenEffort, true)) finishWait(true);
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
  const blockedNow = () => lobby.markers?.get(agentId)?.requests.includes("permission_recovery");
  function replyScope() {
    const from = scope;
    const changes = app.changes;
    return () =>
      !destroyed && !lobby.deleted.has(agentId) && scope === from && app.changes === changes;
  }

  async function reapply(patch: Json) {
    if (busy || hold !== null) return;
    const owns = replyScope();
    focusResults();
    results = [];
    const outcome = await app.changes?.permission(agentId, patch, () => app.generation);
    if (owns() && outcome != null) results = [{ field: "permission", outcome, blocked: true }];
    void showResults();
  }

  async function apply(): Promise<void> {
    const changes = app.changes;
    if (!ready || changes === null) return;
    focusResults();
    sending = true;
    cleared = false;
    results = [];
    const owns = replyScope();
    const count = counted;
    const choice = effortTarget;
    const todo: [Field, string | Json | null][] = [
      ["model", modelWanted ? chosenModel : null],
      ["effort", effortWanted ? chosenEffort : null],
      ["permission", permissionWanted ? patch : null],
      ["moveTo", moveWanted ? target : null],
    ];
    const current = () => owns() && live && !resetting;
    let stopped = false;
    for (const [field, value] of todo) {
      if (value === null) continue;
      let outcome: Outcome | null = null;
      const blocked = field === "permission" && blockedNow() === true;
      let boundary: typeof sentModel = null;
      const requestedMode = typeof value === "object" ? value.mode : null;
      if (!stopped && current()) {
        if (field === "model" && typeof value === "string" && modelReady) {
          boundary = modelBoundary(value);
          outcome = await changes.send(
            "set_model",
            { agent_id: agentId, model: value },
            { kind: "setting", agentId, setting: field },
          );
        } else if (field === "effort" && typeof value === "string" && choice != null) {
          const afterModel = sentModel !== null && chosenModel === null;
          const ok = !afterModel || (await waitForModel());
          if (
            ok &&
            current() &&
            canUseEffort(choice, value, afterModel) &&
            (!afterModel || (sentModel !== null && fresh(sentModel)))
          ) {
            if (effort === value) {
              chosenEffort = null;
              continue;
            }
            outcome = await changes.send(
              "set_effort",
              { agent_id: agentId, effort: value },
              { kind: "setting", agentId, setting: field },
            );
          }
        } else if (
          field === "permission" &&
          patch !== null &&
          JSON.stringify(patch) === JSON.stringify(value)
        ) {
          outcome = await changes.permission(agentId, patch, () => app.generation);
        } else if (field === "moveTo" && count === preview() && moveBody !== null) {
          outcome = await changes.send("move_agent", moveBody, { kind: "membership", agentId });
        }
      }
      // Nothing else tells what the move closed, so it is said in any case.
      if (field === "moveTo" && outcome?.kind === "done")
        changes.add(movedNote(agentId, outcome.reply));
      if (destroyed) return;
      if (outcome !== null && !owns()) break;
      if (outcome !== null && outcome.kind !== "refused") {
        if (field === "model") {
          chosenModel = null;
          sentModel = boundary;
        } else if (field === "effort") chosenEffort = null;
        else if (field === "permission") wanted = { ...NOTHING };
        else target = null;
      }
      const mode = typeof requestedMode === "string" ? requestedMode : undefined;
      results = [...results, { field, mode, outcome: outcome ?? undefined, blocked }];
      stopped ||= outcome?.kind !== "done";
    }
    sending = false;
    if (owns() && !stopped && !acceptedInBlock) close();
    else void showResults();
  }

  /**
   * When the agent goes, Restore and Delete take the place of End, and what is above them can
   * shrink. Delete then begins no higher on the screen than End ended: a next press that was meant
   * for End must not meet it. See docs/specs/agent-settings.md.
   */
  let ends = $state<HTMLElement>();
  $effect.pre(() => {
    const isGone = present === null;
    const group = untrack(() => ends);
    if (!isGone) group?.style.removeProperty("margin-top");
    const end = isGone && group?.querySelector("[data-end-agent]")?.getBoundingClientRect();
    if (end) void tick().then(() => keepDeleteBelow(end));
  });
  function keepDeleteBelow(end: DOMRect): void {
    const remove = ends?.querySelector(".agent-actions .gone");
    const dialog = ends?.closest("dialog");
    if (!ends || !remove || !dialog) return;
    // The window is in the middle of the screen, so a margin moves the button by half of it only.
    for (let i = 0, margin = 0; i < 20; i += 1) {
      const { top, left } = remove.getBoundingClientRect();
      const short = end.bottom - top;
      if (short <= 0 || left >= end.right) return;
      if (dialog.scrollTop >= 1) dialog.scrollTop -= Math.ceil(short);
      else ends.style.marginTop = `${(margin += Math.ceil(short))}px`;
    }
  }

  const software = $derived(buildWords(lobby.builds.get(agentId)));

  // Session
  const modes = $derived(present === null ? [] : resetModes(present));
  const own = $derived(app.changes?.resets.get(agentId));
  const lastEnd = $derived(app.changes?.lastEnds.get(agentId));

  let confirming = $state<ResetMode | null>(null);
  function closeReset(sent: boolean): void {
    confirming = null;
    const accepted = own?.state === "accepted" || own?.state === "ended";
    if (sent && accepted) void tick().then(focusResults);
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
      heading.scrollIntoView?.({ block: "start" });
    });
  });
</script>

<svelte:window
  onkeydown={(event) => {
    const inside = resultArea?.closest("dialog")?.contains(document.activeElement);
    if (busy && event.key === "Tab" && inside) event.preventDefault();
  }}
/>

{#snippet notices()}
  <Notes {agentId} inSettings={open} />
  <LaunchNotes {agentId} />
  <div role="status">
    {#if resetting}
      <p>{t.resetting}</p>
    {:else if own?.state === "accepted"}
      <p>{t.accepted}</p>
    {:else if lastEnd !== undefined && (lastEnd.failure !== null || !switching)}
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

{#snippet pick(
  field: string,
  heading: string,
  current: string,
  options: readonly { value: string; name: string }[],
  value: string | null,
  set: (value: string | null) => void,
  missing = value,
)}
  <label for="{id}-{field}">{heading}</label>
  <select id="{id}-{field}" bind:value={() => value, set}>
    <option value={null}>{t.noChange}</option>
    {#if value !== null && !options.some((option) => option.value === value)}
      <option {value} disabled>{missing}</option>
    {/if}
    {#each options as option (option.value)}
      <option value={option.value}>{option.name}</option>
    {/each}
  </select>
  <p class="sub current">{current}</p>
{/snippet}

{#if open}
  <Dialog
    title={t.heading(name)}
    {busy}
    focusTitle
    closeAtHeading
    checkClosePress
    onclose={close}
    light={() =>
      !modelWanted && !effortWanted && !permissionWanted && !moveWanted && results.length === 0}
  >
    <fieldset disabled={busy}>
      {@render notices()}
      {#if cramped.current}
        <div class="sub"><AgentFacts {lobby} {agentId} pendingSetting={false} /></div>
      {/if}
      <!-- A narrow window has it here; a wider one beside the name. -->
      {#if narrow.current}{@render renameButton()}{/if}
      <div class="fields">
        {#if (rooms !== null && known) || target !== null}
          {@render pick(
            "room",
            t.moveTo,
            room === null ? t.roomUnknown : t.inRoom(label(room)),
            others.map((other) => ({ value: other.id, name: label(other) })),
            target,
            (value) => (target = value),
            targetName,
          )}
          {#if moveWanted && (live || moveBody === null)}
            <p role={counted !== null && counted.counts === null ? "alert" : "status"}>
              {moveBody === null ? t.roomUnknown : previewWords(counted)}
            </p>
            {#if counted?.counts != null}<Explanation
                keys={["roomActions.countsNote"]}
                subject="counts"
              />{/if}
          {/if}
        {/if}
        {#if models.length > 0 || chosenModel !== null}
          {@render pick(
            "model",
            t.model,
            t.current(model ?? i18n.t.permission.notKnown),
            models,
            chosenModel,
            (value) => {
              chosenModel = value;
              modelName = models.find((one) => one.value === value)?.name ?? "";
            },
            modelName || chosenModel,
          )}
        {/if}
        {#if efforts.length > 0 || chosenEffort !== null || cleared}
          {@render pick(
            "effort",
            t.effort,
            t.current(effort ?? i18n.t.permission.notKnown),
            efforts.map((value) => ({ value, name: value })),
            chosenEffort,
            (value) => {
              chosenEffort = value;
              cleared = false;
            },
          )}
        {/if}
        {#if cleared}<p role="status">{t.effortCleared}</p>{/if}
        {#if chosenEffort !== null && catalog === null}<p>{t.effortUnknown}</p>{/if}
      </div>
      <AgentPermission
        {lobby}
        {agentId}
        bind:wanted
        bind:this={permission}
        bind:heading={permissionHeading}
        onreapply={reapply}
        {acceptedInBlock}
      />
      {#if hold !== null}<p role="status">{hold}</p>{/if}
      {#if waitingEffort && !sending}<p role="status">
          {t.modelWait}
        </p>{/if}
      <div role="status" bind:this={resultArea} tabindex="-1">
        {#each results as { field, mode, outcome } (field)}
          <p>
            {field === "permission" ? i18n.t.launch.permission : t[field]}:
            {outcome?.kind === "done"
              ? field === "permission"
                ? i18n.t.permission.accepted
                : t.received
              : outcome?.kind === "refused"
                ? i18n.reason(outcome.reason)
                : outcome?.kind === "unconfirmed"
                  ? i18n.t.launch.unconfirmed
                  : t.unsent}
          </p>
          {#if mode !== undefined}<p>
              {i18n.t.permission.askedMode(i18n.t.launch.modes[mode] ?? mode)}
            </p>{/if}
        {/each}
      </div>
      <div class="pick end" bind:this={buttons}>
        <button class="btn" data-check-press onclick={close}>{i18n.t.matters.cancel}</button>
        <button
          class={["btn", "main", warns && "careful"]}
          data-check-press
          disabled={!ready}
          onclick={apply}
        >
          {t.apply}
        </button>
      </div>
    </fieldset>
    <DeliverySetting
      {agentId}
      present={present !== null}
      {otherBusy}
      bind:saving={savingDelivery}
    />
    <fieldset disabled={busy}>
      <div class="ends" bind:this={ends}>
        <p class="label">{t.session}</p>
        <button
          class="btn"
          onclick={() => {
            if (!busy && app.operator && app.workspace) app.workspace.eventsFor = { agentId };
          }}
        >
          {i18n.t.sessionEvents.title}
        </button>
        {#if modes.length > 0}
          <div class="pick">
            {#each modes as mode (mode)}
              <button
                class="btn gone"
                disabled={!live || resetting}
                onclick={() => (confirming = mode)}
              >
                {mode === "new" ? t.newSession : t.clearSession}
              </button>
            {/each}
          </div>
          {#if own?.state === "refused"}
            <p role="alert"><strong>{i18n.reason(own.reason ?? "")}</strong></p>
          {/if}
        {/if}
        <div class="clear-logs">
          <button
            class="btn gone"
            disabled={otherBusy || sessionToKeep == null || app.changes?.earlierLogs != null}
            onclick={() => {
              if (!busy && !otherBusy && app.operator) app.changes?.askToClearLogs(agentId, name);
            }}
          >
            {clearWords.title}
          </button>
          {#if sessionToKeep == null}<p class="sub">{clearWords.wait}</p>{/if}
        </div>
        <p class="label">{t.agent}</p>
        <RestartAgent {lobby} {agentId} />
        <ContinueSession {lobby} {agentId} />
        <div class="agent-actions">
          <EndAgent {lobby} {agentId} action="stop" />
          {#if known && !present}
            <OfflineActions {lobby} {agentId} />
          {/if}
        </div>
      </div>
      {#if software !== null}<p class="sub version">{t.software(software)}</p>{/if}
    </fieldset>
  </Dialog>
{:else}
  <div class="settings">{@render notices()}</div>
{/if}

{#if confirming !== null}
  <ResetSession {lobby} {agentId} mode={confirming} bind:sending onclose={closeReset} />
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
  .ends > button {
    justify-self: start;
  }
  .clear-logs {
    margin-block: 8px;
  }
  .ends:not(:has(button, p)) {
    display: none;
  }
  /* In a wide window the second column is kept for Delete even while End is the only button. */
  .agent-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    overflow-wrap: anywhere;
  }
  .agent-actions > :global(p) {
    grid-column: 1 / -1;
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
  .version {
    font-size: var(--fs-small);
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
    position: relative;
    z-index: 1;
    min-width: 0;
    max-width: 100%;
    min-height: 40px;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
  }
  .fields > .current {
    grid-column: var(--current-column, 2);
  }
  @media (max-width: 640px) {
    .settings {
      padding: 0 14px;
    }
    .fields {
      --current-column: 1;
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (max-width: 640px) {
    .agent-actions {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (width > 640px) {
    .agent-actions {
      max-width: min(30em, 50%);
      grid-template-columns: minmax(0, 1.22fr) minmax(0, 1fr);
    }
    .agent-actions > :global([data-end-agent]) {
      text-wrap: balance;
    }
    /* Side by side, the second button would get under Start of its confirmation. */
    .ends > .pick {
      max-width: 50%;
      flex-direction: column;
      align-items: flex-start;
    }
  }
</style>

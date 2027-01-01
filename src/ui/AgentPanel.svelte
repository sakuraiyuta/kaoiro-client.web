<script module lang="ts">
  const MIN = 400;
  const NORMAL = 560;
  const KEY = "kaoiro-client-ng.conversation-width";
  let chosen = $state(NORMAL);
  try {
    const saved = Number(localStorage.getItem(KEY));
    if (Number.isFinite(saved) && saved >= MIN) chosen = saved;
  } catch {
    // A page without storage still remembers the choice.
  }
</script>

<script lang="ts">
  import { flushSync, untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { Outcome } from "../protocol/connection";
  import { taskCount, tasksFor } from "../protocol/tasks";
  import type { LobbyState } from "../protocol/types";
  import AgentFacts from "./AgentFacts.svelte";
  import AgentSettings from "./AgentSettings.svelte";
  import Composer from "./Composer.svelte";
  import ConversationRequests from "./ConversationRequests.svelte";
  import { useApp } from "./context";
  import DeleteAgent from "./DeleteAgent.svelte";
  import { contextUse, isPresent, isWorking, mayBeConnected, nameOf, personaOf } from "./desks";
  import Face from "./Face.svelte";
  import PersonaTrigger from "./PersonaTrigger.svelte";
  import { focusDraft, modal } from "./focus";
  import HeldFiles from "./HeldFiles.svelte";
  import { CONTEXT_WARNING, stateLevel } from "./levels";
  import RenameAgent from "./RenameAgent.svelte";
  import RunningWork from "./RunningWork.svelte";
  import RestoreAgent from "./RestoreAgent.svelte";
  import { narrow, pageFocus } from "./screen";
  import Transcript from "./Transcript.svelte";
  import UsageLines from "./UsageLines.svelte";
  import { seatMark } from "./usage-words";
  import WorkPoints from "./WorkPoints.svelte";
  import { agentOf, waitingOf } from "./waiting";

  let { lobby, agentId, onclose }: { lobby: LobbyState; agentId: string; onclose: () => void } =
    $props();

  const app = useApp();
  const t = $derived(i18n.t);
  const tasks = $derived(tasksFor(app.link, app.operator, agentId));
  const count = $derived(taskCount(tasks));
  const id = $props.id();
  const agent = $derived(lobby.agents.get(agentId));
  const persona = $derived(personaOf(lobby, agentId));
  const name = $derived(nameOf(lobby, agentId));
  const context = $derived(agent === undefined ? null : contextUse(agent));
  const limit = $derived(seatMark(agent, app.operator));
  /** In a wide window the context and the limits are below the head; a viewer has no limits. */
  const limited = $derived(app.operator && agent !== undefined && isPresent(agent));
  /** A cut list left the agent out, so it may well be connected. */
  const unlisted = $derived(agent === undefined && lobby.agentsIncomplete);
  const present = $derived(mayBeConnected(lobby, agentId));
  let closer = $state<HTMLButtonElement>();
  let stopped = $state<Outcome["kind"] | null>(null);
  let stopping = $state(false);
  let settingsOpen = $state(false);
  let naming = $state<string | null>(null);

  function openConversation(dialog: HTMLDialogElement) {
    const show = modal(() => !stopping);
    const picture = dialog.querySelector<HTMLButtonElement>("[data-persona-picture]");
    // Let the browser find the original focus target and keep the picture in tab order.
    const skip = picture && !picture.disabled;
    if (skip) picture.disabled = true;
    try {
      const close = show(dialog);
      if (app.workspace?.reportFocus === agentId) {
        app.workspace.reportFocus = null;
        focusDraft(dialog.querySelector("textarea"));
      }
      return close;
    } finally {
      if (skip) picture.disabled = false;
    }
  }

  $effect(() => {
    const workspace = app.workspace;
    if (!app.operator || workspace?.permissionFocus !== agentId) return;
    if (present) settingsOpen = true;
    else workspace.permissionFocus = null;
  });

  let available = $state(document.documentElement.clientWidth);
  let drag = $state<{ id: number; x: number; start: number; preview: number } | null>(null);
  let doubleClick = false;
  const cap = $derived(Math.max(NORMAL, available - 160));
  const preferred = $derived(Math.max(MIN, drag?.preview ?? chosen));
  const width = $derived(Math.min(available, cap, preferred));

  function choose(value: number, from = width): void {
    const bounded = Math.max(MIN, Math.min(value, cap));
    if (bounded === from) return;
    chosen = bounded;
    try {
      localStorage.setItem(KEY, String(chosen));
    } catch {
      // The page keeps the choice in memory.
    }
  }

  $effect(() => {
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      available = root.clientWidth;
      if (cap === NORMAL) drag = null;
    });
    observer.observe(root);
    return () => observer.disconnect();
  });

  function startDrag(event: PointerEvent & { currentTarget: HTMLElement }): void {
    if (drag) return;
    doubleClick =
      event.isPrimary &&
      event.button === 0 &&
      (event.pointerType === "mouse" || event.pointerType === "pen");
    if (!doubleClick) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, start: width, preview: width };
  }

  function trackDrag(event: PointerEvent): void {
    if (drag?.id !== event.pointerId) return;
    if (event.type === "pointermove") {
      drag.preview = drag.start + drag.x - event.clientX;
      if (Math.abs(event.clientX - drag.x) > 4) doubleClick = false;
      return;
    }
    if (event.type === "pointerup") choose(width, Math.min(drag.start, cap));
    drag = null;
  }

  function resizeByKey(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.shiftKey || event.metaKey) return;
    const value = {
      ArrowLeft: width + 16,
      ArrowRight: width - 16,
      Home: MIN,
      End: cap,
      Enter: NORMAL,
    };
    if (!Object.hasOwn(value, event.key)) return;
    event.preventDefault();
    choose(value[event.key as keyof typeof value]);
  }

  let workHeading = $state(0);
  let firstWorkRow = $state(0);
  let readingControls = $state(0);
  let writing = $state<HTMLElement>();
  const free = $derived(!app.workspace?.drafts.get(agentId));
  /** Never over what is written there, blanks included. */
  function putBack(text: string): void {
    if (!free) return;
    app.workspace?.write(agentId, text);
    flushSync();
    focusDraft(writing?.querySelector("textarea") ?? null);
  }

  async function stop(): Promise<void> {
    if (stopping) return;
    stopping = true;
    app.workspace?.attachments.cancel(agentId, "stopped");
    stopped = (await app.request("interrupt", { agent_id: agentId })).kind;
    stopping = false;
  }

  // There is nothing left to look at. Its name goes with it.
  const isDeleted = $derived(lobby.deleted.has(agentId));
  let lastName = "";
  $effect(() => {
    if (!isDeleted) lastName = name;
    else {
      // Once: neither the notes nor the way back are a reason to do it again.
      untrack(() => {
        app.changes?.deleted(agentId, lastName || agentId);
        onclose();
      });
    }
  });

  const waiting = $derived(waitingOf(lobby, app.workspace?.seenErrors ?? new Set()));
  const requests = $derived(
    waiting
      .filter((item) => item.kind === "card" || item.kind === "question")
      .filter((item) => agentOf(item) === agentId),
  );

  // Opening the conversation is how a person looks at an error, unless they are elsewhere.
  $effect(() => {
    if (!pageFocus.current) return;
    for (const item of waiting) {
      if (item.kind === "error" && item.agentId === agentId) {
        app.workspace?.seenErrors.add(item.key);
      }
    }
  });
</script>

<svelte:window onblur={() => (drag = null)} />

{#snippet renameButton()}
  {#if app.operator && persona !== null}
    <button
      class="btn"
      data-control={id + "-rename"}
      disabled={app.link.phase !== "live"}
      aria-label={t.change.renameNamed(name)}
      onclick={() => (naming = name)}
    >
      {t.change.rename}
    </button>
  {/if}
{/snippet}

{#snippet settingsButton()}
  {#if app.operator && (narrow.current || persona !== null || settingsOpen)}
    <button class="btn" data-control={id + "-settings"} onclick={() => (settingsOpen = true)}>
      {t.settings.title}
    </button>
  {/if}
{/snippet}

{#snippet grip()}
  {#if cap > NORMAL}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (adjustable separator) -->
    <div
      class="grip"
      role="separator"
      tabindex="0"
      aria-orientation="vertical"
      aria-label={t.agent.width}
      aria-controls={id + "-conversation"}
      data-control={id}
      aria-valuemin={MIN}
      aria-valuemax={cap}
      aria-valuenow={width}
      onpointerdown={startDrag}
      onpointermove={trackDrag}
      onpointerup={trackDrag}
      onpointercancel={trackDrag}
      onlostpointercapture={trackDrag}
      onkeydown={resizeByKey}
      ondblclick={() => doubleClick && choose(NORMAL)}
    ></div>
  {/if}
{/snippet}

<!-- Nothing can be done with a deleted one, also not before the page went to its desk. -->
{#if !isDeleted}
  <dialog
    class="paper"
    id={id + "-conversation"}
    aria-labelledby={id}
    style:--preferred-width="{preferred}px"
    {@attach openConversation}
    {onclose}
  >
    <header class="wall">
      {#snippet portrait()}
        <Face
          {persona}
          state={agent?.state ?? (unlisted ? "unknown" : "disconnected")}
          {agent}
          height={narrow.current ? 48 : 104}
        />
      {/snippet}
      <span class={["portrait", { "has-points": count > 0 }]}>
        <WorkPoints {count} compact={narrow.current} />
        {#if app.operator && persona !== null && !persona.placeholder}
          <PersonaTrigger {persona} picture={portrait} />
        {:else}
          {@render portrait()}
        {/if}
      </span>
      <div>
        <div class="name">
          <h2 {id} data-control={id}>{name}</h2>
          {#if !narrow.current}
            {@render renameButton()}
            {@render settingsButton()}
          {/if}
        </div>
        {#if agent !== undefined}
          <p class="facts">
            <span class="mark" data-level={stateLevel(agent.state)}>
              {t.states[agent.state] ?? agent.state}
            </span>
            {#if narrow.current && context !== null && context >= CONTEXT_WARNING}
              <span class="unseen">{" · "}</span>
              <span class="mark" data-level="attention">{t.agent.context(context)}</span>
            {/if}
            {#if narrow.current && limit !== null}
              <span class="unseen">{" · "}</span>
              <span class="mark" data-level={limit.level}>{limit.words}</span>
            {/if}
          </p>
        {:else if persona === null}
          <p>{t.agent.unknown}</p>
        {:else}
          <p>
            <span class="mark" data-level={unlisted ? "attention" : "away"}>
              {unlisted ? t.agent.stateUnknown : t.states.disconnected}
            </span>
          </p>
        {/if}
        {#if !narrow.current}
          <AgentFacts {lobby} {agentId} limits={false} use={false} />
        {:else if !app.operator}
          <AgentFacts {lobby} {agentId} />
        {/if}
      </div>
      <form method="dialog">
        <button class="btn" bind:this={closer}>{t.agent.close}</button>
      </form>
    </header>
    {#if !narrow.current && agent !== undefined && (context !== null || limited)}
      <div class="use">
        <UsageLines {agent} limits={limited} context={context ?? null} beside />
      </div>
    {/if}
    {#if app.operator}
      <div
        class="reading"
        style:--work-heading="{workHeading + 1}px"
        style:--work-first-row="{firstWorkRow}px"
        style:--reading-controls="{readingControls}px"
      >
        <RunningWork {tasks} bind:heading={workHeading} bind:rowHeight={firstWorkRow} />
        <Transcript
          {lobby}
          {agentId}
          {grip}
          bind:controlsHeight={readingControls}
          field={present ? { empty: free, put: putBack } : undefined}
        >
          {#snippet beside()}
            {#if narrow.current}{@render settingsButton()}{/if}
          {/snippet}
          {#snippet notices()}
            <AgentSettings {lobby} {agentId} {renameButton} bind:open={settingsOpen} />
          {/snippet}
        </Transcript>
      </div>
      {#if naming !== null}
        <RenameAgent {lobby} {agentId} from={naming} onclose={() => (naming = null)} />
      {/if}
      <div class="write" bind:this={writing}>
        {#snippet stopButton()}
          <button
            data-check-press
            class="btn halt"
            disabled={app.link.phase !== "live" || stopping}
            onclick={stop}
          >
            {t.agent.stop}
          </button>
        {/snippet}
        <ConversationRequests
          items={requests}
          questionsPending={lobby.questions.kind === "unknown" &&
            app.link.capabilities.operator_questions === "v1"}
          control={id + "-requests"}
          {name}
          stop={isWorking(agent) ? stopButton : undefined}
          outcome={stopped === null ? undefined : t.agent.stopped[stopped]}
        />
        {#if present}
          <Composer {agentId} {name} headed />
        {:else}
          <p>{i18n.reason("agent_unavailable")}</p>
          {#if persona !== null}
            <div class="back">
              <RestoreAgent {lobby} {agentId} full />
              <DeleteAgent {lobby} {agentId} named />
            </div>
          {/if}
          {#if app.workspace?.attachments.holds(agentId)}
            <HeldFiles {agentId} onlast={() => closer?.focus()} />
          {/if}
        {/if}
      </div>
    {:else}
      {@render grip()}
    {/if}
  </dialog>
{/if}

<style>
  dialog {
    /* Apply the viewport limit in the same layout pass as the compact styles. */
    width: min(var(--preferred-width), 100%, max(560px, 100% - 160px));
    height: 100dvh;
    max-width: none;
    max-height: none;
    margin: 0 0 0 auto;
    padding: 0;
    border: 0;
    border-radius: 0;
  }
  dialog[open] {
    display: flex;
    flex-direction: column;
  }
  .grip {
    position: sticky;
    top: -14px;
    z-index: 1;
    height: var(--grip-height, 0px);
    /* Offset the log padding and cancel the grip's height in normal flow. */
    margin: -14px 0 calc(14px - var(--grip-height, 0px)) -20px;
    width: 8px;
    cursor: col-resize;
    background-image: radial-gradient(var(--edge), var(--edge));
    background-position: center;
    background-size: 100% 44px;
    background-repeat: no-repeat;
  }
  .grip:focus-visible {
    outline-offset: -3px;
  }
  dialog > .grip {
    position: absolute;
    top: 0;
    height: 100dvh;
    margin: 0;
  }
  dialog::backdrop {
    background: var(--veil);
  }
  header {
    display: flex;
    gap: 14px;
    align-items: flex-end;
    padding: 12px 20px 0;
    border-bottom: 7px solid var(--mat-edge);
  }
  .portrait {
    position: relative;
    align-self: flex-end;
  }
  .portrait:not(.has-points) {
    display: contents;
  }
  .portrait > :global(.points) {
    position: absolute;
    top: -10px;
    left: 50%;
    transform: translateX(-50%);
    width: max-content;
    height: 12px;
  }
  header > div {
    flex: 1;
    min-width: 0;
    padding-bottom: 10px;
    font-size: var(--fs-small);
    line-height: 1.5;
  }
  h2 {
    font-size: var(--fs-subject);
    overflow-wrap: anywhere;
  }
  /* What is said about the agent is quieter than its name and its state. */
  header > div > :global(:is(p, ul):not(.facts)) {
    color: var(--dim);
  }
  .name {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    align-items: center;
  }
  header form {
    align-self: flex-start;
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 8px;
    align-items: center;
  }
  .portrait > :global(.points:has(.number)) {
    top: 0;
    height: auto;
  }
  .reading {
    --reading-minimum: 120px;
    display: contents;
  }
  .reading:has(> :global(.running-work)) {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    /* Share the same space the transcript and its controls had on their own. */
    min-height: calc(var(--reading-controls) + var(--reading-minimum));
    --reading-controls-display: flow-root;
  }
  .reading:has(> :global(.running-work:not([open]))) {
    overflow-y: auto;
  }
  .reading:has(> :global(.running-work[open])) {
    container-type: size;
    --work-space: max(0px, calc(100cqh - var(--reading-controls)));
    --work-floor: min(var(--work-space), calc(var(--work-heading) + var(--work-first-row)));
    --reading-basis: clamp(
      0px,
      calc(var(--work-space) - var(--work-floor)),
      var(--reading-minimum)
    );
    --reading-min: 0px;
    --entries-padding: 14px;
  }
  .reading > :global(.running-work[open]) {
    min-height: max(var(--work-heading), var(--work-floor));
  }
  .reading:has(> :global(.running-work[open])) .grip {
    top: 0;
    margin-top: 0;
    margin-bottom: calc(0px - var(--grip-height, 0px));
  }
  .use {
    padding: 8px 20px 10px;
    border-bottom: 1px solid var(--line);
    font-size: var(--fs-small);
    line-height: 1.5;
  }
  .write {
    display: grid;
    gap: 10px;
    padding: 12px 20px 16px;
    border-top: 1px solid var(--line);
  }
  .back {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
    align-items: center;
  }
  @media (max-width: 640px) {
    dialog {
      overflow-y: auto;
    }
    header {
      gap: 12px;
      align-items: center;
      padding: 6px 14px 0;
      border-bottom-width: 4px;
    }
    .portrait > :global(.points) {
      top: -6px;
      height: 8px;
    }
    header :global(.face) {
      align-self: flex-end;
    }
    /* The state stands beside the name, and the marks take as few lines as they can. */
    header > div {
      display: flex;
      flex-wrap: wrap;
      gap: 0 8px;
      align-items: center;
      padding-bottom: 6px;
    }
    header > div > :global(:is(p, ul):not(.facts)) {
      flex-basis: 100%;
    }
    .facts {
      display: contents;
    }
    header .mark {
      line-height: 1.25;
    }
    header form {
      align-self: center;
      padding-bottom: 6px;
    }
    h2 {
      line-height: 1.3;
    }
    .reading:has(> :global(.running-work[open])) {
      --entries-padding: 10px;
    }
    .write {
      gap: 8px;
      padding: 8px 14px 10px;
    }
  }
</style>

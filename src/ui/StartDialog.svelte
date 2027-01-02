<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import { ModelReads } from "../models.svelte";
  import { BUNDLED } from "../protocol/parse";
  import {
    chosenSession,
    sessionOwners,
    validSession,
    type SessionChoice,
    type SessionScope,
  } from "../protocol/sessions";
  import { LaunchChoice } from "./choice.svelte";
  import { useApp } from "./context";
  import Dialog from "./Dialog.svelte";
  import {
    directories,
    firstDraft,
    keptEfforts,
    leavesNothing,
    type Choice,
    type Draft,
  } from "./launch";
  import LaunchFields from "./LaunchFields.svelte";
  import SessionPicker from "./SessionPicker.svelte";

  /** Starts one agent at a desk, or once more with the choices of a start that failed. */
  let {
    room,
    from = null,
    older = false,
    onclose,
  }: { room: string; from?: Draft | null; older?: boolean; onclose: () => void } = $props();

  const app = useApp();
  const t = $derived(i18n.t.launch);
  const hosts = $derived(app.link.lobby?.hosts ?? null);
  const rooms = $derived(app.link.lobby?.rooms ?? null);
  const live = $derived(app.link.phase === "live");

  const first = untrack(() => from ?? firstDraft(hosts, room, directories.read));
  let resuming = $state(untrack(() => older));
  // The session mode it opened with. A change of it keeps the dialog open, as a draft does.
  const openedResuming = untrack(() => older);
  const choice = new LaunchChoice(
    first,
    () => ({ hosts, rooms }),
    false,
    () => resuming,
  );
  // A start that is made once more has its effort already.
  if (untrack(() => from) !== null) choice.holdEffort();
  const reads = new ModelReads(untrack(() => app));
  let sending = $state(false);
  let refused = $state<string | null>(null);
  const past = $derived(i18n.t.past);
  const mode = $props.id();
  let selected = $state.raw<SessionChoice | null>(null);
  const hostLost = $derived(
    "host" in choice.lost || (choice.draft.host !== null && choice.host === undefined),
  );
  const scope = $derived.by((): SessionScope | null => {
    const { host, directory, engine } = choice.draft;
    if (!host || !directory || !engine) return null;
    const offered = hosts?.hosts.get(host)?.engines.find((row) => row.id === engine);
    if (!offered || (!BUNDLED.has(engine) && !offered.continuesSessions)) return null;
    return { host, directory, engine };
  });
  const picked = $derived(chosenSession(selected, scope, app.generation));
  const ready = $derived(
    app.operator &&
      live &&
      !sending &&
      choice.settled &&
      (!resuming ||
        (scope !== null &&
          picked !== null &&
          validSession(picked) &&
          !sessionOwners(app.link.lobby, scope.host).has(picked))),
  );

  const reasonId = `${mode}-reason`;
  const reason = $derived.by(() => {
    if (sending || ready) return null;
    if (!live) return { text: i18n.reason("not_connected"), shown: false };
    if (hosts === null) return { text: t.hostsUnknown, shown: true };
    if (hosts.hosts.size === 0 && !hosts.incomplete) return { text: t.noHosts, shown: true };
    const fields: Choice[] = [
      "host",
      "persona",
      "directory",
      "engine",
      "model",
      "effort",
      "mode",
      "sandbox",
      "approval",
      "room",
    ];
    for (const field of fields) {
      if (field === "host" && choice.draft.host !== null && choice.host === undefined)
        return { text: t.hostUnsure, shown: true };
      if (field === "model" && resuming) {
        if (scope === null) return { text: past.unsupported, shown: true };
        if (picked === null || !validSession(picked))
          return { text: i18n.t.copy.missing(past.list), shown: false };
      }
      if (field in choice.lost) {
        const value = choice.lost[field];
        if ((field === "sandbox" || field === "approval") && choice.axisOf(field).kind !== "chosen")
          return { text: t.taken(value == null ? null : choice.nameOf(field, value)), shown: true };
        return {
          text: value == null ? t.changed : t.gone(choice.nameOf(field, value)),
          shown: true,
        };
      }
      if (choice.holes.gone.includes(field)) {
        const value = choice.draft[field];
        return {
          text: value === null ? t.changed : t.unlisted(choice.nameOf(field, value)),
          shown: false,
        };
      }
      if (choice.holes.open.includes(field)) {
        if (field === "engine" && choice.options.engine.length === 0)
          return { text: t.noEngine, shown: false };
        return {
          text:
            choice.options[field].length === 0
              ? t.noChoices(t[field])
              : i18n.t.copy.missing(t[field]),
          shown: false,
        };
      }
    }
    return null;
  });

  $effect(() => choice.observe());
  // Once on each connection that is live. A refusal or no reply means that nothing is kept.
  $effect(() => {
    void app.generation;
    if (!live) return;
    untrack(() => {
      const channel = app.channel();
      void channel?.request("launch_defaults", {}).then((outcome) => {
        if (channel.current()) choice.keep(keptEfforts(outcome));
      });
    });
  });
  $effect(() => reads.observe(choice.readable === null ? [] : [choice.readable]));
  onDestroy(() => reads.end());
  // What was refused is not what is chosen now.
  $effect(() => {
    void JSON.stringify(choice.draft);
    untrack(() => (refused = null));
  });

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!ready) return;
    refused = null;
    sending = true;
    choice.holdEffort();
    const outcome = await app.launches?.start(
      $state.snapshot(choice.draft),
      resuming ? picked : null,
    );
    sending = false;
    if (outcome?.kind === "refused") refused = outcome.reason;
    else onclose();
  }
</script>

<Dialog
  title={t.title}
  busy={sending}
  light={choice.untouched && picked === null && resuming === openedResuming}
  {onclose}
>
  {#if hosts === null}
    <p role="status">{t.hostsUnknown}</p>
  {:else if hosts.hosts.size === 0 && !hosts.incomplete}
    <p role="status">{t.noHosts}</p>
  {/if}
  {#if hosts?.incomplete}<p role="status">{t.hostsCut}</p>{/if}
  <form onsubmit={submit}>
    <LaunchFields {choice} {reads} {resuming} disabled={sending}>
      {#snippet session()}
        <label>
          <input
            type="radio"
            name={mode}
            checked={!resuming}
            disabled={sending}
            onchange={() => {
              resuming = false;
              selected = null;
            }}
          />
          {past.newMode}
        </label>
        <label>
          <input
            type="radio"
            name={mode}
            checked={resuming}
            disabled={sending || scope === null}
            onchange={() => {
              resuming = true;
              selected = null;
            }}
          />
          {past.older}
        </label>
        {#if resuming && scope}
          <SessionPicker {scope} bind:selected disabled={sending} />
        {:else if resuming && choice.host && choice.draft.directory && choice.engine}
          <p role="status">{past.unsupported}</p>
        {/if}
      {/snippet}
    </LaunchFields>
    {#if resuming && hostLost}<p role="status">{past.failure}</p>{/if}
    {#if refused !== null}
      <div role="alert">
        <p>
          <strong>
            {t.refused(
              resuming && refused === "already_running"
                ? past.occupiedReport
                : i18n.reason(refused),
            )}
          </strong>
        </p>
        {#if !leavesNothing(refused)}<p>{t.leftover}</p>{/if}
      </div>
    {/if}
    <p id={reason?.shown ? undefined : reasonId} role="status">
      {reason?.shown ? "" : (reason?.text ?? "")}
    </p>
    {#if reason?.shown}<p id={reasonId}>{reason.text}</p>{/if}
    <div class="actions">
      <button type="button" class="btn" disabled={sending} onclick={onclose}>
        {i18n.t.matters.cancel}
      </button>
      <button
        class={["btn", "main", choice.warning !== null && "careful"]}
        disabled={!ready}
        aria-describedby={reason ? reasonId : undefined}
      >
        {sending ? t.asking : t.go}
      </button>
    </div>
  </form>
</Dialog>

<style>
  form {
    display: grid;
    gap: 10px;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: flex-end;
  }
</style>

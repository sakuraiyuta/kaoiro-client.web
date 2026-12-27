<script lang="ts">
  import { untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { Room } from "../protocol/types";
  import { useApp } from "./context";
  import { roomLabel } from "./desks";
  import Dialog from "./Dialog.svelte";
  import Face from "./Face.svelte";
  import {
    axesOf,
    CLAUDE,
    directories,
    engineValues,
    firstDraft,
    hostValues,
    leavesNothing,
    missing,
    optionsOf,
    withdrawn,
    type Axis,
    type Choice,
    type Draft,
  } from "./launch";

  /** Starts one agent at a desk, or once more with the choices of a start that failed. */
  let {
    room,
    from = null,
    onclose,
  }: { room: string; from?: Draft | null; onclose: () => void } = $props();

  const app = useApp();
  const t = $derived(i18n.t.launch);
  const id = $props.id();
  const hosts = $derived(app.link.lobby?.hosts ?? null);
  const rooms = $derived(app.link.lobby?.rooms?.rooms ?? []);
  const live = $derived(app.link.phase === "live");

  const first = untrack(() => from ?? firstDraft(hosts, room, directories.read));
  let draft = $state<Draft>({ ...first });
  /** Choices that a new list took away, with what was chosen. Each has to be settled again. */
  let lost = $state<Partial<Record<Choice, string | null>>>({});
  let sending = $state(false);
  let refused = $state<string | null>(null);

  const options = $derived(
    optionsOf(
      draft,
      hosts,
      rooms.map((other) => other.id),
    ),
  );
  const holes = $derived(missing(draft, options));
  const gone = $derived(withdrawn(draft, holes.gone, hosts, app.link.lobby?.rooms ?? null));
  const host = $derived(draft.host === null ? undefined : hosts?.hosts.get(draft.host));
  const engine = $derived(host?.engines.find((other) => other.id === draft.engine));
  const axes = $derived(engine === undefined ? null : axesOf(engine));
  /** What was chosen is shown also while the host is not known to be there. */
  const axisOf = (name: "sandbox" | "approval"): Axis =>
    axes?.[name] ?? { kind: draft[name] === null ? "unknown" : "chosen" };
  const settled = $derived(
    holes.gone.length === 0 && holes.open.length === 0 && Object.keys(lost).length === 0,
  );
  const ready = $derived(live && !sending && hosts !== null && settled);
  /** Hidden only while there was never anything to choose. */
  const asksHost = $derived(
    first.host === null || "host" in lost || hosts?.incomplete || (hosts?.hosts.size ?? 0) > 1,
  );

  // Nothing takes the place of a choice that is gone: it has to be made again.
  $effect(() => {
    if (gone.length === 0) return;
    const taken = Object.fromEntries(gone.map((field) => [field, draft[field]]));
    const none = Object.fromEntries(gone.map((field) => [field, null]));
    untrack(() => {
      lost = { ...lost, ...taken };
      Object.assign(draft, none);
    });
  });
  // A permission that can be chosen from now on has not been chosen yet.
  $effect(() => {
    const open = holes.open.filter((field) => field === "sandbox" || field === "approval");
    if (!open.some((field) => !(field in lost))) return;
    untrack(() => (lost = { ...Object.fromEntries(open.map((field) => [field, null])), ...lost }));
  });

  function choose(field: Choice, value: string): void {
    refused = null;
    let below: Partial<Draft> = {};
    if (field === "host") below = hostValues(hosts?.hosts.get(value), directories.read(value));
    if (field === "engine") {
      below = engineValues(host?.engines.find((other) => other.id === value));
    }
    if (field === "model") below = { effort: "" };
    if (field === "sandbox") below = { network: false };
    Object.assign(draft, below, { [field]: value });
    settle([field, ...Object.keys(below)]);
  }

  function settle(fields: readonly string[]): void {
    lost = Object.fromEntries(Object.entries(lost).filter(([name]) => !fields.includes(name)));
  }

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!ready) return;
    refused = null;
    sending = true;
    const outcome = await app.launches?.start($state.snapshot(draft));
    sending = false;
    if (outcome?.kind === "refused") refused = outcome.reason;
    else onclose();
  }

  const label = (of: Room) => roomLabel(of, i18n.t.desks.waitingRoom, rooms);
  const nameOf = (field: Choice, value: string): string => {
    if (value === "") return t.byDefault;
    if (field === "persona") return host?.personas.find((one) => one.id === value)?.name ?? value;
    if (field === "model") return engine?.models.find((one) => one.value === value)?.name ?? value;
    if (field === "mode") return t.modes[value] ?? value;
    if (field === "sandbox") return t.sandboxes[value] ?? value;
    if (field === "approval") return t.approvals[value] ?? value;
    if (field === "room") {
      const found = rooms.find((one) => one.id === value);
      return found === undefined ? value : label(found);
    }
    return value;
  };
  const persona = $derived(host?.personas.find((one) => one.id === draft.persona) ?? null);
  const untouched = $derived(JSON.stringify(draft) === JSON.stringify(first));
</script>

{#snippet field(name: Choice, title: string)}
  <label for="{id}-{name}">{title}</label>
  <div>
    <select
      id="{id}-{name}"
      disabled={sending}
      value={draft[name]}
      aria-describedby={name in lost ? `${id}-${name}-lost` : undefined}
      onchange={(event) => choose(name, event.currentTarget.value)}
    >
      <option value={null} disabled>{t.choose}</option>
      {#if draft[name] !== null && !options[name].includes(draft[name])}
        <!-- Chosen, and not known now whether it is offered. -->
        <option value={draft[name]} disabled>{nameOf(name, draft[name])}</option>
      {/if}
      {#each options[name] as value (value)}
        <option {value}>{nameOf(name, value)}</option>
      {/each}
    </select>
    {#if name in lost}
      <p class="lost" id="{id}-{name}-lost" role="alert">
        {lost[name] == null ? t.changed : t.gone(nameOf(name, lost[name]))}
      </p>
    {/if}
  </div>
{/snippet}

{#snippet axis(name: "sandbox" | "approval", title: string, of: Axis)}
  {#if of.kind === "chosen"}
    {@render field(name, title)}
  {:else}
    <span class="label">{title}</span>
    <div>
      <p>
        {#if of.kind === "unknown"}{t.unknown}{:else if of.value === null}{t.fixedUnknown}{:else}
          {t.fixed(nameOf(name, of.value))}
        {/if}
      </p>
      {#if name in lost}
        <p class="lost" role="alert">
          {t.taken(lost[name] == null ? null : nameOf(name, lost[name]))}
        </p>
        <button type="button" class="btn" disabled={sending} onclick={() => settle([name])}>
          {t.accept}
        </button>
      {/if}
    </div>
  {/if}
{/snippet}

<Dialog title={t.title} busy={sending} light={untouched} {onclose}>
  {#if hosts === null}
    <p role="status">{t.hostsUnknown}</p>
  {:else if hosts.hosts.size === 0 && !hosts.incomplete}
    <p role="status">{t.noHosts}</p>
  {/if}
  {#if hosts?.incomplete}<p role="status">{t.hostsCut}</p>{/if}
  <form onsubmit={submit}>
    {#if draft.host === null ? (hosts?.hosts.size ?? 0) > 0 : asksHost || host === undefined}
      {@render field("host", t.host)}
    {/if}
    {#if draft.host !== null}
      {#if host === undefined}<p class="wide sub" role="status">{t.hostUnsure}</p>{/if}
      {#if persona !== null}
        <span></span><Face {persona} state="idle" height={72} />
      {/if}
      {@render field("persona", t.persona)}
      <label for="{id}-name">{t.name}</label>
      <input id="{id}-name" readonly={sending} placeholder={t.nameHint} bind:value={draft.name} />
      {@render field("directory", t.directory)}
      {#if host?.engines.length === 0}<p class="wide">{t.noEngine}</p>{/if}
      {@render field("engine", t.engine)}
      {#if draft.engine !== null}
        {#if options.model.length > 1 || "model" in lost || host === undefined}
          {@render field("model", t.model)}
        {/if}
        {#if options.effort.length > 1 || "effort" in lost || host === undefined}
          {@render field("effort", t.effort)}
        {/if}
        <h3 class="wide">{t.permission}</h3>
        {#if draft.engine === CLAUDE}
          {@render field("mode", t.mode)}
        {:else}
          {@render axis("sandbox", t.sandbox, axisOf("sandbox"))}
          {#if draft.sandbox === "workspace-write"}
            <span></span>
            <label class="check">
              <input type="checkbox" disabled={sending} bind:checked={draft.network} />
              {t.network}
            </label>
          {/if}
          {@render axis("approval", t.approval, axisOf("approval"))}
        {/if}
        {#if draft.mode === "bypassPermissions" || draft.sandbox === "danger-full-access"}
          <p class="wide warn"><strong>{t.warnOpen}</strong></p>
        {:else if draft.engine !== CLAUDE && axisOf("sandbox").kind !== "chosen"}
          <p class="wide warn"><strong>{t.warnUnknown}</strong></p>
        {/if}
        <p class="wide sub">{t.permissionNote}</p>
        <label for="{id}-prompt">{t.prompt}</label>
        <textarea
          id="{id}-prompt"
          rows="3"
          readonly={sending}
          placeholder={t.promptHint}
          bind:value={draft.prompt}></textarea>
      {/if}
    {/if}
    {@render field("room", t.room)}
    {#if refused !== null}
      <div class="wide" role="alert">
        <p><strong>{t.refused(i18n.reason(refused))}</strong></p>
        {#if !leavesNothing(refused)}<p>{t.leftover}</p>{/if}
      </div>
    {/if}
    <div class="wide actions">
      <button type="button" class="btn" disabled={sending} onclick={onclose}>
        {i18n.t.matters.cancel}
      </button>
      <button class="btn main" disabled={!ready}>{sending ? t.asking : t.go}</button>
    </div>
  </form>
</Dialog>

<style>
  form {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 10px 14px;
    align-items: center;
    font-size: 14px;
  }
  .wide {
    grid-column: 1 / -1;
  }
  label,
  .label,
  h3 {
    font-size: 13px;
    font-weight: 700;
  }
  h3 {
    padding-top: 8px;
    border-top: 1px solid var(--line);
  }
  .check {
    display: flex;
    gap: 8px;
    align-items: center;
    min-height: 40px;
    font-weight: 400;
  }
  select,
  textarea,
  input:not([type]) {
    width: 100%;
    min-width: 0;
    min-height: 40px;
    padding: 7px 10px;
    border: 1px solid var(--sub);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
    font: inherit;
  }
  textarea {
    resize: vertical;
  }
  .lost,
  .warn {
    color: var(--red);
  }
  .lost {
    margin-top: 4px;
    font-size: 13px;
  }
  .sub {
    color: var(--sub);
    font-size: 13px;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: flex-end;
  }
  @media (max-width: 640px) {
    form {
      grid-template-columns: minmax(0, 1fr);
      gap: 4px;
    }
    form > :global(:is(label, .label)) {
      margin-top: 6px;
    }
    form > span:empty {
      display: none;
    }
  }
</style>

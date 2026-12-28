<script lang="ts">
  import type { CopyRow, TeamCopy } from "../copying.svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { ModelReads } from "../models.svelte";
  import Face from "./Face.svelte";
  import { CLAUDE, leavesNothing, type Axis, type Choice } from "./launch";
  import LaunchFields from "./LaunchFields.svelte";
  import ModelReading from "./ModelReading.svelte";

  /** One agent of a team that is copied: what would be sent, and what became of it. */
  let { copy, row, reads }: { copy: TeamCopy; row: CopyRow; reads: ModelReads } = $props();

  const t = $derived(i18n.t.copy);
  const w = $derived(i18n.t.launch);
  const id = $props.id();
  const { choice, source, name } = $derived(row);
  const { draft, first } = $derived(choice);
  const persona = $derived(choice.host?.personas.find(({ id }) => id === draft.persona) ?? null);
  const canChange = $derived(copy.canChange(row));
  let isChanging = $state(false);

  const labels = $derived<Record<Choice | "network", string>>({
    host: w.host,
    persona: w.persona,
    directory: w.directory,
    engine: w.engine,
    model: w.model,
    effort: w.effort,
    mode: w.mode,
    sandbox: w.sandbox,
    approval: w.approval,
    network: w.networkField,
    room: w.room,
  });
  /** What the person still has to choose, in the order of the fields. */
  const open = $derived.by(() => {
    const { open: empty, network } = choice.holes;
    const fields = new Set<string>([...empty, ...Object.keys(choice.lost)]);
    if (network) fields.add("network");
    return Object.entries(labels)
      .filter(([field]) => fields.has(field))
      .map(([, label]) => label);
  });

  const isSameEngine = $derived(draft.host === first.host && draft.engine === first.engine);
  const isSamePermission = $derived(
    isSameEngine &&
      (["mode", "sandbox", "network", "approval"] as const).every(
        (field) => draft[field] === first[field],
      ),
  );
  const from = $derived(
    isSamePermission && (source.permission === "asked" || source.permission === "reported")
      ? t.permission[source.permission]
      : null,
  );

  /** What applies to an axis for which the host takes no choice. */
  function fixedWords(name: "sandbox" | "approval", axis: Axis): string | null {
    if (axis.kind === "unknown") return `${labels[name]}: ${w.unknown}`;
    if (axis.kind === "fixed") {
      const fixed = axis.value === null ? w.fixedUnknown : w.fixed(choice.nameOf(name, axis.value));
      return `${labels[name]}: ${fixed}`;
    }
    return null;
  }
  const permission = $derived.by(() => {
    if (draft.engine === null) return "—";
    const network = draft.network === null ? null : draft.network ? w.networkOn : w.networkOff;
    const word = (field: "mode" | "sandbox" | "approval") => {
      const value = draft[field];
      return value === null ? null : choice.nameOf(field, value);
    };
    const join = (parts: (string | null)[]) => parts.filter((part) => part !== null).join(" · ");
    const isMode = draft.engine === CLAUDE;
    const asked = isMode
      ? join([word("mode")])
      : join([
          word("sandbox"),
          draft.sandbox === "workspace-write" ? network : null,
          word("approval"),
        ]);
    // Where it is from is said of what is asked for only.
    const chosen = asked === "" ? null : from === null ? asked : `${asked} (${from})`;
    const fixed = isMode
      ? []
      : (["sandbox", "approval"] as const).map((name) => fixedWords(name, choice.axisOf(name)));
    return join([chosen, ...fixed]) || "—";
  });
  function directory(chosen: string): string {
    if (draft.directory === null) return row.looking ? t.looking : chosen;
    const isSaved = draft.host === first.host && draft.directory === row.saved;
    return isSaved ? `${chosen} (${t.savedDirectory})` : chosen;
  }
  /** Everything that would be sent, or what stands for it. */
  const values = $derived.by((): [string, string][] => {
    const word = (field: Choice) => {
      const value = draft[field];
      return value === null ? "—" : choice.nameOf(field, value);
    };
    const own = draft.name.trim();
    return [
      [w.persona, own === "" ? word("persona") : `${word("persona")} (${own})`],
      [w.host, word("host")],
      [w.directory, directory(word("directory"))],
      [w.engine, word("engine")],
      [w.model, word("model")],
      [w.effort, word("effort")],
      [w.permission, permission],
    ];
  });
  /** What of the agent is not taken over, as long as its host and engine are. */
  const notes = $derived.by((): string[] => {
    if (!isSameEngine) return [];
    const { notCopied, notAsked } = source;
    const said: string[] = [];
    if (notCopied.model !== null && draft.model === "") {
      said.push(t.notCopied(w.model, choice.nameOf("model", notCopied.model)));
    }
    if (notCopied.effort !== null && draft.effort === "") {
      said.push(t.notCopied(w.effort, notCopied.effort));
    }
    for (const axis of ["sandbox", "approval"] as const) {
      const value = notAsked[axis];
      if (value !== null && choice.engine !== undefined && draft[axis] === null) {
        const isAsked = source.permission === "asked";
        said.push(t.notAsked(labels[axis], choice.nameOf(axis, value), isAsked));
      }
    }
    if (isSamePermission && source.permission === "failed") said.push(t.failed);
    if (isSamePermission && source.permission === "unknown") said.push(t.unknown);
    return said;
  });

  const result = $derived.by(() => {
    const { result } = row;
    if (result === null) return null;
    if (result.kind === "refused") return w.refused(i18n.reason(result.reason));
    if (result.kind === "skipped") return t.skipped[result.why];
    return result.kind === "unknown" ? t.unknownResult : t[result.kind];
  });
  const mayBeLeft = $derived(row.result?.kind === "refused" && !leavesNothing(row.result.reason));
</script>

<div class="head">
  <input id="{id}-take" type="checkbox" disabled={!copy.isOpen} bind:checked={row.taken} />
  {#if persona !== null}<Face {persona} state="idle" height={40} />{/if}
  <label for="{id}-take">{t.take(name)}</label>
</div>
{#if source.isUnnamed}
  <p class="sub">{t.unnamed}</p>
{:else if row.isConnected !== true}
  <p class="sub">{row.isConnected === null ? t.unsure : t.away}</p>
{/if}
{#if row.taken}
  <dl>
    {#each values as [label, value] (label)}
      <div>
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>
    {/each}
  </dl>
  {#each notes as note (note)}<p class="sub">{note}</p>{/each}
  {#if choice.warning !== null}
    <p>
      <strong class="mark" data-level="attention">
        {choice.warning === "open" ? w.warnOpen : w.warnUnknown}
      </strong>
    </p>
  {/if}
  {#if choice.isUnsure && canChange}<p class="sub">{w.hostUnknown}</p>{/if}
  {#if open.length > 0 && canChange}
    <p class="warn">{t.missing(open.join(" · "))}</p>
  {/if}
  {#if choice.unlisted !== null && !isChanging}
    <p class="warn">{w.unlisted(draft[choice.unlisted]!)}</p>
    {#if canChange}<ModelReading {reads} {choice} />{/if}
  {/if}
  {#if result !== null}
    <div role="status">
      <p><strong>{result}</strong></p>
      {#if mayBeLeft}<p>{w.leftover}</p>{/if}
    </div>
  {/if}
  {#if canChange}
    <div class="actions">
      <button
        type="button"
        class="btn"
        aria-expanded={isChanging}
        onclick={() => (isChanging = !isChanging)}
      >
        {isChanging ? t.changed : t.change(name)}
      </button>
      {#if !copy.isOpen}
        <button
          type="button"
          class={["btn", choice.warning !== null && "main careful"]}
          disabled={!copy.canAsk(row)}
          onclick={() => void copy.askAgain(row)}
        >
          {t.ask(name)}
        </button>
      {/if}
    </div>
    {#if mayBeLeft}<p class="sub">{t.twice}</p>{/if}
    {#if isChanging}<LaunchFields {choice} {reads} disabled={!canChange} />{/if}
  {/if}
{/if}

<style>
  .head {
    display: flex;
    gap: 10px;
    align-items: center;
    min-height: 40px;
  }
  .head label {
    flex: 1;
    padding: 10px 0;
    font-weight: 700;
    overflow-wrap: anywhere;
  }
  input[type="checkbox"] {
    flex: none;
    width: 20px;
    height: 20px;
  }
  dl {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 14px;
    margin: 4px 0;
  }
  dl div {
    display: flex;
    gap: 6px;
    min-width: 0;
  }
  dt {
    flex: none;
    font-weight: 700;
    font-size: var(--fs-small);
    color: var(--sub);
  }
  dd {
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere;
  }
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 6px 0;
  }
</style>

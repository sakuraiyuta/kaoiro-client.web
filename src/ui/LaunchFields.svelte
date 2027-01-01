<script lang="ts">
  import Explanation from "./Explanation.svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { Snippet } from "svelte";
  import type { ModelReads } from "../models.svelte";
  import type { LaunchChoice } from "./choice.svelte";
  import { useApp } from "./context";
  import Face from "./Face.svelte";
  import PersonaTrigger from "./PersonaTrigger.svelte";
  import { CLAUDE, type Axis, type Choice } from "./launch";
  import ModelReading from "./ModelReading.svelte";

  /** The fields of a start: of one agent, or of one row of a copied team. */
  let {
    choice,
    reads,
    disabled,
    session,
    resuming = false,
  }: {
    choice: LaunchChoice;
    reads: ModelReads;
    disabled: boolean;
    session?: Snippet;
    resuming?: boolean;
  } = $props();

  const app = useApp();
  const t = $derived(i18n.t.launch);
  const id = $props.id();
  const { draft, lost, hosts, host, options } = $derived(choice);
  /** Hidden only while there was never anything to choose. */
  const asksHost = $derived(
    choice.isCopy ||
      choice.first.host === null ||
      "host" in lost ||
      hosts?.incomplete ||
      (hosts?.hosts.size ?? 0) > 1,
  );
  const persona = $derived(host?.personas.find((one) => one.id === draft.persona) ?? null);
</script>

{#snippet field(name: Choice, title: string)}
  <label for="{id}-{name}">{title}</label>
  <div>
    <select
      id="{id}-{name}"
      {disabled}
      value={draft[name]}
      aria-describedby={name in lost || name === choice.unlisted ? `${id}-${name}-lost` : undefined}
      onchange={(event) => choice.choose(name, event.currentTarget.value)}
    >
      <option value={null} disabled>{t.choose}</option>
      {#if draft[name] !== null && !options[name].includes(draft[name])}
        <!-- Chosen, and not known now whether it is offered. -->
        <option value={draft[name]} disabled>{choice.nameOf(name, draft[name])}</option>
      {/if}
      {#each options[name] as value (value)}
        <option {value}>{choice.nameOf(name, value)}</option>
      {/each}
    </select>
    {#if name in lost}
      <p class="lost" id="{id}-{name}-lost" role="alert">
        {lost[name] == null ? t.changed : t.gone(choice.nameOf(name, lost[name]))}
      </p>
    {:else if name === choice.unlisted}
      <p class="lost" id="{id}-{name}-lost">{t.unlisted(draft[name]!)}</p>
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
          {t.fixed(choice.nameOf(name, of.value))}
        {/if}
      </p>
      {#if name in lost}
        <p class="lost" role="alert">
          {t.taken(lost[name] == null ? null : choice.nameOf(name, lost[name]))}
        </p>
        <button type="button" class="btn" {disabled} onclick={() => choice.settle([name])}>
          {t.accept}
        </button>
      {/if}
    </div>
  {/if}
{/snippet}

<div class="fields">
  {#if draft.host === null ? (hosts?.hosts.size ?? 0) > 0 : asksHost || host === undefined}
    {@render field("host", t.host)}
  {/if}
  {#if draft.host !== null}
    {#if host === undefined}<p class="wide sub" role="status">{t.hostUnsure}</p>{/if}
    {#if persona !== null}
      <span></span>
      <div class="portrait">
        <Face {persona} state="idle" height={72} />
        {#if app.operator}<PersonaTrigger {persona} {disabled} />{/if}
      </div>
    {/if}
    {@render field("persona", t.persona)}
    <label for="{id}-name">{t.name}</label>
    <input
      id="{id}-name"
      readonly={disabled}
      placeholder={t.nameHint}
      bind:value={choice.draft.name}
    />
    {@render field("directory", t.directory)}
    {#if host?.engines.length === 0}<p class="wide">{t.noEngine}</p>{/if}
    {@render field("engine", t.engine)}
    {#if session}<div class="wide">{@render session()}</div>{/if}
    {#if draft.engine !== null}
      {#if options.model.length > 1 || draft.model !== "" || host === undefined}
        {@render field("model", t.model)}
      {/if}
      {#if choice.readable !== null}
        <span></span><ModelReading {reads} {choice} {disabled} />
      {/if}
      {#if !(resuming && draft.engine === "muse") && (options.effort.length > 1 || draft.effort !== "" || host === undefined)}
        {@render field("effort", t.effort)}
      {/if}
      <h3 class="wide">{t.permission}</h3>
      <Explanation keys={["launch.permissionNote"]} subject="permission" />
      {#if draft.engine === CLAUDE}
        {@render field("mode", t.mode)}
      {:else}
        {@render axis("sandbox", t.sandbox, choice.axisOf("sandbox"))}
        {#if draft.sandbox === "workspace-write"}
          {#if choice.isCopy}
            <label for="{id}-network">{t.networkField}</label>
            <!-- Not chosen yet is a state of its own here. -->
            <select
              id="{id}-network"
              {disabled}
              value={draft.network}
              onchange={(event) => (choice.draft.network = event.currentTarget.value === "true")}
            >
              <option value={null} disabled>{t.choose}</option>
              <option value={true}>{t.networkOn}</option>
              <option value={false}>{t.networkOff}</option>
            </select>
          {:else}
            <span></span>
            <label class="check">
              <input type="checkbox" {disabled} bind:checked={choice.draft.network} />
              {t.network}
            </label>
          {/if}
        {/if}
        {@render axis("approval", t.approval, choice.axisOf("approval"))}
      {/if}
      {#if choice.warning !== null}
        <p class="wide">
          <strong class="mark" data-level="attention">
            {choice.warning === "open" ? t.warnOpen : t.warnUnknown}
          </strong>
        </p>
      {/if}
      {#if !choice.isCopy && !resuming}
        <label for="{id}-prompt">{t.prompt}</label>
        <textarea
          id="{id}-prompt"
          rows="3"
          readonly={disabled}
          placeholder={t.promptHint}
          bind:value={choice.draft.prompt}></textarea>
      {/if}
    {/if}
  {/if}
  {#if !choice.isCopy}{@render field("room", t.room)}{/if}
</div>

<style>
  .fields {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 10px 14px;
    align-items: center;
  }
  .portrait {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .wide {
    grid-column: 1 / -1;
  }
  label,
  .label,
  h3 {
    font-size: var(--fs-small);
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
    border: 1.5px solid var(--edge);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
    font: inherit;
  }
  textarea {
    resize: vertical;
  }
  .lost {
    margin-top: 4px;
  }
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  @media (max-width: 640px) {
    .fields {
      grid-template-columns: minmax(0, 1fr);
      gap: 4px;
    }
    .fields > :global(:is(label, .label)) {
      margin-top: 6px;
    }
    .fields > span:empty {
      display: none;
    }
  }
</style>

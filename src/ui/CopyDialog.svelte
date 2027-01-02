<script lang="ts">
  import Explanation from "./Explanation.svelte";
  import { onDestroy, untrack } from "svelte";
  import { TeamCopy } from "../copying.svelte";
  import { i18n } from "../i18n/index.svelte";
  import { ModelReads } from "../models.svelte";
  import { useApp } from "./context";
  import CopyRow from "./CopyRow.svelte";
  import Dialog from "./Dialog.svelte";
  import { nameProblem } from "./limits";

  /** Makes a new desk and starts agents at it like those of another one. */
  let {
    desk,
    agentIds,
    onclose,
  }: { desk: string; agentIds: readonly string[]; onclose: () => void } = $props();

  const app = useApp();
  const t = $derived(i18n.t.copy);
  const id = $props.id();
  // What is asked for belongs to this login, also when an answer comes during the next one.
  const { changes, launches } = untrack(() => app);
  const refused = { kind: "refused", reason: "not_connected" } as const;
  const copy = new TeamCopy(
    untrack(() => agentIds),
    {
      link: () => app.link,
      generation: () => app.generation,
      operator: () => app.operator,
      read: (event, payload) => app.request(event, payload),
      create: async (name) =>
        (await changes?.send("create_room", { name }, { kind: "room" })) ?? refused,
      start: async (draft) => (await launches?.start(draft)) ?? refused,
    },
  );
  const reads = new ModelReads(untrack(() => app));
  /** Where the models may still matter. */
  const places = $derived(
    copy.rows.flatMap((row) => (copy.canChange(row) ? (row.choice.readable ?? []) : [])),
  );
  const problem = $derived(nameProblem(copy.name));
  /** Where to go once the person agreed to drop what was not started. */
  let leaving = $state.raw<{ desk: string | null } | null>(null);
  const asked = $derived(copy.left.length > 0 ? leaving : null);
  /** One of the agents that would be started has a warning. */
  const warns = $derived(copy.rows.some((row) => row.taken && row.choice.warning !== null));

  $effect(() => copy.observe());
  $effect(() => untrack(() => void copy.look()));
  $effect(() => reads.observe(places));
  onDestroy(() => {
    copy.end();
    reads.end();
  });

  function leave(to: string | null): void {
    if (copy.busy) return;
    if (copy.left.length > 0 && asked === null) leaving = { desk: to };
    else {
      const { isListed } = copy;
      onclose();
      // It may have left the list while the person was asked.
      if (to !== null && isListed) app.router.replace({ desk: to });
    }
  }

  /** Whether the dialog has to ask before it closes. */
  function hold(): boolean {
    if (copy.left.length === 0) return false;
    leaving ??= { desk: null };
    return true;
  }

  function submit(event: SubmitEvent): void {
    event.preventDefault();
    void copy.start();
  }
</script>

<Dialog title={t.title(desk)} busy={copy.busy} light={copy.untouched} {hold} {onclose}>
  <p class="sub">{t.asOf(i18n.time(copy.at))}</p>
  <Explanation keys={["copy.note"]} subject="copy" />
  {#if copy.incomplete}<p role="status">{t.incomplete}</p>{/if}
  <form
    onsubmit={submit}
    {@attach (form) => form.querySelector("input")?.setAttribute("autofocus", "")}
  >
    <label for={id}>{t.deskName}</label>
    <input {id} readonly={!copy.isOpen} aria-describedby="{id}-hint" bind:value={copy.name} />
    <p class="sub" id="{id}-hint">
      {i18n.t.matters.nameHint}
      {#if problem === "long"}<strong>{i18n.t.matters.long}</strong>{/if}
      {#if problem === "control"}<strong>{i18n.t.matters.control}</strong>{/if}
      {#if problem === "invisible"}<strong>{i18n.t.matters.invisible}</strong>{/if}
    </p>
    <ul>
      {#each copy.rows as row (row.agentId)}<li><CopyRow {copy} {row} {reads} /></li>{/each}
    </ul>
    <div role="status">
      {#if copy.desk.kind === "waiting"}
        <p>{t.making}</p>
      {:else if copy.desk.kind === "refused"}
        <p><strong>{t.deskRefused(i18n.reason(copy.desk.reason))}</strong></p>
      {:else if copy.desk.kind === "unknown"}
        <p><strong>{t.deskUnknown}</strong></p>
      {:else if copy.desk.kind === "made"}
        <p>{t.made}</p>
      {:else if copy.desk.kind === "deleted"}
        <p><strong>{t.deleted}</strong></p>
      {/if}
      {#if asked !== null}<p><strong>{t.dropping}</strong></p>{/if}
    </div>
    <div class="actions">
      {#if asked !== null}
        {const to = $derived(asked.desk)}
        <button type="button" class="btn" onclick={() => (leaving = null)}>{t.stay}</button>
        <button type="button" class="btn" disabled={copy.busy} onclick={() => leave(to)}>
          {t.leave}
        </button>
      {:else}
        <button type="button" class="btn" disabled={copy.busy} onclick={() => leave(null)}>
          {copy.isOpen ? i18n.t.matters.cancel : t.close}
        </button>
        {#if copy.isOpen}
          <button class={["btn", "main", warns && "careful"]} disabled={!copy.canStart}>
            {t.go}
          </button>
        {:else if copy.desk.kind === "made"}
          {const { id: made } = $derived(copy.desk)}
          <button
            type="button"
            class="btn main"
            disabled={copy.busy || !copy.isListed}
            onclick={() => leave(made)}
          >
            {t.openDesk}
          </button>
        {/if}
      {/if}
    </div>
  </form>
</Dialog>

<style>
  form {
    display: grid;
    gap: 6px;
  }
  label {
    font-size: var(--fs-small);
    font-weight: 700;
  }
  input {
    width: 100%;
    min-height: 40px;
    padding: 7px 12px;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
    font: inherit;
  }
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  ul {
    display: grid;
    gap: 8px;
    margin: 6px 0;
    padding: 0;
    list-style: none;
  }
  li {
    padding-top: 8px;
    border-top: 1px solid var(--line);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: flex-end;
    margin-top: 6px;
  }
</style>

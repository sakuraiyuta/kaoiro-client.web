<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { Outcome } from "../protocol/connection";
  import { useApp } from "./context";
  import Dialog from "./Dialog.svelte";
  import { goalProblem, nameProblem, trimmed } from "./limits";

  /** A title, and for a matter its goal. The dialog stays when the server refused. */
  let {
    heading,
    label,
    action,
    name = "",
    goal = null,
    blocked = false,
    remark = () => null,
    send,
    onclose,
  }: {
    heading: string;
    label: string;
    action: string;
    name?: string;
    /** Null for something without a goal. */
    goal?: string | null;
    /** The server cannot take it now. */
    blocked?: boolean;
    /** What the page has to say about what was typed. */
    remark?: (name: string) => string | null;
    send: (name: string, goal: string) => Promise<Outcome> | null;
    onclose: () => void;
  } = $props();

  const app = useApp();
  const t = $derived(i18n.t.matters);
  const nameId = $props.id();
  const goalId = `${nameId}-goal`;
  // What the form started with; later pushes do not change what the person types.
  // svelte-ignore state_referenced_locally
  let typedName = $state(name);
  // svelte-ignore state_referenced_locally
  let typedGoal = $state(goal ?? "");
  let sending = $state(false);
  let refused = $state<string | null>(null);

  const untouched = $derived(typedName === name && typedGoal === (goal ?? ""));
  const problem = $derived(nameProblem(typedName));
  const said = $derived(remark(typedName));
  const goalWrong = $derived(goal === null ? null : goalProblem(typedGoal));
  // Whether a text is too long is left to the server, which may count characters otherwise.
  const invalid = $derived(
    problem === "blank" ||
      problem === "invisible" ||
      problem === "control" ||
      goalWrong === "control",
  );
  const ready = $derived(!sending && !blocked && !invalid && app.link.phase === "live");

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!ready) return;
    refused = null;
    const request = send(trimmed(typedName), typedGoal);
    if (request === null) return onclose();
    sending = true;
    const outcome = await request;
    sending = false;
    if (outcome.kind === "refused") refused = outcome.reason;
    else onclose();
  }
</script>

<Dialog title={heading} busy={sending} light={untouched} compact={goal === null} {onclose}>
  <form onsubmit={submit}>
    <label for={nameId}>{label}</label>
    <input
      id={nameId}
      readonly={sending}
      bind:value={typedName}
      oninput={() => (refused = null)}
      aria-describedby="{nameId}-hint"
    />
    <p class="hint" id="{nameId}-hint">
      {t.nameHint}
      {#if problem === "long"}<strong>{t.long}</strong>{/if}
      {#if problem === "control"}<strong>{t.control}</strong>{/if}
      {#if problem === "invisible"}<strong>{t.invisible}</strong>{/if}
    </p>
    {#if goal !== null}
      <label for={goalId}>{t.goalLabel}</label>
      <textarea
        id={goalId}
        rows="6"
        readonly={sending}
        bind:value={typedGoal}
        oninput={() => (refused = null)}
        aria-describedby="{goalId}-hint"></textarea>
      <p class="hint" id="{goalId}-hint">
        {t.goalHint}
        {#if goalWrong === "long"}<strong>{t.long}</strong>{/if}
        {#if goalWrong === "control"}<strong>{t.control}</strong>{/if}
      </p>
    {/if}
    {#if said !== null}<p role="status">{said}</p>{/if}
    {#if refused !== null}<p role="alert"><strong>{i18n.reason(refused)}</strong></p>{/if}
    <div class="actions">
      <button type="button" class="btn" disabled={sending} onclick={onclose}>{t.cancel}</button>
      <button class="btn main" disabled={!ready}>
        {action}
      </button>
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
  input,
  textarea {
    width: 100%;
    min-height: 40px;
    padding: 7px 12px;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
    font: inherit;
  }
  textarea {
    resize: vertical;
  }
  .hint {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: flex-end;
    margin-top: 6px;
  }
</style>

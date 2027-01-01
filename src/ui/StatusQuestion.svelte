<script module lang="ts">
  import type { Outcome } from "../protocol/connection";

  /** What the person is asked before the kept number changes or the status lines are erased. */
  export interface Question {
    kind: "number" | "line";
    number: number;
    /** The agent, by the name that it had. */
    name: string;
    state: "ready" | "sending" | Outcome["kind"];
    reason?: string;
  }
</script>

<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import Dialog from "./Dialog.svelte";

  let {
    question,
    canSend,
    canRepeat,
    send,
    onclose,
  }: {
    question: Question;
    canSend: boolean;
    /** False once something was seen that the person did not agree to. */
    canRepeat: boolean;
    send: () => void;
    onclose: () => void;
  } = $props();

  const t = $derived(i18n.t.statusHistory);
  const { kind, state } = $derived(question);
  const isOver = $derived(
    state === "done" || state === "unconfirmed" || (state === "refused" && !canRepeat),
  );
</script>

<Dialog
  title={kind === "number" ? t.number.heading(question.number) : t.line.heading(question.name)}
  busy={state === "sending"}
  band="gone"
  {onclose}
>
  {#if state === "done"}
    <p role="status">{t[kind].done}</p>
  {:else if state === "unconfirmed"}
    <p role="alert">{t.unconfirmed}</p>
  {:else}
    <p><strong>{kind === "number" ? t.number.text(question.number) : t.line.text}</strong></p>
    {#if kind === "line"}<p>{t.line.stays}</p>{/if}
    {#if state === "refused"}<p role="alert">{i18n.reason(question.reason ?? "")}</p>{/if}
  {/if}
  <div class="actions">
    <button class="btn" disabled={state === "sending"} onclick={onclose}>
      {isOver ? i18n.t.agent.close : i18n.t.matters.cancel}
    </button>
    {#if !isOver}
      <button class="btn main gone" disabled={!canSend} onclick={send}>
        {t[kind].go}
      </button>
    {/if}
  </div>
</Dialog>

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: flex-end;
  }
</style>

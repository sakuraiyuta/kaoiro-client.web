<script lang="ts">
  import type { Changes } from "../changes.svelte";
  import { i18n } from "../i18n/index.svelte";
  import { useApp } from "./context";
  import Dialog from "./Dialog.svelte";

  let { changes }: { changes: Changes | null } = $props();
  const app = useApp();
  const t = $derived(i18n.t.clearLogs);
  const question = $derived(changes?.earlierLogs);
  const result = $derived(question?.result);
  const busy = $derived(result === "sending");
  const over = $derived(!!result && !busy);
  const ready = $derived(
    question &&
      !result &&
      app.operator &&
      app.router.place.agent === question.agentId &&
      changes?.sessionToKeep(question.agentId) === question.session,
  );
  const close = () => {
    if (changes && !busy) changes.earlierLogs = null;
  };
</script>

{#if question}
  <Dialog title={t.heading(question.name, question.agentId)} {busy} band="gone" onclose={close}>
    {#if result === undefined || result === "sending"}
      <p><strong>{t.scope(question.session)}</strong></p>
      <p>{t.copies}</p>
    {:else if result.kind === "done"}
      <p role="status">{t.done}</p>
    {:else}
      <p role="alert">
        {result.kind === "unconfirmed" ? t.unconfirmed : i18n.reason(result.reason)}
      </p>
    {/if}
    <div class="actions">
      <button class="btn" disabled={busy} onclick={close}>
        {over ? i18n.t.agent.close : i18n.t.matters.cancel}
      </button>
      {#if !over}
        <button
          class="btn main gone"
          disabled={!ready}
          onclick={() => {
            if (ready) void changes?.clearEarlierLogs();
          }}
        >
          {t.title}
        </button>
      {/if}
    </div>
  </Dialog>
{/if}

<style>
  p {
    overflow-wrap: anywhere;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: flex-end;
  }
</style>

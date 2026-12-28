<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import { ModelReads } from "../models.svelte";
  import { LaunchChoice } from "./choice.svelte";
  import { useApp } from "./context";
  import Dialog from "./Dialog.svelte";
  import { directories, firstDraft, leavesNothing, type Draft } from "./launch";
  import LaunchFields from "./LaunchFields.svelte";

  /** Starts one agent at a desk, or once more with the choices of a start that failed. */
  let {
    room,
    from = null,
    onclose,
  }: { room: string; from?: Draft | null; onclose: () => void } = $props();

  const app = useApp();
  const t = $derived(i18n.t.launch);
  const hosts = $derived(app.link.lobby?.hosts ?? null);
  const rooms = $derived(app.link.lobby?.rooms ?? null);
  const live = $derived(app.link.phase === "live");

  const first = untrack(() => from ?? firstDraft(hosts, room, directories.read));
  const choice = new LaunchChoice(first, () => ({ hosts, rooms }));
  const reads = new ModelReads(untrack(() => app));
  let sending = $state(false);
  let refused = $state<string | null>(null);
  const ready = $derived(live && !sending && choice.settled);

  $effect(() => choice.observe());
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
    const outcome = await app.launches?.start($state.snapshot(choice.draft));
    sending = false;
    if (outcome?.kind === "refused") refused = outcome.reason;
    else onclose();
  }
</script>

<Dialog title={t.title} busy={sending} light={choice.untouched} {onclose}>
  {#if hosts === null}
    <p role="status">{t.hostsUnknown}</p>
  {:else if hosts.hosts.size === 0 && !hosts.incomplete}
    <p role="status">{t.noHosts}</p>
  {/if}
  {#if hosts?.incomplete}<p role="status">{t.hostsCut}</p>{/if}
  <form onsubmit={submit}>
    <LaunchFields {choice} {reads} disabled={sending} />
    {#if refused !== null}
      <div role="alert">
        <p><strong>{t.refused(i18n.reason(refused))}</strong></p>
        {#if !leavesNothing(refused)}<p>{t.leftover}</p>{/if}
      </div>
    {/if}
    <div class="actions">
      <button type="button" class="btn" disabled={sending} onclick={onclose}>
        {i18n.t.matters.cancel}
      </button>
      <button class={["btn", "main", choice.warning !== null && "careful"]} disabled={!ready}>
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

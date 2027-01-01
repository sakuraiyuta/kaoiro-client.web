<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { Outcome } from "../protocol/connection";
  import Explanation from "./Explanation.svelte";
  import { useApp } from "./context";
  let {
    agentId,
    present,
    otherBusy,
    saving = $bindable(false),
  }: { agentId: string; present: boolean; otherBusy: boolean; saving?: boolean } = $props();

  const app = useApp();
  const t = $derived(i18n.t.deliverySetting);
  const id = $props.id();
  const live = $derived(app.link.phase === "live");
  const control = $derived(app.operator && app.link.capabilities.delivery_policy_control === "v1");
  const view = $derived(app.link.lobby?.deliveryPolicies.get(agentId));
  const abilities = $derived(view?.abilities);
  let readOn = $state<number>();
  const reading = $derived(readOn !== app.generation);
  let failedAt = $state.raw<{ view: typeof view } | null>(null);
  let message = $state.raw<Outcome | null>(null);
  let savedAt = $state<number | null>();
  const changes = untrack(() => app.changes);
  let destroyed = false;
  const owns = () =>
    !destroyed &&
    app.operator &&
    app.changes === changes &&
    app.link.lobby?.deleted.has(agentId) !== true;

  const why = $derived.by(() => {
    if (!live || !present) return t.connection;
    if (!control) return t.unavailable;
    if (saving || reading) return i18n.t.launch.sending;
    if (otherBusy) return i18n.t.launch.previous;
    if (failedAt !== null && failedAt.view === view) return t.readFailed;
    if (view?.support === false) return t.cannotSwitch;
    if (abilities && Object.values(abilities).every((mode) => mode === "none")) return t.queueOnly;
    return view?.revision == null || abilities == null ? t.unknown : null;
  });

  async function read(refresh = false) {
    if (!owns() || !live || !control || (refresh && reading)) return;
    if (refresh) message = null;
    const channel = app.channel();
    const current = () => owns() && live && control && channel?.current() === true;
    readOn = undefined;
    const ok = await app.readDeliveryPolicy(agentId, current);
    if (!current()) return;
    failedAt = ok ? null : { view };
    readOn = app.generation;
  }
  $effect(() => {
    // The window can stay open through a new connection.
    void app.generation;
    if (live && control) untrack(() => void read());
  });
  $effect(() => {
    if (!live || !present || (message?.kind === "done" && (savedAt !== view?.revision || failedAt)))
      message = null;
  });
  onDestroy(() => (destroyed = true));

  async function save(input: HTMLInputElement) {
    const policy = input.checked ? "on" : "off";
    input.checked = view?.policy === "on";
    if (why || !owns() || !changes || !view?.revision || view.policy === policy) return;
    const channel = app.channel();
    saving = true;
    message = null;
    const outcome = await changes.send(
      "set_delivery_policy",
      { agent_id: agentId, policy, expected_revision: view.revision },
      { kind: "delivery", agentId },
    );
    if (destroyed) return;
    saving = false;
    if (!owns() || channel?.current() !== true || outcome.kind === "unconfirmed") return;
    savedAt = view?.revision;
    message = outcome;
    if (outcome.kind === "done" || outcome.reason === "revision_conflict") void read();
  }
</script>

<section aria-labelledby="{id}-title">
  <p class="label" id="{id}-title">{t.title}</p>
  {#if present}<Explanation keys={["deliverySetting.help"]} subject="deliverySetting" />{/if}
  <div role="status">
    <p>{t.saved(t[view?.policy ?? "unknown"])}</p>
    {#if live && present && view?.support}
      <p>{view.applied ? t.applied : t.pending}</p>
      <p>{t.fromOperator}: {t[abilities?.fromOperator ?? "unknown"]}</p>
      <p>{t.fromAgent}: {t[abilities?.fromAgent ?? "unknown"]}</p>
      <p>{t.stop}: {t[abilities?.stop ?? "unknown"]}</p>
    {/if}
    {#if why !== null}<p id="{id}-why">{why}</p>{/if}
    {#if message?.kind === "done"}<p>{t.accepted}</p>
    {:else if message?.kind === "refused"}<p>
        {message.reason === "revision_conflict" ? t.conflict : i18n.reason(message.reason)}
      </p>{/if}
  </div>
  {#if present && view?.support !== false}
    <label>
      <input
        type="checkbox"
        checked={view?.policy === "on"}
        aria-disabled={why !== null}
        aria-describedby="{id}-note {why !== null ? id + '-why' : ''}"
        onchange={(event) => void save(event.currentTarget)}
      />
      {t.allow}
    </label>
    <p id="{id}-note">{t.saveNote}</p>
  {/if}
  {#if present && control}
    <button
      class="btn"
      disabled={!live || reading || saving || otherBusy}
      onclick={() => read(true)}
    >
      {i18n.t.past.refresh}
    </button>
  {/if}
</section>

<style>
  section {
    display: grid;
    justify-items: start;
    gap: 6px;
    margin-block: 12px;
    padding-top: 12px;
    border-top: 1px solid var(--edge);
  }
  .label {
    font-size: var(--fs-small);
    font-weight: 700;
  }
  label {
    display: flex;
    gap: 8px;
    align-items: center;
    min-height: 40px;
  }
</style>

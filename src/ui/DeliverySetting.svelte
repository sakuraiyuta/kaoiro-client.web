<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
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
  let message = $state<{ key: "accepted" | "conflict" } | { reason: string } | null>(null);
  const changes = untrack(() => app.changes);
  let destroyed = false;
  const owns = () =>
    !destroyed &&
    app.operator &&
    app.changes === changes &&
    app.link.lobby?.deleted.has(agentId) !== true;

  const why = $derived.by(() => {
    if (!live) return t.connection;
    if (!control) return t.unavailable;
    if (!present) return i18n.reason("agent_unavailable");
    if (saving || reading) return i18n.t.launch.sending;
    if (otherBusy) return i18n.t.launch.previous;
    if (failedAt !== null && failedAt.view === view) return t.readFailed;
    if (view?.support === false) return t.cannotSwitch;
    if (abilities && Object.values(abilities).every((mode) => mode === "none")) return t.queueOnly;
    return view?.revision == null || abilities == null ? t.unknown : null;
  });

  async function read() {
    if (!owns() || !live || !control) return;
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

  onDestroy(() => (destroyed = true));

  async function save(input: HTMLInputElement) {
    const policy = input.checked ? "on" : "off";
    input.checked = view?.policy === "on";
    if (
      why !== null ||
      !owns() ||
      changes === null ||
      view?.revision == null ||
      input.dataset.revision !== String(view.revision) ||
      view.policy === policy
    )
      return;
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
    if (!owns()) return;
    if (!live || channel?.current() !== true || outcome.kind === "unconfirmed") return;
    if (outcome.kind === "done" || outcome.reason === "revision_conflict") {
      message = { key: outcome.kind === "done" ? "accepted" : "conflict" };
      void read();
    } else message = { reason: outcome.reason };
  }
</script>

<section aria-labelledby="{id}-title">
  <p class="label" id="{id}-title">{t.title}</p>
  <div role="status">
    <p>{t.saved(t[view?.policy ?? "unknown"])}</p>
    {#if view?.support}
      {#if live}<p>{view.applied ? t.applied : t.pending}</p>{/if}
      <p>{t.fromOperator}: {t[abilities?.fromOperator ?? "unknown"]}</p>
      <p>{t.fromAgent}: {t[abilities?.fromAgent ?? "unknown"]}</p>
      <p>{t.stop}: {t[abilities?.stop ?? "unknown"]}</p>
    {/if}
    {#if why !== null}<p id="{id}-why">{why}</p>{/if}
    {#if message !== null}<p>
        {"key" in message ? t[message.key] : i18n.reason(message.reason)}
      </p>{/if}
  </div>
  {#if view?.support !== false}
    <label>
      <input
        type="checkbox"
        checked={view?.policy === "on"}
        disabled={why !== null}
        aria-describedby="{id}-note {why !== null ? id + '-why' : ''}"
        data-revision={view?.revision}
        onchange={(event) => void save(event.currentTarget)}
      />
      {t.allow}
    </label>
    <p id="{id}-note">{t.saveNote}</p>
  {/if}
  {#if control}
    <button
      class="btn"
      disabled={!live || reading || saving || otherBusy}
      onclick={() => !reading && read()}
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
  }
  label {
    display: flex;
    gap: 8px;
    align-items: center;
    min-height: 40px;
  }
</style>

<script lang="ts">
  import { SERVER } from "../config";
  import { i18n } from "../i18n/index.svelte";
  import { isResetting } from "../protocol/lobby";
  import type { Json, LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { isPresent } from "./desks";
  import { permissionOf } from "./launch";
  import {
    abilitiesOf,
    grokRecoveryGate,
    reapplyOf,
    MIDDLE,
    reportOf,
    requestFor,
    shownFields,
    type Abilities,
    type Axes,
    type Field,
    type Offer,
    type Setting,
    type Wanted,
  } from "./permission";

  /**
   * What an agent may do, and a request for something else. It shows the last report and draws
   * no conclusion from it, and sends only what the person chose.
   */
  let {
    lobby,
    agentId,
    wanted = $bindable(),
    onreapply,
    acceptedInBlock,
    heading = $bindable(),
  }: {
    lobby: LobbyState;
    agentId: string;
    wanted: Wanted;
    heading?: HTMLHeadingElement;
    onreapply: (patch: Json) => void;
    acceptedInBlock: boolean;
  } = $props();

  const app = useApp();
  const t = $derived(i18n.t.permission);
  const l = $derived(i18n.t.launch);
  const id = $props.id();
  const agent = $derived(lobby.agents.get(agentId));
  const markers = $derived(lobby.markers?.get(agentId));
  const recovery = $derived(app.operator && markers?.requests.includes("permission_recovery"));
  const metadata = $derived(recovery ? markers?.recovery : undefined);
  const now = $derived(
    agent === undefined || !isPresent(agent) ? null : abilitiesOf(agent, metadata),
  );
  // A rejection names no abilities. What was chosen stays in sight until the next state does.
  let last = $state.raw<Abilities | null>(null);
  $effect(() => {
    if (now !== null) last = now;
  });
  const abilities = $derived(now ?? last);
  const shown = $derived(abilities === null ? [] : shownFields(abilities, wanted));
  /** What is chosen in a field that is there. One that went away says nothing any more. */
  const chosen = (field: Field) => (shown.includes(field) ? wanted[field] : null);
  const names = $derived<Record<Field, string>>({
    mode: l.mode,
    sandbox: l.sandbox,
    network: l.networkField,
    approval: l.approval,
  });

  const report = $derived(agent === undefined ? null : reportOf(agent));
  const current = $derived(agent === undefined ? null : permissionOf(agent));
  const axes = $derived(current !== null && "sandbox" in current ? current : null);
  const mode = $derived(current !== null && "mode" in current ? current.mode : null);
  const inForce = $derived(report === null ? axes : report.inForce);
  /** Whether the choice would open everything, which the page warns about. */
  const warns = $derived(
    chosen("mode") === "bypassPermissions" || chosen("sandbox") === "danger-full-access",
  );
  /** What cannot be changed here. The network is a question only next to a sandbox. */
  const fixed = $derived.by((): readonly Field[] => {
    if (abilities === null || abilities.isMode) return [];
    if (mode !== null) return ["mode"];
    const { fields } = abilities;
    return (["sandbox", "network", "approval"] as const).filter(
      (field) => fields[field] === undefined || (field === "network" && !fields.sandbox),
    );
  });

  const waits = $derived(app.changes?.isWaiting("permission", agentId) === true);
  /** Null also for an agent that no list has, which names no abilities. */
  export const draft = () => (now === null ? null : requestFor(now, wanted));
  const canSend = $derived(app.operator && app.link.phase === "live" && !waits);
  const revision = $derived(app.changes?.permissionRevision(agentId, app.generation) ?? -1);
  const candidate = $derived(agent === undefined ? null : reapplyOf(agent.ext, metadata, now));
  const reapply = $derived(candidate !== null && candidate.revision >= revision ? candidate : null);
  const recoveryHold = $derived(
    app.link.phase !== "live"
      ? i18n.t.connection.waiting
      : isResetting(lobby, agentId)
        ? i18n.t.settings.resetting
        : agent?.ext.pending_permission != null
          ? t.toolFirst
          : null,
  );
  const gate = $derived(grokRecoveryGate(agent?.ext ?? {}, metadata));
  const opensAll = $derived(reapply?.patch.sandbox === "danger-full-access");
  export const matches = (patch: Json) =>
    !recovery &&
    Object.entries(patch).every(
      ([field, value]) =>
        value ===
        (field === "mode"
          ? mode
          : field === "network_access"
            ? inForce?.network
            : inForce?.[field as "approval" | "sandbox"]),
    );

  const known = (words: Record<string, string>, value: string) =>
    Object.hasOwn(words, value) ? words[value]! : value;
  function valueOf(field: Field, value: string): string {
    if (field === "network") return value === "on" ? l.networkOn : l.networkOff;
    if (field === "mode") return known(l.modes, value);
    return known(field === "sandbox" ? l.sandboxes : l.approvals, value);
  }
  function label(field: Field, { value, no }: Offer): string {
    const name = valueOf(field, value);
    return no === null ? name : `${name} (${no === "limit" ? t.overLimit : t.needsNetwork})`;
  }
  function wordsOf({ sandbox, approval, network, advisory }: Axes): string {
    const words = [
      sandbox === null ? null : valueOf("sandbox", sandbox),
      network === null ? null : valueOf("network", network ? "on" : "off"),
      approval === null ? null : valueOf("approval", approval),
    ].filter((word) => word !== null);
    if (words.length === 0) return t.notKnown;
    return [...words, ...(advisory ? [l.advisory] : [])].join(" · ");
  }
  function stateOf({ status, reason }: Setting): string {
    const word = known(t.states, status);
    return reason === null ? word : `${word} (${known(t.reasons, reason)})`;
  }
  function reported(field: Field): string {
    const value = field === "mode" ? mode : (inForce?.[field] ?? null);
    if (value === null) return t.fixed(names[field]);
    const word = typeof value === "boolean" ? (value ? "on" : "off") : value;
    return t.fixedAt(names[field], valueOf(field, word));
  }
</script>

<section aria-labelledby="{id}-title">
  <h3 id="{id}-title" bind:this={heading}>{l.permission}</h3>
  {#if abilities?.isMode === true || mode !== null}
    <p>{t.lastMode(mode === null ? t.notKnown : valueOf("mode", mode))}</p>
    {#if abilities?.isMode === true}<p class="sub">{t.modeNotTold}</p>{/if}
  {:else}
    {#if report !== null}
      <p>{t.setting(wordsOf(report.setting.requested), stateOf(report.setting))}</p>
    {/if}
    <p>{t.inForce(inForce === null ? t.notKnown : wordsOf(inForce))}</p>
    <p class="sub">
      {t.canBeBehind}
      {#if shown.length > 0}{t.canAsk}{/if}
    </p>
  {/if}

  {#if recovery}
    <h4>{t.recoveryHeading}</h4>
    {#if gate?.reason && Object.hasOwn(t.recoveryReasons, gate.reason)}
      <p>{t.recoveryReasons[gate.reason]}</p>
    {/if}
    {#if report?.setting.reason === "approval_policy_mismatch" && metadata?.engine === "codex"}
      <p>{t.checkReviewer}</p>
    {/if}
    {#if reapply !== null && report !== null}
      <p>
        {t.valuesToReapply(
          reapply.patch.approval !== undefined
            ? valueOf("approval", reapply.patch.approval)
            : wordsOf({ ...report.setting.requested, approval: null }),
        )}
      </p>
      {#if opensAll}<p><strong class="mark" data-level="attention">{l.warnOpen}</strong></p>{/if}
      <button
        class={["btn", opensAll && "careful"]}
        disabled={!canSend || recoveryHold !== null}
        onclick={() =>
          canSend && recoveryHold === null && reapply !== null && onreapply(reapply.patch)}
      >
        {t.reapply}
      </button>
      {#if recoveryHold !== null}<p>{recoveryHold}</p>{/if}
    {:else if metadata?.engine !== "grok" && candidate === null}
      <p>{t.valuesMissing}</p>
    {/if}
    {#if now === null || shown.length === 0}
      <a href={SERVER} target="_blank" rel="noopener noreferrer">{i18n.t.waiting.dashboard}</a>
    {:else if candidate === null}
      <p>{gate?.overLimit ? t.chooseWithinLimits : t.choosePermission}</p>
    {/if}
  {/if}
  {#if recovery || acceptedInBlock}<p>{t.sendAgain}</p>{/if}

  {#each shown as field (field)}
    <label for="{id}-{field}">{names[field]}</label>
    <select
      id="{id}-{field}"
      bind:value={wanted[field]}
      onchange={() => {
        if (field === "sandbox" && wanted.sandbox !== MIDDLE) wanted.network = null;
      }}
    >
      <option value={null}>{i18n.t.settings.noChange}</option>
      {#each abilities!.fields[field]! as offer (offer.value)}
        <option value={offer.value} disabled={offer.no !== null}>{label(field, offer)}</option>
      {/each}
    </select>
  {/each}
  {#each fixed as field (field)}<p class="sub">{reported(field)}</p>{/each}
  {#if chosen("sandbox") === MIDDLE && !shown.includes("network")}<p>{t.networkNotKnown}</p>{/if}
  {#if warns}
    <p>
      <strong class="mark" data-level="attention">{l.warnOpen}</strong>
      {#if chosen("mode") !== null}{t.onlyIfAllowed}{/if}
    </p>
  {/if}
  {#if abilities === null || now === null}
    <p>{t.waitsForAbilities}</p>
  {:else if shown.length === 0}
    <p>{t.nothing}</p>
  {/if}
  {#if waits}<p role="status">{t.sending}</p>{/if}
</section>

<style>
  section {
    display: grid;
    gap: 6px;
    justify-items: start;
  }
  h3,
  h4,
  label {
    margin: 0;
    font-size: var(--fs-small);
    font-weight: 700;
  }
  p {
    overflow-wrap: anywhere;
  }
  .sub {
    color: var(--sub);
  }
  select {
    min-width: 0;
    max-width: 100%;
    min-height: 40px;
    border: 1.5px solid var(--edge);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
  }
</style>

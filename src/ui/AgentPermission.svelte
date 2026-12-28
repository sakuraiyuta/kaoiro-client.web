<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { permissionOf } from "./launch";
  import {
    abilitiesOf,
    MIDDLE,
    NOTHING,
    reportOf,
    requestFor,
    shownFields,
    type Abilities,
    type Axes,
    type Field,
    type Offer,
    type Setting,
  } from "./permission";

  /**
   * What an agent may do, and a request for something else. It shows the last report and draws
   * no conclusion from it, and sends only what the person chose.
   */
  let { lobby, agentId, open }: { lobby: LobbyState; agentId: string; open: boolean } = $props();

  const app = useApp();
  const t = $derived(i18n.t.permission);
  const l = $derived(i18n.t.launch);
  const id = $props.id();
  const agent = $derived(lobby.agents.get(agentId));
  const now = $derived(agent === undefined ? null : abilitiesOf(agent));
  // A rejection names no abilities. What was chosen stays in sight until the next state does.
  let last = $state.raw<Abilities | null>(null);
  $effect(() => {
    if (now !== null) last = now;
  });
  const abilities = $derived(now ?? last);
  let wanted = $state({ ...NOTHING });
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
  const request = $derived(now === null ? null : requestFor(now, wanted));
  const ready = $derived(app.link.phase === "live" && request !== null && !waits);
  /** The own request, from "Apply" until the next one or until the settings are closed. */
  let own = $state.raw<{ mode: string | null; reply?: { refused: string | null } } | null>(null);
  $effect(() => {
    if (!open) own = null;
  });
  /** Whether the person changed a field after the request was sent, also back again. */
  let isTouched = false;

  async function apply(): Promise<void> {
    if (!ready || request === null || now === null) return;
    const mine = { mode: now.isMode ? wanted.mode : null };
    own = mine;
    isTouched = false;
    const outcome = await app.changes?.once(
      "permission",
      now.isMode ? "set_permission_mode" : "set_permission",
      { agent_id: agentId, ...request },
      { kind: "setting", agentId, setting: "permission" },
    );
    if (outcome == null) return;
    // What the person chose meanwhile is another request.
    if (outcome.kind !== "refused" && !isTouched) wanted = { ...NOTHING };
    // A reply that comes after the settings were closed belongs to nothing that is shown.
    if (own !== mine || outcome.kind === "unconfirmed") return;
    own = { ...mine, reply: { refused: outcome.kind === "refused" ? outcome.reason : null } };
  }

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
  <h3 id="{id}-title">{l.permission}</h3>
  {#if abilities?.isMode === true || mode !== null}
    <p>{t.lastMode(mode === null ? t.notKnown : valueOf("mode", mode))}</p>
    {#if own?.mode != null}<p>{t.askedMode(valueOf("mode", own.mode))}</p>{/if}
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

  {#each shown as field (field)}
    <label for="{id}-{field}">{names[field]}</label>
    <select id="{id}-{field}" bind:value={wanted[field]} onchange={() => (isTouched = true)}>
      <option value={null} disabled>{l.choose}</option>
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
  {#if shown.length > 0}
    <button
      class={["btn", warns && "careful"]}
      disabled={!ready}
      aria-label={t.change}
      onclick={apply}
    >
      {i18n.t.settings.apply}
    </button>
  {/if}
  <div role="status">
    {#if waits}<p>{t.sending}</p>{/if}
    {#if own?.reply !== undefined}
      <p>{own.reply.refused === null ? t.accepted : i18n.reason(own.reply.refused)}</p>
    {/if}
  </div>
</section>

<style>
  section {
    display: grid;
    gap: 6px;
    justify-items: start;
  }
  h3,
  label {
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

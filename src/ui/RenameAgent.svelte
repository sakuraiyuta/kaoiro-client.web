<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { listedName, nameOf, personaOf } from "./desks";
  import { trimmed } from "./limits";
  import TitleForm from "./TitleForm.svelte";

  /** Gives an agent another name. The names on the page come from the server alone. */
  let { lobby, agentId }: { lobby: LobbyState; agentId: string } = $props();

  const app = useApp();
  const t = $derived(i18n.t.change);
  const name = $derived(nameOf(lobby, agentId));
  const waits = $derived(app.changes?.isWaiting("name", agentId) === true);
  let naming = $state.raw<{ name: string } | null>(null);

  function remark(typed: string): string | null {
    if (waits) return t.nameWaits;
    const wanted = trimmed(typed);
    const others = new Set([...lobby.agents.keys(), ...(lobby.directory?.keys() ?? [])]);
    others.delete(agentId);
    return [...others].some((id) => nameOf(lobby, id) === wanted) ? t.twin : null;
  }

  /** Somebody else may have changed the name since the form was opened. */
  const send = (tried: string) =>
    tried === listedName(lobby, agentId) ? null : (app.changes?.rename(agentId, tried) ?? null);
</script>

{#if app.operator && personaOf(lobby, agentId) !== null}
  <button
    class="btn"
    disabled={app.link.phase !== "live"}
    aria-label={t.renameNamed(name)}
    onclick={() => (naming = { name })}
  >
    {t.rename}
  </button>
{/if}
<!-- Not with the button: a new connection knows nobody at first and must not end a dialog. -->
{#if app.operator && naming !== null}
  {const from = $derived(naming.name)}
  <TitleForm
    heading={t.renameNamed(from)}
    label={i18n.t.roomActions.nameLabel}
    action={i18n.t.matters.save}
    name={from}
    blocked={waits}
    {remark}
    {send}
    onclose={() => (naming = null)}
  />
{/if}

<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { nameOf } from "./desks";
  import { trimmed } from "./limits";
  import TitleForm from "./TitleForm.svelte";

  /** Gives an agent another name. The names on the page come from the server alone. */
  let {
    lobby,
    agentId,
    from,
    onclose,
  }: {
    lobby: LobbyState;
    agentId: string;
    from: string;
    onclose: () => void;
  } = $props();

  const app = useApp();
  const t = $derived(i18n.t.change);
  const waits = $derived(app.changes?.isWaiting("name", agentId) === true);

  function remark(typed: string): string | null {
    if (waits) return t.nameWaits;
    const wanted = trimmed(typed);
    const others = new Set([...lobby.agents.keys(), ...(lobby.directory?.keys() ?? [])]);
    others.delete(agentId);
    return [...others].some((id) => nameOf(lobby, id) === wanted) ? t.twin : null;
  }
</script>

<TitleForm
  heading={t.renameNamed(from)}
  label={i18n.t.roomActions.nameLabel}
  action={i18n.t.matters.save}
  name={from}
  blocked={waits}
  {remark}
  send={(tried) => app.changes?.rename(agentId, tried) ?? null}
  {onclose}
/>

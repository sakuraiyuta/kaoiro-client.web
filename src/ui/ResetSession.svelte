<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import type { Outcome } from "../protocol/connection";
  import { isResetting } from "../protocol/lobby";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { isPresent, nameOf } from "./desks";
  import Dialog from "./Dialog.svelte";
  import { resetModes, type ResetMode } from "./settings";

  /** Asks before a new session of an agent, and sends it. */
  let {
    lobby,
    agentId,
    mode,
    sending = $bindable(false),
    onsent,
    onclose,
  }: {
    lobby: LobbyState;
    agentId: string;
    mode: ResetMode;
    sending?: boolean;
    /** What became of it, also after this is gone. Null if an earlier one is not over. */
    onsent?: (outcome: Outcome | null) => void;
    onclose: (sent: boolean) => void;
  } = $props();

  const app = useApp();
  const t = $derived(i18n.t.settings);
  const name = $derived(nameOf(lobby, agentId));
  const agent = $derived(lobby.agents.get(agentId));
  const offered = $derived(
    agent !== undefined && isPresent(agent) && resetModes(agent).includes(mode),
  );
  /** What the person is asked about: this session on this connection. */
  const subject = $derived(
    JSON.stringify([
      lobby.sessions.get(agentId) ?? null,
      app.generation,
      lobby.resetRuns.get(agentId)?.at(-1)?.id ?? null,
    ]),
  );
  const asked = untrack(() => subject);
  const holds = $derived(
    app.link.phase === "live" && !isResetting(lobby, agentId) && offered && subject === asked,
  );
  /** Once something changed, it stays invalid, also if that is taken back. */
  let over = $state(false);
  $effect(() => {
    if (!holds) over = true;
  });
  const stillTrue = $derived(holds && !over);

  let destroyed = false;
  onDestroy(() => (destroyed = true));

  async function reset(): Promise<void> {
    const { changes } = app;
    if (sending || !stillTrue || changes === null) return;
    sending = true;
    const prior = app.launches?.notes.find(
      (n) =>
        n.agentId === agentId &&
        n.action === "switch" &&
        (n.reply === "refused" || (n.reply === "passed_on" && (n.arrived || n.quiet))),
    );
    const outcome = await changes.reset(agentId, mode);
    if (outcome !== null && prior) app.launches?.dismiss(prior);
    onsent?.(outcome);
    if (destroyed) return;
    sending = false;
    onclose(true);
  }
</script>

<Dialog
  title={mode === "new" ? t.newHeading(name) : t.clearHeading(name)}
  busy={sending}
  band="gone"
  onclose={() => onclose(false)}
>
  <p>{mode === "new" ? t.newLoses : t.clearLoses}</p>
  <p>{t.resetKeeps}</p>
  {#if !stillTrue && !sending}<p role="alert"><strong>{t.askAgain}</strong></p>{/if}
  <div class="actions">
    <button class="btn" disabled={sending} onclick={() => onclose(false)}>
      {i18n.t.matters.cancel}
    </button>
    <button class="btn main gone" disabled={sending || !stillTrue} onclick={reset}>
      {t.start}
    </button>
  </div>
</Dialog>

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    justify-content: flex-end;
  }
</style>

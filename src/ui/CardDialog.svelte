<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import type { Workspace } from "../workspace.svelte";
  import { useApp } from "./context";
  import { nameOf, personaOf } from "./desks";
  import Face from "./Face.svelte";
  import { atStart, modal } from "./focus";
  import PermissionCard from "./PermissionCard.svelte";
  import QuestionCard from "./QuestionCard.svelte";
  import { cardKey, cardStatus, requestKey, type Card } from "./waiting";

  /** Shows one request until the person closes it, also when the agent stops waiting. */
  let { lobby, workspace, card }: { lobby: LobbyState; workspace: Workspace; card: Card } =
    $props();

  const app = useApp();
  const t = $derived(i18n.t.cards);
  const id = $props.id();
  const name = $derived(nameOf(lobby, card.agentId));
  const last = $derived(workspace.replies.get(requestKey(card)));
  const reply = $derived(last?.content === cardKey(card) ? last.state : undefined);
  /** The answer went to another content of this request. */
  const earlier = $derived(
    reply === undefined && last !== undefined && last.state.kind !== "refused",
  );
  const live = $derived(app.link.phase === "live");
  const status = $derived(cardStatus(lobby, card));
  /** Only a live state can say that the agent stopped waiting. */
  const over = $derived(live && status === "over");
  const unknown = $derived(live && status === "unknown");
  const closed = $derived(over || ["sending", "passed_on"].includes(last?.state.kind ?? ""));
  const answerable = $derived(live && !closed && !unknown);

  const close = () => (workspace.card = null);

  /** The list still leads to this card with all it shows. */
  const reachable = $derived(
    live && status === "waiting" && (last === undefined || last.state.kind === "refused"),
  );
</script>

<dialog
  class="paper window"
  data-waiting-card
  aria-labelledby={id}
  {@attach modal(() => reachable)}
  {@attach atStart}
  onclose={close}
>
  <header>
    <div>
      {#if answerable}
        <p><span class="mark" data-level="stopped">{i18n.t.waiting.stopped}</span></p>
      {/if}
      <p class="kind">{card.kind === "question" ? t.question(name) : t.permission(name)}</p>
      <h2 class={card.kind} {id}>
        {card.kind === "question" ? t.questionTitle : t.permissionTitle(card.tool)}
      </h2>
      {#if answerable}<p class="sub">{t.stops}</p>{/if}
    </div>
    <Face persona={personaOf(lobby, card.agentId)} state="waiting_permission" height={88} />
  </header>

  <div class="status" role="status">
    {#if over}<p><strong>{t.over}</strong></p>{/if}
    {#if unknown}<p><strong>{t.unknown}</strong></p>{/if}
    {#if earlier}
      <p><strong>{last?.declined ? t.earlierDecline : t.earlier}</strong></p>
    {:else if reply === undefined}
      {#if over}<p>{t.notAnswered}</p>{/if}
    {:else if reply.kind === "refused"}
      <p><strong>{i18n.t.composer.refused(i18n.reason(reply.reason))}</strong></p>
    {:else if reply.kind === "unconfirmed"}
      <p><strong>{t.unconfirmed}</strong></p>
    {:else if reply.kind === "sending"}
      <p>{i18n.t.composer.sending}</p>
    {:else if live && status === "waiting"}
      <p>{last?.declined ? t.declined : t.passedOn}</p>
    {:else}
      <p>{last?.declined ? t.declinedOnly : t.passedOnOnly}</p>
    {/if}
    {#if last?.unconfirmedRemember}<p>{t.remember.unconfirmed}</p>{/if}
    {#if !live}<p>{t.offline}</p>{/if}
  </div>

  {#if card.kind === "question"}
    <QuestionCard {card} {workspace} {closed} disabled={!answerable} />
  {:else}
    <PermissionCard {card} {workspace} {closed} disabled={!answerable} />
  {/if}

  <footer>
    {#if app.router.place.agent !== card.agentId}
      <a href={app.router.link({ agent: card.agentId })} onclick={close}>{t.write(name)}</a>
    {/if}
    <form method="dialog"><button class="btn">{i18n.t.agent.close}</button></form>
  </footer>
</dialog>

<style>
  dialog {
    padding: 22px 28px;
    border: 0;
    overflow-wrap: anywhere;
  }
  dialog::backdrop {
    background: var(--veil);
  }
  header {
    display: flex;
    gap: 16px;
    align-items: flex-end;
    justify-content: space-between;
    border-bottom: 1px solid var(--line);
  }
  header div {
    flex: 1;
    min-width: 0;
    padding-bottom: 12px;
  }
  .kind {
    font-weight: 700;
  }
  h2 {
    /* As far as the ring of the focus reaches, so that it covers no line. */
    margin-block: 5px;
    font-size: var(--fs-subject);
    line-height: 1.5;
  }
  h2.question {
    font-size: var(--fs-small);
  }
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  .status p {
    margin-top: 10px;
  }
  footer > :last-child {
    margin-inline-start: auto;
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 16px;
    align-items: center;
    justify-content: space-between;
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  a {
    color: var(--link);
  }
  @media (max-width: 640px) {
    dialog {
      padding: 14px 16px;
    }
  }
</style>

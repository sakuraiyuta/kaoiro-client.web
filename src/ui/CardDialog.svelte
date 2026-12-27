<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import type { Workspace } from "../workspace.svelte";
  import { useApp } from "./context";
  import { nameOf, personaOf } from "./desks";
  import Face from "./Face.svelte";
  import PermissionCard from "./PermissionCard.svelte";
  import QuestionCard from "./QuestionCard.svelte";
  import { cardKey, currentCard, type Card } from "./waiting";

  /** Shows one request until the person closes it, also when the agent stops waiting. */
  let { lobby, workspace, card }: { lobby: LobbyState; workspace: Workspace; card: Card } =
    $props();

  const app = useApp();
  const t = $derived(i18n.t.cards);
  const id = $props.id();
  const name = $derived(nameOf(lobby, card.agentId));
  const reply = $derived(workspace.replies.get(cardKey(card)));
  const live = $derived(app.link.phase === "live");
  /** Only a live state can say that the agent stopped waiting. */
  const over = $derived(live && currentCard(lobby, card) === null);
  const closed = $derived(over || reply?.kind === "sending" || reply?.kind === "passed_on");

  const close = () => (workspace.card = null);
  // The usual end: the answer went out and the agent goes on. There is nothing left to read.
  $effect(() => {
    if (over && reply?.kind === "passed_on") close();
  });

  function open(dialog: HTMLDialogElement) {
    dialog.showModal();
  }
</script>

<dialog class="paper" aria-labelledby={id} {@attach open} onclose={close}>
  <header>
    <div>
      <p class="kind">{card.kind === "question" ? t.question(name) : t.permission(name)}</p>
      <h2 {id}>{card.kind === "question" ? t.questionTitle : t.permissionTitle(card.tool)}</h2>
      <p class="sub">{t.stops}</p>
    </div>
    <Face persona={personaOf(lobby, card.agentId)} state="waiting_permission" height={88} />
  </header>

  <div class="status" role="status">
    {#if over}
      <p><strong>{t.over}</strong></p>
      <p>
        {reply === undefined ? t.notAnswered : reply.kind === "refused" ? t.notSent : t.mayBeLate}
      </p>
    {:else if reply?.kind === "refused"}
      <p><strong>{i18n.t.composer.refused(i18n.reason(reply.reason))}</strong></p>
    {:else if reply?.kind === "unconfirmed"}
      <p><strong>{t.unconfirmed}</strong></p>
    {:else if reply !== undefined}
      <p>{reply.kind === "sending" ? i18n.t.composer.sending : t.passedOn}</p>
    {/if}
    {#if !live}<p>{t.offline}</p>{/if}
  </div>

  {#if card.kind === "question"}
    <QuestionCard {card} {workspace} {closed} disabled={closed || !live} />
  {:else}
    <PermissionCard {card} {workspace} disabled={closed || !live} />
  {/if}

  <footer>
    <a href={app.router.link({ agent: card.agentId })} onclick={close}>{t.write(name)}</a>
    <form method="dialog"><button class="btn">{i18n.t.agent.close}</button></form>
  </footer>
</dialog>

<style>
  dialog {
    width: min(820px, calc(100vw - 16px));
    max-height: calc(100dvh - 16px);
    padding: 22px 28px;
    border: 0;
  }
  dialog::backdrop {
    background: rgb(10 24 18 / 0.6);
  }
  header {
    display: flex;
    gap: 16px;
    align-items: flex-end;
    justify-content: space-between;
    border-bottom: 1px solid var(--line);
  }
  header div {
    min-width: 0;
    padding-bottom: 12px;
  }
  .kind {
    color: var(--red);
    font-weight: 700;
  }
  h2 {
    font-size: 20px;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
  .sub {
    color: var(--sub);
    font-size: 13.5px;
  }
  .status p {
    margin-top: 10px;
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

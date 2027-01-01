<script lang="ts">
  import type { Snippet } from "svelte";
  import type { WorkspaceApp } from "../workspace-app.svelte";
  import { i18n } from "../i18n/index.svelte";
  import AgentPanel from "./AgentPanel.svelte";
  import CardDialog from "./CardDialog.svelte";
  import { provideApp } from "./context";
  import ClearEarlierLogs from "./ClearEarlierLogs.svelte";
  import ClientsDialog from "./ClientsDialog.svelte";
  import DeleteDialog from "./DeleteDialog.svelte";
  import { LOBBY } from "./desks";
  import Desk from "./Desk.svelte";
  import { watchFocus } from "./focus";
  import Home from "./Home.svelte";
  import LaunchNotes from "./LaunchNotes.svelte";
  import MarkNotes from "./MarkNotes.svelte";
  import Notes from "./Notes.svelte";
  import OwnCssDialog from "./OwnCssDialog.svelte";
  import SessionEvents from "./SessionEvents.svelte";
  import ResetDialog from "./ResetDialog.svelte";
  import QuestionDialog from "./QuestionDialog.svelte";
  import PersonaDetails from "./PersonaDetails.svelte";
  import { watchPress } from "./press";
  import StatusHistory from "./StatusHistory.svelte";
  import UsersDialog from "./UsersDialog.svelte";
  import { cardKey } from "./waiting";

  let {
    app,
    signedIn,
    header,
    login,
    hint,
  }: {
    app: WorkspaceApp;
    signedIn: boolean;
    header: Snippet;
    login: Snippet;
    hint?: Snippet;
  } = $props();

  // The app is made once and never replaced.
  // svelte-ignore state_referenced_locally
  provideApp(app);
  const place = $derived(app.router.place);
  const lobby = $derived(app.link.lobby);
  const workspace = $derived(app.workspace);
  let styling = $state(false);
  const listsClients = $derived(app.link.capabilities.client_list === "v1");
  let listing = $state(false);
  let listingUsers = $state(false);

  $effect(() => {
    if (!listsClients) listing = false;
  });

  $effect(() => {
    if (!app.operator) listingUsers = false;
  });

  $effect(() => {
    if (app.operator) return;
    if (workspace) workspace.card = workspace.eventsFor = null;
    if (app.changes) app.changes.earlierLogs = null;
    if (app.questions?.shown) app.questions.show(null);
  });

  $effect(() => {
    const changes = app.changes;
    const asked = changes?.earlierLogs;
    if (changes && asked && !asked.result && place.agent !== asked.agentId)
      changes.earlierLogs = null;
  });

  $effect(() => {
    const asked = lobby?.sheets.rooms.get(place.desk ?? LOBBY);
    if (app.link.phase === "live") app.router.drawn(asked?.sheet.kind !== "unconfirmed");
  });
  $effect(() => {
    document.documentElement.lang = i18n.locale;
  });
  $effect(() => {
    const abort = new AbortController();
    watchFocus(abort.signal);
    watchPress(abort.signal);
    return () => abort.abort();
  });
</script>

{@render header()}
{#if app.ownCss.off && app.ownCss.kept}
  <p class="own-off">{i18n.t.ownCss.off}</p>
{/if}
<!-- A desk has its wall over the whole width of the window. -->
<main class={{ whole: place.desk !== null && signedIn && lobby !== null }}>
  {#if hint}<div class="hint">{@render hint()}</div>{/if}
  {#if !signedIn}
    {@render login()}
  {:else if lobby !== null}
    <div class="notes">
      {#if app.operator}<Notes /><LaunchNotes />{/if}
      {#if workspace !== null && app.operator}<MarkNotes {lobby} {workspace} />{/if}
    </div>
    {#if place.desk === null}<Home {lobby} />{:else}<Desk {lobby} roomId={place.desk} />{/if}
    {#if place.agent !== null}
      {#key place.agent}
        <AgentPanel {lobby} agentId={place.agent} onclose={() => app.router.closeAgent()} />
      {/key}
    {/if}
    {#if app.operator && workspace?.personaDetails}
      <PersonaDetails persona={workspace.personaDetails} />
    {/if}
    {#if workspace?.card && app.operator}
      {#key cardKey(workspace.card)}
        <CardDialog {lobby} {workspace} card={workspace.card} />
      {/key}
    {/if}
    {#if app.questions?.shown && app.operator}
      {#key app.questions.shown}
        <QuestionDialog {lobby} questions={app.questions} shown={app.questions.shown} />
      {/key}
    {/if}
    {#if app.changes?.doomed && app.operator}
      {#key app.changes.doomed}
        <DeleteDialog {lobby} changes={app.changes} doomed={app.changes.doomed} />
      {/key}
    {/if}
    {#if app.changes?.deskReset && app.operator}
      <ResetDialog roomId={app.changes.deskReset.roomId} changes={app.changes} />
    {/if}
  {/if}
</main>
<!-- Below all that a page has: the bar has no room for one more button. -->
<footer>
  <button class="link" onclick={() => (styling = true)}>{i18n.t.ownCss.title}</button>
  {#if signedIn && app.operator && workspace}
    <button class="link" onclick={() => (workspace.eventsFor = {})}>
      {i18n.t.sessionEvents.title}
    </button>
  {/if}
  {#if listsClients}
    <button class="link" onclick={() => (listing = true)}>{i18n.t.clients.title}</button>
  {/if}
  {#if app.operator}
    <button class="link" onclick={() => (listingUsers = true)}>{i18n.t.users.title}</button>
  {/if}
</footer>
<!-- Not with the state of the connection, which a lost role takes away. -->
{#if signedIn && workspace?.historyOf}
  {#key workspace.historyOf}
    <StatusHistory agentId={workspace.historyOf} onclose={() => (workspace.historyOf = null)} />
  {/key}
{/if}
{#if signedIn && app.operator && workspace?.eventsFor}
  {#key workspace.eventsFor}
    <SessionEvents
      agentId={workspace.eventsFor.agentId}
      onclose={() => (workspace.eventsFor = null)}
    />
  {/key}
{/if}
{#if signedIn && app.operator}
  <ClearEarlierLogs changes={app.changes} />
{/if}
{#if styling}
  <OwnCssDialog onclose={() => (styling = false)} />
{/if}
{#if listing && listsClients}
  <ClientsDialog onclose={() => (listing = false)} />
{/if}
{#if listingUsers}
  <UsersDialog onclose={() => (listingUsers = false)} />
{/if}

<style>
  main {
    max-width: 1320px;
    margin: 0 auto;
    padding: 24px;
  }
  main.whole {
    max-width: none;
    padding: 0 0 24px;
  }
  .own-off {
    padding: 8px 24px 0;
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0 24px;
    padding: 0 24px 12px;
  }
  footer button {
    min-height: 40px;
  }
  .whole .hint,
  .whole .notes {
    max-width: 1320px;
    margin: 0 auto;
    padding: 0 24px;
  }
  @media (max-width: 640px) {
    .own-off {
      padding-inline: 14px;
    }
    main {
      padding: 14px;
    }
    main.whole {
      padding: 0 0 14px;
    }
    .whole .hint,
    .whole .notes {
      padding: 0 14px;
    }
  }
</style>

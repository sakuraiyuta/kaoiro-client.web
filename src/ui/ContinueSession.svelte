<script lang="ts">
  import { untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import { connected } from "../launches.svelte";
  import type { Channel } from "../protocol/connection";
  import { isResetting } from "../protocol/lobby";
  import { BUNDLED } from "../protocol/parse";
  import {
    chosenSession,
    sessionOwners,
    validSession,
    type SessionChoice,
    type SessionScope,
  } from "../protocol/sessions";
  import type { LobbyState } from "../protocol/types";
  import { askingAbout } from "./asking.svelte";
  import { useApp } from "./context";
  import Dialog from "./Dialog.svelte";
  import { hostOf, waitWords } from "./launch";
  import SessionPicker from "./SessionPicker.svelte";
  import { targetOf } from "./target";

  let { lobby, agentId }: { lobby: LobbyState; agentId: string } = $props();

  const app = useApp();
  const t = $derived(i18n.t.past);
  const launch = $derived(i18n.t.launch);
  const id = $props.id();
  const host = $derived(hostOf(agentId));
  const engine = $derived(lobby.agents.get(agentId)?.ext.engine);
  const target = $derived(targetOf(lobby, agentId));
  const reachable = $derived(target.host === true);
  const live = $derived(app.operator && app.link.phase === "live");
  const wait = $derived(app.launches?.waitOf(agentId) ?? null);
  const present = $derived(connected(lobby, agentId));
  const hold = $derived.by(() => {
    if (app.link.phase !== "live") return i18n.t.settings.offline;
    if (isResetting(lobby, agentId)) return i18n.t.settings.resetHold;
    if (wait !== null) return waitWords(wait, launch);
    if (app.launches?.canAsk(agentId) !== true) {
      const note = app.launches?.notes.find((note) => note.agentId === agentId);
      return note?.reply === "unconfirmed" ? launch.unconfirmed : launch.sending;
    }
    if (present === null) return i18n.t.agent.stateUnknown;
    return target.host === true ? null : target.host === false ? launch.noHost : launch.hostUnknown;
  });
  const unavailable = $derived.by(() => {
    if (typeof engine !== "string" || engine === "")
      return present === false && hold === null ? `${t.noEngine} ${t.restoreToChoose}` : t.noEngine;
    if (hold !== null) return hold;
    const engines = lobby.hosts?.hosts.get(host)?.engines;
    return BUNDLED.has(engine) ||
      engines?.some((offered) => offered.id === engine && offered.continuesSessions)
      ? null
      : t.unsupported;
  });

  let open = $state(false);
  let directory = $state<string | null>(null);
  let looking = $state(false);
  let refreshed = $state(0);
  let selected = $state.raw<SessionChoice | null>(null);
  let asked = $state<string | null>(null);
  let askedOn = $state.raw<Channel | null>(null);
  const scope = $derived.by((): SessionScope | null => {
    if (directory === null || typeof engine !== "string") return null;
    return { host, directory, engine };
  });
  const picked = $derived(chosenSession(selected, scope, app.generation));
  const owners = $derived(sessionOwners(lobby, host));
  const ready = $derived(
    app.operator &&
      open &&
      unavailable === null &&
      scope !== null &&
      picked !== null &&
      validSession(picked) &&
      !owners.has(picked),
  );
  const question = askingAbout(
    () => target,
    () => ready && picked === asked && present === true && askedOn?.current() === true,
  );

  $effect(() => {
    const agent = agentId;
    void app.generation;
    const known = typeof engine === "string" && engine !== "";
    void refreshed;
    directory = selected = null;
    looking = false;
    if (!open || !live || !known || !reachable) return;
    const channel = untrack(() => app.channel());
    if (!channel) return;
    let current = true;
    looking = true;
    void channel.request("get_restore_cwd", { agent_id: agent }).then((outcome) => {
      if (!current || !channel.current()) return;
      looking = false;
      const path = outcome.kind === "done" ? outcome.reply.restore_cwd : null;
      if (typeof path === "string" && path !== "") directory = path;
    });
    return () => {
      current = false;
    };
  });

  $effect(() => {
    if (question.isOpen && !question.isReady) question.end();
    if (picked !== null && owners.has(picked)) selected = null;
  });

  function close(): void {
    question.close();
    open = false;
  }

  function send(): void {
    if (!ready || picked === null) return;
    const sent = app.launches?.switchSession(agentId, host, picked);
    if (sent !== undefined) close();
  }

  function choose(): void {
    if (!ready || picked === null || question.isOpen) return;
    if (present === false) {
      send();
    } else if (present === true) {
      askedOn = app.channel();
      if (!askedOn?.current()) return;
      asked = picked;
      question.ask();
    }
  }
</script>

{#if app.operator}
  <div class="entry">
    <button
      class="btn"
      disabled={unavailable !== null}
      aria-describedby={unavailable ? id : undefined}
      onclick={() => (open = true)}
    >
      {t.older}
    </button>
    {#if unavailable}<p {id}>{unavailable}</p>{/if}
  </div>
{/if}
{#if app.operator && open}
  <Dialog title={t.older} onclose={close}>
    {#if unavailable !== null}<p role="status">{unavailable}</p>
    {:else if looking}<p role="status">{t.reading}</p>
    {:else if scope !== null}
      <SessionPicker {scope} {agentId} bind:selected />
    {:else}
      <p role="status">{t.noDirectory}</p>
      <button class="btn" onclick={() => refreshed++}>{t.refresh}</button>
    {/if}
    {#if question.isOver}<p role="status">{t.changed}</p>{/if}
    <div class="actions">
      <button class="btn" onclick={close}>{i18n.t.matters.cancel}</button>
      <button class="btn main" disabled={!ready} onclick={choose}>{t.continue}</button>
    </div>
  </Dialog>
{/if}
{#if app.operator && question.isOpen}
  <Dialog title={t.title} band="halt" onclose={question.close}>
    <p>{t.interruption}</p>
    <p>{t.changes}</p>
    <p>{launch.restart.approvals}</p>
    <p>{t.terms}</p>
    <div class="actions">
      <button class="btn" onclick={question.close}>{i18n.t.matters.cancel}</button>
      <button
        class="btn main halt"
        disabled={!question.isReady}
        onclick={() => {
          if (question.isReady) send();
        }}
      >
        {t.continue}
      </button>
    </div>
  </Dialog>
{/if}

<style>
  .entry p {
    font-size: var(--fs-small);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 10px;
  }
</style>

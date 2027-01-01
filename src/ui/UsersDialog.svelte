<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import { useApp } from "./context";
  import Dialog from "./Dialog.svelte";
  import { trimmed } from "./limits";
  import { listingOf, nameProblem, type User } from "./users";

  /** Lists the users and gives one of them another name. See docs/specs/users.md. */
  let { onclose }: { onclose: () => void } = $props();

  const app = useApp();
  const t = $derived(i18n.t.users);
  const generation = $derived(app.link.phase === "live" ? app.generation : null);
  let list = $state.raw<{ rows: readonly User[]; partial: boolean; at: number } | null>(null);
  let failed = $state(false);
  let reading = $state(false);
  let newest = 0;
  let alive = true;
  onDestroy(() => {
    alive = false;
    newest = -1;
  });

  // One editor at a time. Its draft survives a refresh and a reconnect.
  let editing = $state<string | null>(null);
  let draft = $state("");
  let sending = $state(false);
  let refused = $state<string | null>(null);
  let saved = $state(false);
  let unsure = $state<{ id: string; name: string } | null>(null);

  $effect(() => {
    const current = generation;
    untrack(() => {
      newest += 1;
      list = null;
      failed = false;
      if (current !== null) void read();
    });
  });

  async function read(): Promise<void> {
    const channel = app.channel();
    if (channel === null) return;
    const own = (newest += 1);
    reading = true;
    const outcome = await channel.request("list_users", {});
    if (own !== newest) return;
    reading = false;
    const listing = outcome.kind === "done" ? listingOf(outcome.reply.users) : null;
    list = listing && { ...listing, at: Date.now() };
    failed = listing === null;
  }

  async function save(user: User): Promise<void> {
    newest += 1; // earlier reads no longer count
    const name = trimmed(draft);
    sending = true;
    refused = null;
    saved = false;
    const outcome = await app.change("rename_user", { user_id: user.id, display_name: name });
    if (!alive) return;
    sending = false;
    if (outcome.kind === "refused") refused = outcome.reason;
    else {
      // Unconfirmed: the change has reconnected, and the note keeps what was sent.
      if (outcome.kind === "done") saved = true;
      else unsure = { id: user.id, name };
      editing = null;
      draft = "";
    }
    if (outcome.kind !== "unconfirmed") void read();
  }

  function startEdit(user: User): void {
    editing = user.id;
    draft = user.name;
    refused = null;
    saved = false;
    unsure = null;
  }

  function cancel(): void {
    editing = null;
    draft = "";
    refused = null;
  }

  const row = $derived(
    editing === null ? null : (list?.rows.find(({ id }) => id === editing) ?? null),
  );
  const ready = $derived(
    row !== null &&
      !reading &&
      !sending &&
      app.operator &&
      app.link.phase === "live" &&
      nameProblem(draft) === null &&
      trimmed(draft) !== row.name,
  );
  const problem = $derived(nameProblem(draft));
  const refusal = (code: string) =>
    code === "invalid_name" ? t.invalid : code === "unknown_user" ? t.missing : i18n.reason(code);
  const said = $derived.by(() => {
    if (saved) return t.saved;
    if (generation === null) return i18n.t.connection.waiting;
    if (failed) return t.failed;
    if (list === null) return reading ? i18n.t.clients.loading : "";
    if (list.rows.length === 0 && !list.partial) return t.none;
    return list.partial ? t.partial : "";
  });
</script>

<Dialog title={t.title} wide focusTitle busy={sending} {onclose}>
  <p role="status">{said}</p>
  {#if list}<p>{t.note(i18n.time(list.at))}</p>{/if}
  <div>
    <button class="btn" disabled={generation === null || sending} onclick={() => read()}>
      {i18n.t.agentConversations.refresh}
    </button>
  </div>
  {#if list}
    <ul>
      {#each list.rows as user (user.id)}
        <li>
          <p class="name">{user.name}</p>
          <p class="sub">{t.roles[user.role]}</p>
          <p class="id">{user.id}</p>
          <button
            class="btn"
            disabled={editing !== null || sending}
            onclick={() => startEdit(user)}
          >
            {t.rename}
          </button>
          {#if editing === user.id}
            <form
              onsubmit={(event) => {
                event.preventDefault();
                if (ready) void save(user);
              }}
            >
              <label for="user-name">{t.field(user.id)}</label>
              <input id="user-name" bind:value={draft} readonly={sending} />
              <p class="sub">{t.current(user.name)}</p>
              <p>{t.warning}</p>
              {#if problem === "control" || problem === "long"}<p role="alert">{t.invalid}</p>{/if}
              {#if refused !== null}<p role="alert">{refusal(refused)}</p>{/if}
              <div class="actions">
                <button type="button" class="btn" disabled={sending} onclick={cancel}>
                  {i18n.t.matters.cancel}
                </button>
                <button class="btn main" disabled={!ready}>{i18n.t.matters.save}</button>
              </div>
            </form>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  {#if editing !== null && list !== null && row === null}
    <div>
      <p role="alert">{t.missing}</p>
      <div class="actions">
        <button type="button" class="btn" onclick={cancel}>{i18n.t.matters.cancel}</button>
        <button class="btn main" disabled>{i18n.t.matters.save}</button>
      </div>
    </div>
  {/if}
  {#if unsure}
    <div>
      <p role="alert">{t.unconfirmed}</p>
      <p>{t.submitted(unsure.name, unsure.id)}</p>
      <button class="btn" onclick={() => (unsure = null)}>{t.dismiss}</button>
    </div>
  {/if}
  <div class="end"><button class="btn" onclick={onclose}>{i18n.t.agent.close}</button></div>
</Dialog>

<style>
  ul {
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--line);
    list-style: none;
  }
  li {
    padding: 10px 0;
    border-bottom: 1px solid var(--line);
    overflow-wrap: anywhere;
  }
  .sub,
  .id {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  form,
  .actions,
  .end {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  form {
    flex-direction: column;
    margin-top: 8px;
  }
  .end,
  .actions {
    justify-content: flex-end;
  }
</style>

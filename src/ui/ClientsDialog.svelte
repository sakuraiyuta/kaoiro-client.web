<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import { isRecord } from "../protocol/parse";
  import { useApp } from "./context";
  import Dialog from "./Dialog.svelte";

  type Client = { self: boolean; name: string | null; features: readonly string[] };

  const isText = (value: unknown): value is string => typeof value === "string";

  function clientOf(value: unknown): Client | null {
    if (!isRecord(value) || typeof value.self !== "boolean") return null;
    const { self, declaration } = value;
    if (declaration === null) return { self, name: null, features: [] };
    if (!isRecord(declaration)) return null;
    const { name, version, features } = declaration;
    if (!isText(name) || !isText(version)) return null;
    if (!Array.isArray(features) || !features.every(isText)) return null;
    return { self, name: `${name} ${version}`, features };
  }

  /** The whole list or nothing: one without a row that could not be read would look complete. */
  function clientsOf(value: unknown): Client[] | null {
    if (!Array.isArray(value)) return null;
    const rows = value.map(clientOf).filter((row) => row !== null);
    return rows.length === value.length && rows.filter(({ self }) => self).length === 1
      ? rows
      : null;
  }

  let { onclose }: { onclose: () => void } = $props();

  const app = useApp();
  const t = $derived(i18n.t.clients);
  const generation = $derived(app.link.phase === "live" ? app.generation : null);
  let list = $state.raw<{ rows: readonly Client[]; at: number } | null>(null);
  let failure = $state<"failed" | "unavailable" | null>(null);
  let reading = $state(false);
  let newest = 0;
  onDestroy(() => (newest = -1));

  $effect(() => {
    const current = generation;
    untrack(() => {
      newest += 1;
      list = failure = null;
      if (current !== null) void read();
    });
  });

  async function read(): Promise<void> {
    const channel = app.channel();
    if (channel === null) return;
    const own = (newest += 1);
    reading = true;
    const outcome = await channel.request("list_clients", {});
    if (own !== newest) return;
    reading = false;
    const rows = outcome.kind === "done" ? clientsOf(outcome.reply.clients) : null;
    list = rows && { rows, at: Date.now() };
    const isUnavailable = outcome.kind === "refused" && outcome.reason === "clients_unavailable";
    failure = rows ? null : isUnavailable ? "unavailable" : "failed";
  }

  const said = $derived.by(() => {
    if (generation === null) return i18n.t.connection.waiting;
    if (reading) return list ? "" : t.loading;
    return failure ? t[failure] : "";
  });
</script>

<Dialog title={t.title} light focusTitle {onclose}>
  <!-- The number is for those who do not see the list. It goes while it is read, to be told again. -->
  <div>
    <p role="status">
      {said}<span class="unseen">{list && !reading ? t.count(list.rows.length) : ""}</span>
    </p>
    {#if list}<p>{t.note(i18n.time(list.at))}</p>{/if}
  </div>
  <div>
    <button class="btn" disabled={generation === null} onclick={read}>
      {i18n.t.agentConversations.refresh}
    </button>
  </div>
  {#if list}
    <ul>
      {#each list.rows as { self, name, features }}
        <li>
          <p>
            {#if self}<span class="own">{t.own}</span>{/if}
            <strong>{name ?? t.unnamed}</strong>
          </p>
          {#if name !== null}
            <p class="sub">
              {features.map((id) => t.features[id] ?? id).join(t.comma) || t.noFeature}
            </p>
          {/if}
        </li>
      {/each}
    </ul>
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
  .own {
    margin-right: 4px;
    padding: 1px 8px;
    border: 1.5px solid var(--edge);
    border-radius: 4px;
    font-size: var(--fs-small);
    font-weight: 700;
  }
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
  }
  .end {
    display: flex;
    justify-content: flex-end;
  }
</style>

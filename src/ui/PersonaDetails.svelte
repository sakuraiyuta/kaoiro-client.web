<script lang="ts">
  import { untrack } from "svelte";
  import { i18n } from "../i18n/index.svelte";
  import { isRecord } from "../protocol/parse";
  import { useApp } from "./context";
  import Dialog from "./Dialog.svelte";
  import { externalWebAddress } from "./markdown";
  import Markdown from "./Markdown.svelte";

  let { persona }: { persona: { id: string; name: string } } = $props();
  const id = $derived(persona.id);
  const app = useApp();
  const t = $derived(i18n.t.persona);
  const optional = ["description", "author", "homepage"] as const;
  const facts = ["version", "license", "id", "sprite_set", "min_kaoiro_version"] as const;
  const fields = [...optional, ...facts, "states"] as const;
  const required = [...facts, "name", "personality"];
  let again = $state(0);
  let view = $state.raw<"loading" | "missing" | "failed" | Record<string, unknown>>("loading");

  const title = $derived(persona.name || (typeof view === "object" ? String(view.name) : ""));
  const onclose = () => {
    if (app.workspace) app.workspace.personaDetails = null;
  };

  $effect(() => {
    void again;
    const abort = new AbortController();
    void read(id, abort.signal);
    return () => abort.abort();
  });

  async function read(id: string, signal: AbortSignal): Promise<void> {
    view = "loading";
    const response = await untrack(() => app.readPersona(id, signal));
    if (signal.aborted) return;
    if (response === "missing" || response?.status === 404) {
      view = "missing";
      return;
    }
    const data: unknown = response?.status === 200 ? await response.json().catch(() => null) : null;
    if (signal.aborted) return;
    view =
      isRecord(data) &&
      data.id === id &&
      required.every((key) => typeof data[key] === "string") &&
      Array.isArray(data.states) &&
      data.states.every((value) => typeof value === "string")
        ? data
        : "failed";
  }

  function valueOf(key: (typeof fields)[number], value: unknown): string {
    if (key === "states") {
      const states = i18n.t.states;
      return (value as string[])
        .map((id) => (Object.hasOwn(states, id) ? states[id] : id))
        .join(", ");
    }
    if (typeof value !== "string" || value === "") return "";
    return key === "min_kaoiro_version" ? t.since(value) : value;
  }
</script>

<Dialog {title} light focusTitle closeAtHeading wide {onclose}>
  {#if view === "loading"}
    <p role="status">{t.loading}</p>
  {:else if view === "missing"}
    <p>{t.missing}</p>
  {:else if view === "failed"}
    <p role="alert">{t.failed}</p>
    <div><button class="btn" onclick={() => (again += 1)}>{t.retry}</button></div>
  {:else}
    <dl>
      {#each fields as key, index (key)}
        {const value = $derived(valueOf(key, view[key]))}
        {#if value !== "" || index >= optional.length}
          <dt>{t[key]}</dt>
          <dd dir="auto">
            {#if key === "homepage" && externalWebAddress(value)}
              <a href={value} target="_blank" rel="noopener noreferrer">{value}</a>
            {:else}{value}{/if}
          </dd>
        {/if}
      {/each}
    </dl>
    <h3>{t.personality}</h3>
    <div class="personality" dir="auto"><Markdown text={String(view.personality)} wrapped /></div>
  {/if}
</Dialog>

<style>
  dl {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
    gap: 4px 12px;
    margin: 0;
  }
  @media (min-width: 641px) {
    dl {
      grid-template-columns: fit-content(33%) minmax(0, 1fr);
    }
  }
  dt,
  h3 {
    overflow-wrap: anywhere;
  }
  dt {
    /* Use a little of the gap to keep Description intact at 360px. */
    margin-inline-end: -2px;
    font-weight: 700;
  }
  h3 {
    padding-bottom: 4px;
    border-bottom: 1px solid var(--line);
  }
  .personality {
    min-width: 0;
  }
  .personality :global(:where(h4, h5, h6)) {
    margin: 0;
  }
  dd,
  p {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>

<script lang="ts">
  import type { App } from "../app.svelte";
  import { i18n } from "../i18n/index.svelte";
  import AgentPanel from "./AgentPanel.svelte";
  import Bar from "./Bar.svelte";
  import { provideApp } from "./context";
  import Desk from "./Desk.svelte";
  import Home from "./Home.svelte";
  import Login from "./Login.svelte";
  import Notes from "./Notes.svelte";

  let { app }: { app: App } = $props();

  // The app is made once and never replaced.
  // svelte-ignore state_referenced_locally
  provideApp(app);
  const place = $derived(app.router.place);
  const lobby = $derived(app.link.lobby);

  $effect(() => {
    document.documentElement.lang = i18n.locale;
  });
</script>

<Bar {app} />
<main>
  {#if app.session.kind !== "logged_in"}
    <Login {app} view={app.session} />
  {:else if lobby !== null}
    <Notes />
    {#if place.desk === null}<Home {lobby} />{:else}<Desk {lobby} roomId={place.desk} />{/if}
    {#if place.agent !== null}
      {#key place.agent}
        <AgentPanel
          {lobby}
          agentId={place.agent}
          onclose={() => app.router.go({ desk: place.desk })}
        />
      {/key}
    {/if}
  {/if}
</main>

<style>
  main {
    max-width: 1320px;
    margin: 0 auto;
    padding: 24px;
  }
</style>

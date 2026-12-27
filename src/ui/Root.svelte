<script lang="ts">
  import type { App } from "../app.svelte";
  import { i18n } from "../i18n/index.svelte";
  import Bar from "./Bar.svelte";
  import Login from "./Login.svelte";
  import Rooms from "./Rooms.svelte";

  let { app }: { app: App } = $props();

  $effect(() => {
    document.documentElement.lang = i18n.locale;
  });
</script>

<Bar {app} />
<main>
  {#if app.session.kind !== "logged_in"}
    <Login {app} view={app.session} />
  {:else if app.link.lobby !== null}
    <Rooms lobby={app.link.lobby} />
  {/if}
</main>

<style>
  main {
    max-width: 1320px;
    margin: 0 auto;
    padding: 24px;
  }
</style>

<script lang="ts">
  import type { App } from "../app.svelte";
  import DeviceBar from "./DeviceBar.svelte";
  import Login from "./Login.svelte";
  import WorkspaceRoot from "./WorkspaceRoot.svelte";

  let { app }: { app: App } = $props();
</script>

<WorkspaceRoot {app} signedIn={app.session.kind === "logged_in"}>
  {#snippet header(menuActions)}
    <DeviceBar {app} {menuActions} />
  {/snippet}
  {#snippet login()}
    <Login {app} view={app.session} />
  {/snippet}
</WorkspaceRoot>

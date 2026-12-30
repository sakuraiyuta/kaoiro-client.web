<script lang="ts">
  import type { LobbyState } from "../protocol/types";
  import DeleteAgent from "./DeleteAgent.svelte";
  import RestoreAgent from "./RestoreAgent.svelte";

  let { lobby, agentId }: { lobby: LobbyState; agentId: string } = $props();
</script>

<RestoreAgent {lobby} {agentId} paired />
<DeleteAgent {lobby} {agentId} />

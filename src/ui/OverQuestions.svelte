<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { LobbyState } from "../protocol/types";
  import { useApp } from "./context";
  import { nameOf } from "./desks";
  import { endedAt, matterLine, overOf, overWords } from "./later";

  let { lobby }: { lobby: LobbyState } = $props();

  const app = useApp();
  const over = $derived(app.operator ? overOf(lobby) : []);
  let open = $state(false);
</script>

{#if over.length > 0}
  <section>
    <button class="link" aria-expanded={open} onclick={() => (open = !open)}>
      {i18n.t.later.over(over.length)}
    </button>
    {#if open}
      <ul class="paper">
        {#each over as question (question.id)}
          <li>
            <p class="title">{question.content.decision}</p>
            {#if question.matter !== undefined}
              <p class="sub" dir="auto">{matterLine(question.matter)}</p>
            {/if}
            <p class="sub">{nameOf(lobby, question.agentId)} · {i18n.time(endedAt(question))}</p>
            <p>{overWords(question)}</p>
            <button class="btn" onclick={() => app.questions?.show(question.id)}>
              {i18n.t.waiting.open}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<style>
  .link {
    color: var(--mat-ink);
  }
  ul {
    margin-top: 8px;
    padding: 4px 20px;
    overflow-wrap: anywhere;
  }
  li {
    display: grid;
    gap: 4px;
    justify-items: start;
    padding: 10px 0;
    border-top: 1px solid var(--line);
  }
  li:first-child {
    border-top: 0;
  }
  .title {
    font-weight: 700;
  }
  .sub {
    color: var(--sub);
    font-size: var(--fs-small);
  }
</style>

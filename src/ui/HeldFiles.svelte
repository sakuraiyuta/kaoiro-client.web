<script lang="ts">
  import { flushSync } from "svelte";
  import { atStake } from "../attachments.svelte";
  import AttachedFiles from "./AttachedFiles.svelte";
  import { useApp } from "./context";
  import { keepPage } from "./drop";
  import SendLine from "./SendLine.svelte";

  /**
   * What the input of an agent that is not connected holds of files, to be read.
   * `onlast` if no note is left to take the focus after one was closed.
   */
  let { agentId, onlast }: { agentId: string; onlast: () => void } = $props();

  const app = useApp();
  const sent = $derived(app.workspace?.sends.get(agentId));
  let held: HTMLElement;

  function close(act: () => void, _: HTMLElement, at: number): void {
    // All of this goes with the last thing to read, and keeps its buttons then.
    const view = held;
    act();
    flushSync();
    const next = view.querySelectorAll<HTMLButtonElement>("[data-close]")[at];
    if (next?.isConnected) next.focus();
    else onlast();
  }
</script>

<svelte:window ondragover={keepPage} ondrop={keepPage} />

<div bind:this={held}>
  <AttachedFiles {agentId} onnote={close} />
  <p role="status">
    {#if sent !== undefined && atStake(sent)}<SendLine {sent} />{/if}
  </p>
</div>

<style>
  p {
    font-size: 13px;
    line-height: 1.5;
  }
</style>

<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import type { SendState } from "../workspace.svelte";
  import { whyWords } from "./why";

  /** What became of an attempt to send, in words. */
  let { sent }: { sent: SendState } = $props();
  const t = $derived(i18n.t.composer);
  const files = $derived(i18n.t.attach);
</script>

{#if sent.kind === "uploading"}
  {files.sending(sent.file, sent.of)}
{:else if sent.kind === "not_sent"}
  <strong>{files.notSent(whyWords(sent.why))}</strong>
{:else if sent.kind === "not_taken"}
  <strong>{files.refused(whyWords(sent.why))}</strong>
{:else if sent.kind === "refused"}
  <strong>{t.refused(i18n.reason(sent.reason))}</strong>
{:else if sent.kind === "no_reset"}
  <strong>{sent.files ? i18n.t.commands.withFiles : i18n.t.commands.none(sent.command)}</strong>
{:else if sent.kind === "unconfirmed"}
  <strong>{t.unconfirmed}</strong>
{:else if sent.kind === "passed_on" && sent.files !== undefined}
  {files.passedOn(sent.files)}
{:else}
  {t[sent.kind]}
{/if}

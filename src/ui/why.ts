import type { Why } from "../attachments.svelte";
import { i18n } from "../i18n/index.svelte";

/** Why a message with files did not reach the agent, in words. */
export function whyWords({ from, code, name }: Why): string {
  const words =
    from === "client"
      ? i18n.t.attach.here[code]!
      : from === "server"
        ? i18n.reason(code)
        : i18n.refusedFiles(code);
  return name === null ? words : `${name}: ${words}`;
}

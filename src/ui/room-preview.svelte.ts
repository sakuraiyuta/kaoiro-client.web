import type { WorkspaceApp } from "../workspace-app.svelte";
import { i18n } from "../i18n/index.svelte";
import type { Json } from "../protocol/types";

type Counts = { members: number; closing: number };
interface Answer {
  counts: Counts | null;
  reason: string | null;
}

export function roomPreview(
  app: WorkspaceApp,
  event: () => "preview_room_move" | "preview_room_delete",
  payload: () => Json | null,
) {
  const rooms = $derived(app.link.lobby?.rooms ?? null);
  const live = $derived(app.link.phase === "live");
  const scope = $derived({
    rooms,
    live,
    generation: app.generation,
    body: payload(),
    event: event(),
  });
  let answer = $state.raw<{ scope: typeof scope; value: Answer } | null>(null);
  $effect(() => {
    const asked = scope;
    if (!asked.live || asked.body === null) return;
    let active = true;
    void app.request(asked.event, asked.body).then((outcome) => {
      if (!active || asked !== scope) return;
      const reply = outcome.kind === "done" ? outcome.reply : {};
      const { member_count: members, closing_count: closing } = reply;
      answer = {
        scope: asked,
        value: {
          counts:
            typeof members === "number" && typeof closing === "number"
              ? { members, closing }
              : null,
          reason: outcome.kind === "refused" ? outcome.reason : null,
        },
      };
    });
    return () => {
      active = false;
    };
  });
  return () => (answer?.scope === scope ? answer.value : null);
}

export function previewWords(answer: Answer | null): string {
  const t = i18n.t.roomActions;
  if (answer === null) return t.counting;
  if (answer.counts === null)
    return t.countsFailed(answer.reason === null ? "" : i18n.reason(answer.reason));
  return t.counts(answer.counts.members, answer.counts.closing);
}

import type { App } from "../app.svelte";
import { i18n } from "../i18n/index.svelte";
import type { Json, Rooms } from "../protocol/types";

type Counts = { members: number; closing: number };
interface Answer {
  rooms: Rooms | null;
  generation: number;
  payload: Json;
  counts: Counts | null;
  reason: string | null;
}

export function roomPreview(
  app: App,
  event: "preview_room_move" | "preview_room_delete",
  payload: () => Json | null,
) {
  let answer = $state.raw<Answer | null>(null);
  const current = (of: Pick<Answer, "rooms" | "generation" | "payload">) =>
    app.link.phase === "live" && of.rooms === app.link.lobby?.rooms &&
    of.generation === app.generation && of.payload === payload();

  $effect(() => {
    const body = payload();
    const rooms = app.link.lobby?.rooms;
    const generation = app.generation;
    if (app.link.phase !== "live" || body === null || rooms === undefined) return;
    const asked = { rooms, generation, payload: body };
    let active = true;
    void app.request(event, body).then((outcome) => {
      if (!active || !current(asked)) return;
      const reply = outcome.kind === "done" ? outcome.reply : null;
      const { member_count: members, closing_count: closing } = reply ?? {};
      answer = {
        ...asked,
        counts: typeof members === "number" && typeof closing === "number"
          ? { members, closing }
          : null,
        reason: outcome.kind === "refused" ? outcome.reason : null,
      };
    });
    return () => {
      active = false;
      answer = null;
    };
  });

  return () => answer !== null && current(answer) ? answer : null;
}

export function previewWords(answer: Answer | null): string {
  const t = i18n.t.roomActions;
  if (answer === null) return t.counting;
  if (answer.counts === null)
    return t.countsFailed(answer.reason === null ? "" : i18n.reason(answer.reason));
  return t.counts(answer.counts.members, answer.counts.closing);
}

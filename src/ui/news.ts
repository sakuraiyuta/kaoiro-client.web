import type { WorkspaceApp } from "../workspace-app.svelte";
import { sharedTag } from "../auth/enrollment";
import { waitNotice } from "../i18n/wait";
import { i18n } from "../i18n/index.svelte";
import { compare } from "../protocol/lobby";
import type { Envelope, LobbyState } from "../protocol/types";
import { nameOf } from "./desks";
import {
  isStopped,
  waitingOf,
  agentOf,
  lastResult,
  requestKey,
  waitingKey,
  type Waiting,
} from "./waiting";

/** A notification of the browser. The same `tag` stands for the same entry in every tab. */
export interface Notice {
  tag: string;
  title: string;
  body: string;
}

/** What one login has seen of the list of those waiting. See docs/specs/notifications.md. */
export class News {
  /** Null before the first look, at which nothing is new. */
  #seen: Set<string> | null = null;
  /** Whether a list of questions was looked at: the first one of a login tells nothing. */
  #questions = false;
  /** The latest result seen of each agent, with or without an error. */
  #results = new Map<string, Envelope>();

  tell({ link: { lobby }, operator, workspace, notifier, push }: WorkspaceApp) {
    if (!lobby || !operator || !workspace || lobby.markersIncomplete || !lobby.historyReceived)
      return;
    const waiting = waitingOf(lobby, workspace.seenErrors);
    const fresh = this.look(lobby, waiting);
    if (!waiting.length) notifier.closeWaiting();
    if (document.hasFocus()) return;
    for (const item of fresh) {
      const row =
        item.kind === "card"
          ? item.card.kind
          : item.kind === "question" && !isStopped(item)
            ? "later"
            : item.kind;
      if (row === "recovery" || row === "unreadable") continue;
      if (notifier.insecure) {
        if (!notifier.enabled(row, "sound")) continue;
        notifier.sound.local(isStopped(item), false, () => notifier.enabled(row, "sound"));
        return;
      }
      if (!notifier.enabled(row, "notice")) continue;
      notifier.tell(noticeOf(lobby, item, waiting.length, push.active), isStopped(item), {
        audible: notifier.enabled(row, "sound"),
      });
      break;
    }
  }

  /** The entries that are seen for the first time. The state has to be complete. */
  look(lobby: LobbyState, waiting: readonly Waiting[]): Waiting[] {
    const ended = new Set<string>();
    for (const [agentId, entries] of lobby.transcripts) {
      const last = lastResult(entries);
      const before = this.#results.get(agentId);
      if (last === undefined || (before !== undefined && compare(last, before) <= 0)) continue;
      this.#results.set(agentId, last);
      ended.add(agentId);
    }
    const seen = this.#seen;
    const isNew = (item: Waiting) => {
      if (item.kind === "error") return ended.has(item.agentId);
      if (item.kind === "question") return this.#questions && seen?.has(tagOf(item)) === false;
      return (item.kind === "card" || item.kind === "mark") && seen?.has(tagOf(item)) === false;
    };
    const fresh = seen === null ? [] : waiting.filter(isNew);
    this.#seen ??= new Set();
    for (const item of waiting) this.#seen.add(tagOf(item));
    if (lobby.questions.kind === "known") this.#questions = true;
    return fresh;
  }
}

/** Identifies an entry, whatever it says by now. */
function tagOf(item: Waiting): string {
  // A question that comes back rewritten is new.
  if (item.kind === "question") return `${waitingKey(item)} ${item.question.revision}`;
  return item.kind === "card" ? requestKey(item.card) : waitingKey(item);
}

/** What is told of an entry: no text of it, since it can appear on a lock screen. */
export function noticeOf(lobby: LobbyState, item: Waiting, count: number, active = false): Notice {
  if (active && item.kind === "card") {
    const name = nameOf(lobby, item.card.agentId);
    return {
      tag: sharedTag,
      ...waitNotice(i18n.locale, { name, kind: `waiting_${item.card.kind}` }),
    };
  }
  const t = i18n.t.notices;
  const kind = item.kind === "card" ? item.card.kind : item.kind;
  return {
    tag: tagOf(item),
    title: t.title(nameOf(lobby, agentOf(item)), t.kinds[kind]!),
    body: t.body(count),
  };
}

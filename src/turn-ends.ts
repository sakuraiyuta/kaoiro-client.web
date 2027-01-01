import { sharedTag } from "./auth/enrollment";
import { i18n } from "./i18n/index.svelte";
import { waitNotice } from "./i18n/wait";
import type { ConnectionView } from "./protocol/connection";
import type { Envelope } from "./protocol/types";
import { isWorking, nameOf } from "./ui/desks";
import type { WorkspaceApp } from "./workspace-app.svelte";

type End = { entry: Envelope; seen: boolean; own: boolean; peer: boolean };

/** Follow live handoffs even when the waiting list is incomplete. */
export class TurnEnds {
  #working = new Set<string>();
  #carry = new Set<string>();
  #pending = new Map<string, End>();
  #timer?: ReturnType<typeof setTimeout>;

  constructor(private app: WorkspaceApp) {}

  observe(before: ConnectionView, live?: Envelope) {
    const {
      link: { lobby, phase },
      operator,
    } = this.app;
    if (phase !== "live" || !operator || !lobby) {
      this.#working.clear();
      this.#carry.clear();
      this.#pending.clear();
    } else {
      const prev = before.phase === "live" ? before.lobby : null;
      if (prev?.agents !== lobby.agents) {
        for (const id of prev?.agents.keys() ?? []) if (!lobby.agents.has(id)) this.#forget(id);
        for (const [id, entry] of lobby.agents) {
          if (entry.state === "disconnected") this.#forget(id);
          else if (entry.state !== prev?.agents.get(id)?.state)
            this.#change(entry, live?.agentId === id);
        }
      }
      if (
        live?.type === "result" &&
        live.payload.is_error === true &&
        !lobby.replays.has(live.agentId)
      )
        this.#forget(live.agentId);
    }
    this.#schedule();
  }

  #forget(id: string) {
    this.#working.delete(id);
    this.#carry.delete(id);
    this.#pending.delete(id);
  }

  #change(entry: Envelope, live: boolean) {
    const { agentId: id, state } = entry;
    const left = this.#pending.get(id);
    this.#pending.delete(id);
    if (left?.own && !document.hasFocus()) this.#carry.add(id);
    if (isWorking(entry)) {
      this.#working.add(id);
    } else if (state !== "done" && state !== "error") {
      if (this.#working.delete(id) && live && state === "waiting_input") {
        const peer = entry.ext.turn_origin === "peer";
        this.#pending.set(id, { entry, seen: false, own: !peer || this.#carry.has(id), peer });
        this.#carry.delete(id);
      }
    }
  }

  #schedule() {
    if (!this.#pending.size) {
      clearTimeout(this.#timer);
      this.#timer = undefined;
    } else if (this.#timer === undefined) this.#timer = setTimeout(() => this.#check(), 1000);
  }

  #check() {
    this.#timer = undefined;
    const due: End[] = [];
    for (const [id, end] of this.#pending) {
      if (end.seen) {
        due.push(end);
        this.#pending.delete(id);
      } else end.seen = true;
    }
    this.#schedule();
    const {
      link: { phase, lobby },
      operator,
      notifier,
      push,
    } = this.app;
    if (!lobby || phase !== "live" || !operator || document.hasFocus()) return;
    if (notifier.insecure) {
      if (due.length)
        notifier.sound.local(false, true, () =>
          due.some(
            ({ own, peer }) =>
              (own && notifier.enabled("own", "sound")) ||
              (peer && notifier.enabled("peer", "sound")),
          ),
        );
      return;
    }
    let audible = false;
    const entries: Envelope[] = [];
    for (const { entry, own, peer } of due) {
      const request = own && notifier.enabled("own", "notice");
      const between = peer && notifier.enabled("peer", "notice");
      if (!request && !between) continue;
      entries.push(entry);
      audible ||=
        (request && notifier.enabled("own", "sound")) ||
        (between && notifier.enabled("peer", "sound"));
    }
    if (!entries.length) return;
    const choices = push.state?.choices;
    const shared =
      push.active &&
      choices?.turn_ends &&
      entries.some((e) => !choices.excluded.includes(e.agentId));
    const tag = shared
      ? sharedTag
      : JSON.stringify(entries.map((e) => [e.agentId, e.ts, e.seq]).sort());
    const words =
      entries.length === 1
        ? waitNotice(i18n.locale, {
            name: nameOf(lobby, entries[0]!.agentId),
            kind: "waiting_input",
          })
        : { title: i18n.t.notices.ended(entries.length), body: "" };
    notifier.tell({ tag, ...words }, false, { completion: true, audible });
  }
}

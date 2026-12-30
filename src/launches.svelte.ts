import { SvelteMap } from "svelte/reactivity";
import type { ConnectionView, Outcome } from "./protocol/connection";
import type { HostReport, Json, LobbyState } from "./protocol/types";
import { isPresent, listedName, LOBBY } from "./ui/desks";
import { directories, requestOf, type Draft } from "./ui/launch";

/** `end` stops the process of an agent that is not connected. */
export type LaunchAction = "start" | "restore" | "stop" | "end";

export type Skip =
  | "skipped"
  | "unsure"
  | "moved"
  | "deleted"
  | "previous"
  | "unknownReply"
  | "noHost"
  | "hostUnknown"
  | "openStart";

/** What is known about a request of this person to start, restore or stop an agent. */
export interface LaunchNote {
  group?: symbol;
  skip?: Skip;
  key: number;
  action: LaunchAction;
  /** Null for a start whose reply did not come. It is not matched to an agent by name. */
  agentId: string | null;
  /** Its name when it was asked for, in case it is deleted. */
  name: string | null;
  /** What a start was asked with. */
  draft: Draft | null;
  /** The desk that the reply named, or null if it named none. */
  room: string | null;
  reply: "skipped" | "waiting" | "passed_on" | "unconfirmed" | "refused";
  reason: string | null;
  /** What the host reported about this agent since the request, whoever caused it. */
  report: HostReport | null;
  /** That report is from an earlier connection, so it says nothing about now. */
  old: boolean;
  /** The new agent is connected, but not known to be where it was wanted. */
  arrived: boolean;
  /** The agent was deleted. That is the last word about it, whatever else arrives. */
  gone: boolean;
  /** The connection was lost before the end was seen. */
  lost: boolean;
  /** Nothing changed for a minute after the reply. */
  quiet: boolean;
}

const QUIET_MS = 60_000;

/** The agent that the answer to a start names. Without one it is not known what happened. */
export function startedBy(outcome: Outcome): string | null {
  const id = outcome.kind === "done" ? outcome.reply.agent_id : null;
  return typeof id === "string" && id !== "" ? id : null;
}

type Change = (event: string, payload: Json) => Promise<Outcome>;

/** The starts and stops of one login. See docs/specs/starting-agents.md. */
export class Launches {
  announcement = $state<"sentGroup" | "stoppedGroup" | null>(null);
  notes = $state.raw<readonly LaunchNote[]>([]);
  #change: Change;
  #link: () => Pick<ConnectionView, "phase" | "lobby">;
  /** The report that was there before each request; it says nothing about it. */
  #before = new Map<number, HostReport | undefined>();
  #timers = new Map<number, ReturnType<typeof setTimeout>>();
  // Keep the request and its original report even if the note is closed.
  #restores = new SvelteMap<string, { key: number; before?: HostReport }>();
  #keys = 0;
  #ended = false;

  constructor(change: Change, link: () => Pick<ConnectionView, "phase" | "lobby">) {
    this.#change = change;
    this.#link = link;
  }

  /** The note keeps a refusal in the dialog, so a refused start leaves none. */
  async start(draft: Draft): Promise<Outcome> {
    const outcome = await this.#change("spawn", requestOf(draft));
    if (this.#ended || outcome.kind === "refused") return outcome;
    if (draft.host !== null && draft.directory !== null) {
      directories.keep(draft.host, draft.directory);
    }
    const agentId = startedBy(outcome);
    const { room_id: room } = outcome.kind === "done" ? outcome.reply : {};
    this.#add({
      action: "start",
      agentId,
      draft,
      room: typeof room === "string" ? room : null,
      reply: agentId === null ? "unconfirmed" : "passed_on",
    });
    this.observe();
    return outcome;
  }

  /** One request at a time for each agent, and none after a lost reply until its note is closed. */
  canAsk(agentId: string): boolean {
    const held = this.notes.find((note) => note.agentId === agentId);
    const open = held?.reply === "waiting" || held?.reply === "unconfirmed";
    return this.#link().phase === "live" && !open;
  }

  restoring(id: string): boolean {
    const request = this.#restores.get(id);
    return !!request && !this.notes.some((n) => n.key === request.key && n.reply === "waiting");
  }

  skip(group: symbol, agentId: string, name: string, skip: Skip): void {
    const request = this.#restores.get(agentId)?.key;
    const old = this.notes.find((n) => n.agentId === agentId && (n.group || n.key === request));
    // Carry an unresolved request and its timer into the new paper.
    if (old && (old.reply === "waiting" || old.reply === "unconfirmed" || old.key === request)) {
      this.notes = [...this.notes.filter((n) => n !== old), { ...old, group, skip }];
      return;
    }
    if (old) this.dismiss(old);
    const key = this.#add({ action: "restore", agentId, reply: "skipped", group });
    this.#update(key, { name, skip });
  }

  async ask(action: Exclude<LaunchAction, "start">, agentId: string, host: string, group?: symbol) {
    if (!this.canAsk(agentId) || (action === "restore" && this.restoring(agentId))) return;
    for (const note of this.notes) if (note.agentId === agentId) this.dismiss(note);
    const key = this.#add({ action, agentId, reply: "waiting", group });
    if (action === "restore") this.#restores.set(agentId, { key, before: this.#before.get(key) });
    const outcome =
      action === "restore"
        ? await this.#change("restore", { agent_id: agentId })
        : await this.#change("stop", { host_id: host, agent_id: agentId });
    if (this.#ended) return;
    if (action === "restore" && outcome.kind !== "done") this.#restores.delete(agentId);
    this.#update(key, {
      reply: outcome.kind === "done" ? "passed_on" : outcome.kind,
      reason: outcome.kind === "refused" ? outcome.reason : null,
    });
    this.#wait(key);
    this.observe();
    return outcome;
  }

  /**
   * Follows the notes. Called whenever the connection or its state changed. The reply, the
   * reports of the host and the state of the agent come in any order, so each is taken in
   * whatever is known of the others.
   */
  observe(): void {
    const { phase, lobby } = this.#link();
    if (phase === "live" && lobby) {
      for (const [id, { key, before }] of this.#restores) {
        const report = lobby.reports.get(id);
        if (
          lobby.deleted.has(id) ||
          connected(lobby, id) ||
          (report !== before && report?.ok === false)
        ) {
          this.#restores.delete(id);
          clearTimeout(this.#timers.get(key));
          this.#timers.delete(key);
        }
      }
    }
    for (const note of this.notes) {
      if (note.agentId === null) continue;
      if (note.reply === "skipped") {
        if (phase === "live" && lobby && connected(lobby, note.agentId)) this.dismiss(note);
        continue;
      }
      if (phase !== "live" || lobby === null) {
        this.#lose(note);
        continue;
      }
      if (note.gone || lobby.deleted.has(note.agentId)) {
        this.#remove(note);
        continue;
      }
      this.#record(note, lobby.reports.get(note.agentId));
      this.#advance(note, connected(lobby, note.agentId), lobby);
    }
  }

  #lose(note: LaunchNote): void {
    const lost = note.lost || !(note.arrived || note.reply === "refused");
    if (lost !== note.lost || !note.old) this.#update(note.key, { lost, old: true });
  }

  /** The last word. One that was to be stopped is not connected any more. */
  #remove(note: LaunchNote): void {
    if (note.action === "stop" && note.reply !== "waiting" && note.reply !== "refused") {
      this.dismiss(note);
    } else if (!note.gone) this.#update(note.key, { gone: true });
  }

  #record(note: LaunchNote, report: HostReport | undefined): void {
    if (report === undefined || report === this.#before.get(note.key)) return;
    this.#before.set(note.key, report);
    this.#update(note.key, { report, old: false });
  }

  /** Ends the note, or says that the agent came. Neither happens before the reply. */
  #advance(note: LaunchNote, isConnected: boolean | null, lobby: LobbyState): void {
    if (note.reply === "waiting" || (note.reply === "refused" && !note.group)) return;
    if (isSettled(note, isConnected, lobby)) this.dismiss(note);
    else if (note.action === "start" && isConnected === true && !note.arrived) {
      clearTimeout(this.#timers.get(note.key));
      this.#update(note.key, { arrived: true, lost: false, quiet: false });
    }
  }

  dismiss(note: LaunchNote): void {
    if (note.agentId === null || this.#restores.get(note.agentId)?.key !== note.key) {
      clearTimeout(this.#timers.get(note.key));
      this.#timers.delete(note.key);
    }
    this.#before.delete(note.key);
    this.notes = this.notes.filter(({ key }) => key !== note.key);
  }

  end(): void {
    this.#ended = true;
    this.#restores.clear();
    for (const timer of this.#timers.values()) clearTimeout(timer);
    this.#timers.clear();
    for (const note of this.notes) this.dismiss(note);
  }

  #add(
    note: Pick<LaunchNote, "action" | "agentId" | "reply" | "group"> &
      Partial<Pick<LaunchNote, "draft" | "room">>,
  ): number {
    const key = ++this.#keys;
    const { lobby } = this.#link();
    const before = note.agentId === null ? undefined : lobby?.reports.get(note.agentId);
    const name = note.agentId === null || lobby === null ? null : listedName(lobby, note.agentId);
    // The id of a new agent is new, so a report about it that came before the reply counts.
    if (note.action !== "start") this.#before.set(key, before);
    const none = { old: false, arrived: false, gone: false, lost: false, quiet: false };
    const known = { name, reason: null, report: null, ...none };
    this.notes = [...this.notes, { key, draft: null, room: null, ...note, ...known }];
    if (note.reply === "passed_on") this.#wait(key);
    return key;
  }

  #wait(key: number): void {
    const note = this.notes.find((other) => other.key === key);
    if (note?.reply !== "passed_on") return;
    const id = note.agentId;
    if (note.action === "restore" && id && this.#restores.get(id)?.key !== key) return;
    this.#timers.set(
      key,
      setTimeout(() => {
        if (id && this.#restores.get(id)?.key === key) this.#restores.delete(id);
        this.#update(key, { quiet: true });
        this.#timers.delete(key);
      }, QUIET_MS),
    );
  }

  #update(key: number, change: Partial<LaunchNote>): void {
    this.notes = this.notes.map((note) => (note.key === key ? { ...note, ...change } : note));
  }
}

/** Whether an agent is connected. Null if a cut list leaves it out. */
export function connected(lobby: LobbyState, agentId: string): boolean | null {
  const agent = lobby.agents.get(agentId);
  if (agent === undefined && lobby.agentsIncomplete) return null;
  return isPresent(agent);
}

/** Whether an agent is on the server, as far as its lists tell. */
export const isListed = (lobby: LobbyState, agentId: string) =>
  lobby.agents.has(agentId) || lobby.directory?.has(agentId) === true;

/** Whether what was asked for is the case, whoever caused it. */
function isSettled(note: LaunchNote, isConnected: boolean | null, lobby: LobbyState): boolean {
  // That an agent is still not connected says nothing about its process.
  if (note.action === "stop") return isConnected === false;
  if (note.action !== "start") return isConnected === true;
  // It came once and is where it was wanted. It need not be connected at that moment.
  return (note.arrived || isConnected === true) && isPlaced(note, lobby);
}

/** Whether a new agent is where the person wanted it, by the reply or by the list. */
export function isPlaced({ agentId, draft, room }: LaunchNote, lobby: LobbyState | null): boolean {
  const wanted = draft?.room ?? LOBBY;
  return room === wanted || lobby?.rooms?.memberships.get(agentId ?? "") === wanted;
}

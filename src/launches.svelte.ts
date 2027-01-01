import { SvelteMap } from "svelte/reactivity";
import type { ConnectionView, Outcome } from "./protocol/connection";
import { isResetting } from "./protocol/lobby";
import { sessionOwners, validSession } from "./protocol/sessions";
import type { HostReport, Json, LobbyState } from "./protocol/types";
import { isPresent, listedName, LOBBY } from "./ui/desks";
import { directories, requestOf, type Draft } from "./ui/launch";

/** `end` stops the process of an agent that is not connected. */
export type LaunchAction = "start" | "restore" | "stop" | "end" | "restart" | "switch";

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

/** What is known about a request of this person to start, restore, restart or stop an agent. */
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
  sessionId: string | null;
  /** The desk that the reply named, or null if it named none. */
  room: string | null;
  reply: "skipped" | "waiting" | "passed_on" | "unconfirmed" | "refused";
  reason: string | null;
  /** What the host reported about this agent since the request, whoever caused it. */
  report: HostReport | null;
  /** That report is from an earlier connection, so it says nothing about now. */
  old: boolean;
  /**
   * The new agent is connected, but not known to be where it was wanted. Of a restart: the agent
   * went away and came back.
   */
  arrived: boolean;
  /** Of a restart: a state after the request said that the agent is not connected. */
  away: boolean;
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

/**
 * What keeps an agent from being restored or restarted once more: its process may just begin. It
 * outlives the note. `before` is the report that was there when it was asked for.
 */
interface Wait {
  key: number;
  action: "restore" | "restart" | "switch";
  sessionId: string | null;
  before?: HostReport;
  away: boolean;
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
  #waits = new SvelteMap<string, Wait>();
  #keys = 0;
  #ended = false;

  constructor(change: Change, link: () => Pick<ConnectionView, "phase" | "lobby">) {
    this.#change = change;
    this.#link = link;
  }

  /** The note keeps a refusal in the dialog, so a refused start leaves none. */
  async start(draft: Draft, sessionId: string | null = null): Promise<Outcome> {
    if (
      sessionId !== null &&
      (!validSession(sessionId) ||
        sessionOwners(this.#link().lobby, draft.host ?? "").has(sessionId))
    )
      return { kind: "refused", reason: "already_running" };
    const outcome = await this.#change("spawn", requestOf(draft, sessionId));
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
      sessionId,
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

  /** Which accepted request keeps this agent from being restored or restarted. */
  waitOf(id: string): Wait["action"] | null {
    const wait = this.#waits.get(id);
    if (!wait || this.notes.some((n) => n.key === wait.key && n.reply === "waiting")) return null;
    return wait.action;
  }

  skip(group: symbol, agentId: string, name: string, skip: Skip): void {
    const request = this.#waits.get(agentId)?.key;
    const old = this.notes.find((n) => n.agentId === agentId && (n.group || n.key === request));
    // Carry an unresolved request and its timer into the new paper.
    if (
      old &&
      (old.reply === "waiting" ||
        old.reply === "unconfirmed" ||
        old.key === request ||
        skip === "previous")
    ) {
      this.notes = [...this.notes.filter((n) => n !== old), { ...old, group, skip }];
      return;
    }
    if (old) this.dismiss(old);
    const key = this.#add({ action: "restore", agentId, reply: "skipped", group });
    this.#update(key, { name, skip });
  }

  ask(
    action: Exclude<LaunchAction, "start" | "switch">,
    agentId: string,
    host: string,
    group?: symbol,
  ) {
    return this.#ask(action, agentId, host, group, null, false);
  }

  switchSession(agentId: string, host: string, sessionId: string) {
    const { lobby } = this.#link();
    if (
      lobby === null ||
      isResetting(lobby, agentId) ||
      !validSession(sessionId) ||
      sessionOwners(lobby, host).has(sessionId)
    )
      return;
    const present = connected(lobby, agentId);
    if (present === null) return;
    return this.#ask("switch", agentId, host, undefined, sessionId, !present);
  }

  async #ask(
    action: Exclude<LaunchAction, "start">,
    agentId: string,
    host: string,
    group: symbol | undefined,
    sessionId: string | null,
    away: boolean,
  ) {
    const begins = action === "restore" || action === "restart" || action === "switch";
    if (!this.canAsk(agentId) || (begins && this.waitOf(agentId) !== null)) return;
    for (const note of this.notes) if (note.agentId === agentId) this.dismiss(note);
    const key = this.#add({ action, agentId, sessionId, away, reply: "waiting", group });
    if (begins)
      this.#waits.set(agentId, { key, action, before: this.#before.get(key), away, sessionId });
    const outcome = await (action === "switch"
      ? this.#change("resume_session", { agent_id: agentId, session_id: sessionId })
      : action === "restore"
        ? this.#change("restore", { agent_id: agentId })
        : this.#change(action === "restart" ? "restart" : "stop", {
            host_id: host,
            agent_id: agentId,
          }));
    if (this.#ended) return;
    if (begins && outcome.kind !== "done") this.#waits.delete(agentId);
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
      for (const [id, wait] of this.#waits) {
        if (lobby.deleted.has(id)) this.#waits.delete(id);
        else if (wait.action === "restart" || wait.action === "switch") {
          const selected =
            wait.sessionId === null || lobby.agents.get(id)?.sessionId === wait.sessionId;
          const { away, arrived } = followed(wait, connected(lobby, id), selected);
          if (arrived) this.#waits.delete(id);
          else if (away !== wait.away) this.#waits.set(id, { ...wait, away });
        } else {
          const report = lobby.reports.get(id);
          const failed = report !== wait.before && report?.ok === false;
          if (failed || connected(lobby, id)) this.#waits.delete(id);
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
      const isConnected = connected(lobby, note.agentId);
      const selected =
        note.sessionId === null || lobby.agents.get(note.agentId)?.sessionId === note.sessionId;
      const seen =
        note.action === "restart" || note.action === "switch"
          ? this.#seen(note, isConnected, selected)
          : note;
      this.#advance(seen, isConnected, lobby);
    }
  }

  /** Also before the reply, and after the wait, which the note can outlast. */
  #seen(note: LaunchNote, isConnected: boolean | null, selected: boolean): LaunchNote {
    const { away, arrived } = followed(note, isConnected, selected);
    if (away === note.away && arrived === note.arrived) return note;
    this.#update(note.key, { away, arrived });
    return { ...note, away, arrived };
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
    else if (note.action === "switch" && note.arrived) {
      clearTimeout(this.#timers.get(note.key));
      this.#timers.delete(note.key);
    } else if (note.action === "start" && isConnected === true && !note.arrived) {
      clearTimeout(this.#timers.get(note.key));
      this.#update(note.key, { arrived: true, lost: false, quiet: false });
    }
  }

  /** Capture a finished switch before sending a new reset for this agent. */
  afterReset(agentId: string): () => void {
    const prior = this.notes.find(
      (n) =>
        n.agentId === agentId &&
        n.action === "switch" &&
        (n.reply === "refused" || (n.reply === "passed_on" && (n.arrived || n.quiet))),
    );
    return () => {
      if (prior) this.dismiss(prior);
    };
  }

  dismiss(note: LaunchNote): void {
    if (note.agentId === null || this.#waits.get(note.agentId)?.key !== note.key) {
      clearTimeout(this.#timers.get(note.key));
      this.#timers.delete(note.key);
    }
    this.#before.delete(note.key);
    this.notes = this.notes.filter(({ key }) => key !== note.key);
  }

  end(): void {
    this.#ended = true;
    this.#waits.clear();
    for (const timer of this.#timers.values()) clearTimeout(timer);
    this.#timers.clear();
    for (const note of this.notes) this.dismiss(note);
  }

  #add(
    note: Pick<LaunchNote, "action" | "agentId" | "reply" | "group"> &
      Partial<Pick<LaunchNote, "draft" | "room" | "sessionId" | "away">>,
  ): number {
    const key = ++this.#keys;
    const { lobby } = this.#link();
    const before = note.agentId === null ? undefined : lobby?.reports.get(note.agentId);
    const name = note.agentId === null || lobby === null ? null : listedName(lobby, note.agentId);
    // The id of a new agent is new, so a report about it that came before the reply counts.
    if (note.action !== "start") this.#before.set(key, before);
    const none = {
      old: false,
      arrived: false,
      away: false,
      gone: false,
      lost: false,
      quiet: false,
    };
    const known = { name, reason: null, report: null, ...none };
    this.notes = [
      ...this.notes,
      { key, draft: null, room: null, sessionId: null, ...known, ...note },
    ];
    if (note.reply === "passed_on") this.#wait(key);
    return key;
  }

  #wait(key: number): void {
    const note = this.notes.find((other) => other.key === key);
    if (note?.reply !== "passed_on") return;
    const id = note.agentId;
    this.#timers.set(
      key,
      setTimeout(() => {
        if (id && this.#waits.get(id)?.key === key) this.#waits.delete(id);
        this.#update(key, { quiet: true });
        this.#timers.delete(key);
      }, QUIET_MS),
    );
  }

  #update(key: number, change: Partial<LaunchNote>): void {
    this.notes = this.notes.map((note) => (note.key === key ? { ...note, ...change } : note));
  }
}

/**
 * How far a restart is. The agent has to be seen to go and then to come back. A failure that the
 * host reports is not known to be about it, and an unknown state is no going.
 */
function followed(
  { away, arrived = false }: { away: boolean; arrived?: boolean },
  isConnected: boolean | null,
  selected: boolean,
) {
  return {
    away: away || isConnected === false,
    arrived: arrived || (away && isConnected === true && selected),
  };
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
  // Without a reply it is not known whether it was this request that did it.
  if (note.action === "restart" || (note.action === "switch" && note.group))
    return note.arrived && note.reply === "passed_on";
  if (note.action === "switch") return false;
  if (note.action !== "start") return isConnected === true;
  // It came once and is where it was wanted. It need not be connected at that moment.
  return (note.arrived || isConnected === true) && isPlaced(note, lobby);
}

/** Whether a new agent is where the person wanted it, by the reply or by the list. */
export function isPlaced({ agentId, draft, room }: LaunchNote, lobby: LobbyState | null): boolean {
  const wanted = draft?.room ?? LOBBY;
  return room === wanted || lobby?.rooms?.memberships.get(agentId ?? "") === wanted;
}

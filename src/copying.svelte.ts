import { untrack } from "svelte";
import type { ConnectionView, Outcome } from "./protocol/connection";
import { startedBy } from "./launches.svelte";
import { isRecord } from "./protocol/parse";
import type { Json } from "./protocol/types";
import { LaunchChoice } from "./ui/choice.svelte";
import { sourceOf, type Source } from "./ui/copy";
import { isPresent, nameOf } from "./ui/desks";
import type { Draft } from "./ui/launch";
import { nameProblem, trimmed } from "./ui/limits";

/** Why a row was not asked for. */
export type Skipped = "connection" | "role" | "desk" | "choice" | "before";

export type RowResult =
  | { kind: "waiting" | "passed_on" | "unknown" }
  | { kind: "refused"; reason: string }
  | { kind: "skipped"; why: Skipped };

export type NewDesk =
  | { kind: "none" | "waiting" | "unknown" }
  | { kind: "refused"; reason: string }
  | { kind: "made" | "deleted"; id: string };

/** One agent of the team that is copied, and what became of the start of the new one. */
export class CopyRow {
  readonly agentId: string;
  /** The name of the agent that is copied. */
  readonly name: string;
  /** Null if a cut list leaves open whether it is connected. */
  readonly isConnected: boolean | null;
  readonly source: Source;
  readonly choice: LaunchChoice;
  taken = $state(false);
  /** Whether its saved directory is being asked for. */
  looking = $state(false);
  /** The directory in which the agent would be restored, once the server told it. */
  saved = $state.raw<string | null>(null);
  result = $state.raw<RowResult | null>(null);

  constructor(row: Pick<CopyRow, "agentId" | "name" | "isConnected" | "source" | "choice">) {
    this.agentId = row.agentId;
    this.name = row.name;
    this.isConnected = row.isConnected;
    this.source = row.source;
    this.choice = row.choice;
    this.taken = row.isConnected === true;
  }
}

/** Refusals of a new desk that the server gives only before it writes anything. */
const BEFORE_WRITING = new Set(["not_connected", "forbidden", "invalid_room_name"]);

export interface CopyPorts {
  link: () => ConnectionView;
  /** Counts the connections that went live. */
  generation: () => number;
  operator: () => boolean;
  read: (event: string, payload: Json) => Promise<Outcome>;
  create: (name: string) => Promise<Outcome>;
  start: (draft: Draft) => Promise<Outcome>;
}

/**
 * One attempt to start a new team like one that exists: the desk, then its agents one after
 * the other. See docs/specs/copying-a-team.md.
 */
export class TeamCopy {
  readonly rows: readonly CopyRow[];
  readonly at = Date.now();
  /** The server cut a list, so the team may have more agents than these. */
  readonly incomplete: boolean;
  name = $state("");
  desk = $state.raw<NewDesk>({ kind: "none" });
  #ports: CopyPorts;
  /** The connection on which the desk was made. */
  #madeOn = 0;
  /** The desks that a list had since it was asked for, also before its id was known. */
  #listed = new Set<string>();
  /** Those of them that a later full list did not have. An older list does not undo it. */
  #gone = new Set<string>();
  #ended = false;

  constructor(agentIds: readonly string[], ports: CopyPorts) {
    this.#ports = ports;
    const { lobby } = ports.link();
    const hosts = lobby?.hosts ?? null;
    this.incomplete = lobby?.agentsIncomplete === true || lobby?.rooms?.incomplete === true;
    this.rows =
      lobby === null || hosts === null
        ? []
        : agentIds.map((agentId) => {
            const agent = lobby.agents.get(agentId);
            const source = sourceOf(lobby, agentId, hosts);
            const offers = () => ({ hosts: ports.link().lobby?.hosts ?? null, rooms: null });
            const choice = new LaunchChoice(source.draft, offers, true);
            choice.observe();
            const unsure = agent === undefined && lobby.agentsIncomplete;
            const isConnected = unsure ? null : isPresent(agent);
            const name = nameOf(lobby, agentId);
            return new CopyRow({ agentId, name, isConnected, source, choice });
          });
  }

  readonly live = $derived.by(() => this.#ports.link().phase === "live");
  readonly #taken = $derived.by(() => this.rows.filter(({ taken }) => taken));
  /** While a request waits the dialog cannot be closed. */
  readonly busy = $derived.by(
    () =>
      this.desk.kind === "waiting" || this.rows.some(({ result }) => result?.kind === "waiting"),
  );
  readonly isNameWrong = $derived.by(() => {
    const problem = nameProblem(this.name);
    return problem === "blank" || problem === "invisible" || problem === "control";
  });
  /** Whether nothing was asked for yet, or only a desk that was refused. */
  readonly isOpen = $derived.by(() => this.desk.kind === "none" || this.desk.kind === "refused");
  readonly canStart = $derived.by(
    () =>
      this.isOpen &&
      this.live &&
      this.#ports.operator() &&
      !this.isNameWrong &&
      this.#taken.length > 0 &&
      this.#taken.every(({ choice }) => choice.settled),
  );
  /** Rows that a press can still start. Closing the dialog drops them. */
  readonly left = $derived.by(() =>
    this.desk.kind === "made"
      ? this.rows.filter(({ result }) => result?.kind === "refused" || result?.kind === "skipped")
      : [],
  );

  /** Whether the server lists the new desk now. */
  readonly isListed = $derived.by(() => {
    const { desk } = this;
    const rooms = this.#ports.link().lobby?.rooms?.rooms ?? [];
    return desk.kind === "made" && rooms.some(({ id }) => id === desk.id);
  });
  /** Whether closing the dialog loses nothing. */
  readonly untouched = $derived.by(
    () =>
      this.desk.kind === "none" &&
      this.name === "" &&
      this.rows.every(({ choice: { touched, draft, first }, taken, isConnected }) => {
        const same = draft.name === first.name && draft.network === first.network;
        return touched.size === 0 && same && taken === (isConnected === true);
      }),
  );

  /** Whether the choices of a row can be changed. */
  canChange(row: CopyRow): boolean {
    return this.isOpen || (!this.busy && this.left.includes(row));
  }

  /** Whether a press asks for this row once more, or for the first time after a stop. */
  canAsk(row: CopyRow): boolean {
    if (this.isOpen || !this.canChange(row) || !row.choice.settled) return false;
    return this.#stop() === null && this.isListed;
  }

  /** Asks where each agent would be restored. The reply is for the row as it was then. */
  async look(): Promise<void> {
    if (this.#ports.link().capabilities.restore_cwd !== "v1") return;
    await Promise.all(this.rows.map((row) => this.#lookFor(row)));
  }

  async #lookFor(row: CopyRow): Promise<void> {
    const generation = this.#ports.generation();
    row.looking = true;
    const outcome = await this.#ports.read("get_restore_cwd", { agent_id: row.agentId });
    row.looking = false;
    const path = outcome.kind === "done" ? outcome.reply.restore_cwd : null;
    if (typeof path !== "string" || path === "" || this.#ended || !this.isOpen) return;
    if (!this.live || generation !== this.#ports.generation()) return;
    const { choice } = row;
    if (choice.touched.has("directory") || choice.touched.has("host")) return;
    row.saved = path;
    choice.draft.directory = path;
    choice.observe();
  }

  async start(): Promise<void> {
    if (!this.canStart) return;
    const generation = this.#ports.generation();
    this.desk = { kind: "waiting" };
    const outcome = await this.#ports.create(trimmed(this.name));
    if (this.#ended) return;
    if (outcome.kind === "refused" && BEFORE_WRITING.has(outcome.reason)) {
      this.desk = { kind: "refused", reason: outcome.reason };
      return;
    }
    const room = outcome.kind === "done" ? outcome.reply.room : null;
    const id = isRecord(room) && typeof room.id === "string" ? room.id : "";
    if (id === "") {
      this.desk = { kind: "unknown" };
      return;
    }
    this.#madeOn = generation;
    this.desk = { kind: "made", id };
    this.observe();
    await this.#run(generation);
  }

  /** The sequence belongs to the connection on which it was started. */
  async #run(generation: number): Promise<void> {
    const rows = this.#taken;
    for (const [at, row] of rows.entries()) {
      const stop = generation === this.#ports.generation() ? this.#stop() : "connection";
      if (stop !== null) {
        this.#skip(rows.slice(at), stop);
        return;
      }
      if (!row.choice.settled) {
        this.#skip([row], "choice");
        continue;
      }
      const { kind, reason } = await this.#ask(row);
      if (this.#ended) return;
      const why = kind === "unknown" ? "before" : reason === "forbidden" ? "role" : null;
      if (why !== null) {
        this.#skip(rows.slice(at + 1), why);
        return;
      }
    }
  }

  /** Asks for one row on the connection that is live now. */
  async askAgain(row: CopyRow): Promise<void> {
    if (this.canAsk(row)) await this.#ask(row);
  }

  async #ask(row: CopyRow): Promise<{ kind: RowResult["kind"]; reason: string | null }> {
    if (this.desk.kind !== "made") return { kind: "skipped", reason: null };
    const { id } = this.desk;
    row.result = { kind: "waiting" };
    row.choice.hold(true);
    const outcome = await this.#ports.start({ ...$state.snapshot(row.choice.draft), room: id });
    const reason = outcome.kind === "refused" ? outcome.reason : null;
    if (reason !== null) {
      row.result = { kind: "refused", reason };
      row.choice.hold(false);
    } else row.result = { kind: startedBy(outcome) === null ? "unknown" : "passed_on" };
    if (reason === "unknown_room") this.desk = { kind: "deleted", id };
    return { kind: row.result.kind, reason };
  }

  /** Why nothing can be sent now. */
  #stop(): Skipped | null {
    if (!this.live) return "connection";
    if (!this.#ports.operator()) return "role";
    return this.desk.kind === "made" ? null : "desk";
  }

  #skip(rows: readonly CopyRow[], why: Skipped): void {
    for (const row of rows) row.result = { kind: "skipped", why };
  }

  /** Follows the connection and its lists. */
  observe(): void {
    const { lobby } = this.#ports.link();
    const generation = this.#ports.generation();
    for (const { choice } of this.rows) choice.observe();
    const { desk } = this;
    const rooms = lobby?.rooms ?? null;
    if ((desk.kind !== "waiting" && desk.kind !== "made") || rooms === null) return;
    const now = new Set(rooms.rooms.map(({ id }) => id));
    for (const id of now) this.#listed.add(id);
    if (!rooms.incomplete) for (const id of this.#listed) if (!now.has(id)) this.#gone.add(id);
    if (desk.kind !== "made") return;
    const isMissing = !rooms.incomplete && !now.has(desk.id) && generation !== this.#madeOn;
    if (isMissing || this.#gone.has(desk.id)) {
      untrack(() => (this.desk = { kind: "deleted", id: desk.id }));
    }
  }

  /** The dialog is gone. Nothing more is sent. */
  end(): void {
    this.#ended = true;
  }
}
